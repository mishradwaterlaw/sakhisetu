from datetime import datetime, timedelta, timezone

from app.models.governance import Approval, CommsLog
from app.models.intake import Order
from app.models.people import Member, Party
from app.models.planning import Blocker, Task, TaskAssignment
from app.security import create_access_token
from app.services.payout import initiate_payout_batch
from app.services.quality import record_human_qc_decision


def report(client, work, affected):
    response = client.post(f"/api/leader/orders/{work.order_id}/blockers", json={
        "assignment_id": work.id, "reported_by_member_id": work.member_id,
        "remaining_units": work.assigned_units - max(work.completed_units, work.passed_units),
        "affected_units": affected, "reason": "Private equipment issue",
    })
    assert response.is_success, response.text
    return response.json()


def detail(client, work):
    return client.get(f"/api/leader/orders/{work.order_id}").json()


def approve(client, blocker, option_type="REASSIGN_UNITS", **changes):
    option_id = next(o["id"] for o in blocker["options"]
                     if o.get("type", o.get("option_type")) == option_type and not o.get("is_selected"))
    blocker_id = blocker.get("id", blocker.get("blocker_id"))
    return client.post(f"/api/leader/blockers/{blocker_id}/approve-recovery",
                       json={"recovery_option_id": option_id, **changes})


def test_partial_handoffs_preserve_progress_and_pay_once(client, db_session, active_work):
    work = active_work(completed_units=3, passed_units=3)
    report(client, work, 5)
    first = detail(client, work)["blockers"][0]
    target = first["candidates"][0]["member_id"]
    assert approve(client, first, target_member_id=target, units=6).status_code == 409
    result = approve(client, first, target_member_id=target, units=2)
    assert result.json()["status"] == "OPEN"
    assert result.json()["remaining_units"] == 3
    assert approve(client, first, target_member_id=target, units=2).status_code == 409
    second = detail(client, work)["blockers"][0]
    retained = db_session.get(TaskAssignment, second["assignment_id"])
    assert (retained.member_id, retained.assigned_units, retained.passed_units) == (work.member_id, 8, 3)
    assert approve(client, second, units=3).json()["status"] == "RECOVERY_APPROVED"
    final = detail(client, work)
    active = [a for a in final["assignments"] if a["status"] != "REASSIGNED"]
    assert sorted(a["assigned_units"] for a in active) == [2, 3, 5]
    assert sum(a["passed_units"] for a in active) == 3
    assert sum(w["remaining_units"] for w in final["reportable_work"] if w["member_id"] == work.member_id) == 2
    assert db_session.query(Approval).filter_by(entity_id=first["id"]).count() == 2
    for a in active:
        record_human_qc_decision(
            db_session, order_id=work.order_id, assignment_id=a["id"], submitted_media_id=None,
            reviewer_member_id=final["quality_rotation"]["selected_member_ids"][0],
            units_checked=a["assigned_units"] - a["passed_units"], outcome="PASS",
        )
    assert db_session.get(Order, work.order_id).status == "QC_CLEARED"
    payout = initiate_payout_batch(db_session, order_id=work.order_id)
    assert payout.total_amount_inr == 150
    assert sum(row["units"] for row in payout.breakdown_snapshot) == 10


def test_skill_tools_and_competing_commitments_rechecked(client, db_session, active_work):
    work = active_work()
    existing = active_work("OTHER", completed_units=2)
    task = db_session.get(Task, work.task_id)
    task.required_tools = ["special"]
    members = db_session.query(Member).filter(Member.id != work.member_id).all()
    for m in members:
        m.skills = []
        m.tools = []
    target, unskilled, unequipped = members[:3]
    target.skills = unequipped.skills = ["stitching"]
    target.tools = unskilled.tools = ["special"]
    existing.member_id = target.id
    target.available_minutes_per_day = 55  # 40 booked plus three additional units
    db_session.commit()
    report(client, work, 6)
    b = detail(client, work)["blockers"][0]
    assert [(c["member_id"], c["max_units"]) for c in b["candidates"]] == [(target.id, 3)]
    for m in (unskilled, unequipped):
        assert approve(client, b, target_member_id=m.id, units=1).status_code == 409
    assert approve(client, b, units=4).status_code == 409
    target.available_minutes_per_day = 40
    db_session.commit()
    assert approve(client, b, target_member_id=target.id, units=1).status_code == 409
    assert not detail(client, work)["blockers"][0]["candidates"]
    assert work.status == "APPROVED"
    assert db_session.get(Blocker, b["id"]).status == "OPEN"
    assert not db_session.query(Approval).filter_by(entity_id=b["id"]).count()
    assert not db_session.query(CommsLog).filter_by(message_category="BLOCKER_RECOVERY").count()


def test_buyer_owns_decision_and_deadline(client, db_session, active_work, monkeypatch):
    work = active_work()
    order = db_session.get(Order, work.order_id)
    buyer = db_session.query(Party).filter_by(party_type="buyer").first()
    headers = {"X-Buyer-Party-Id": buyer.id}
    base = f"/api/buyer/orders/{order.id}"
    blocker = report(client, work, 4)
    assert approve(client, blocker, "EXTEND_DEADLINE").status_code == 409
    order.buyer_party_id = buyer.id
    order.due_date = datetime.now(timezone.utc) + timedelta(days=4)
    db_session.commit()
    original = order.due_date
    result = approve(client, blocker, "EXTEND_DEADLINE").json()
    assert result["status"] == "AWAITING_BUYER" and not result["notifications_queued"]
    assert order.due_date == original
    assert approve(client, blocker).status_code == 409
    assert approve(client, blocker, "EXTEND_DEADLINE").status_code == 409
    assert not detail(client, work)["reportable_work"]
    response = client.get(base, headers=headers)
    assert "Private equipment" not in response.text and work.member_id not in response.text
    proposal = response.json()["extension"]
    assert proposal["status"] == "PENDING"
    assert datetime.fromisoformat(proposal["proposed_due_date"]) == original + timedelta(hours=48)
    url = f"{base}/extensions/{proposal['id']}/decision"
    accept = {"decision": "APPROVE"}
    wrong = create_access_token("buyer", "BUYER", order.shg_id, "other")
    assert client.post(url, headers={"Authorization": f"Bearer {wrong}"}, json=accept).status_code == 404
    assert client.post(url, json=accept).status_code == 401
    decline = client.post(url, headers=headers, json={"decision": "DECLINE"})
    assert decline.json()["extension"]["status"] == "DECLINED"
    assert order.due_date == original
    assert detail(client, work)["blockers"][0]["status"] == "OPEN"
    assert approve(client, blocker, "EXTEND_DEADLINE").is_success
    assert client.post(url, headers=headers, json=accept).status_code == 409
    pending = next(o for o in client.get("/api/buyer/orders", headers=headers).json()["orders"]
                   if o["order_id"] == order.id)["extension"]
    url = f"{base}/extensions/{pending['id']}/decision"
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "demo_enabled", False)
    assert client.post(url, headers=headers, json=accept).status_code == 401
    token = create_access_token(buyer.id, "BUYER", order.shg_id, buyer.id)
    auth = {"Authorization": f"Bearer {token}"}
    assert client.post(url, headers=auth, json=accept).is_success
    assert client.post(url, headers=auth, json=accept).status_code == 409
    monkeypatch.setattr(get_settings(), "demo_enabled", True)
    assert order.due_date == original + timedelta(hours=48)
    assert detail(client, work)["blockers"][0]["status"] == "RECOVERY_APPROVED"
    assert db_session.query(CommsLog).filter_by(message_category="BLOCKER_RECOVERY").count() == 1
    audit = db_session.query(Approval).filter_by(entity_id=blocker["blocker_id"], actor_type="BUYER").all()
    assert {a.decision for a in audit} == {"APPROVED", "REJECTED"}


def test_qc_completion_cancels_pending_request_and_rejects_late_decision(client, db_session, active_work):
    work = active_work()
    order = db_session.get(Order, work.order_id)
    buyer = db_session.query(Party).filter_by(party_type="buyer").first()
    order.buyer_party_id = buyer.id
    order.due_date = datetime.now(timezone.utc) + timedelta(days=5)
    db_session.commit()
    original = order.due_date
    blocker = report(client, work, 10)
    assert approve(client, blocker, "EXTEND_DEADLINE").is_success
    current = detail(client, work)
    request_id = current["blockers"][0]["extension"]["id"]
    record_human_qc_decision(
        db_session, order_id=order.id, assignment_id=work.id, submitted_media_id=None,
        reviewer_member_id=current["quality_rotation"]["selected_member_ids"][0],
        units_checked=10, outcome="PASS",
    )
    db_session.commit()
    request = client.get(f"/api/buyer/orders/{order.id}", headers={"X-Buyer-Party-Id": buyer.id}).json()
    assert request["extension"]["status"] == "CANCELLED"
    decision = client.post(f"/api/buyer/orders/{order.id}/extensions/{request_id}/decision",
                           headers={"X-Buyer-Party-Id": buyer.id}, json={"decision": "APPROVE"})
    assert decision.status_code == 409
    assert order.due_date == original
    assert detail(client, work)["blockers"][0]["status"] == "RESOLVED"


def test_capacity_reserves_later_deadlines_and_excludes_blocked_members(client, db_session, active_work):
    work = active_work()
    later = active_work("LATER")
    member = db_session.query(Member).filter(Member.id != work.member_id, Member.role == "member").first()
    member.skills = ["stitching"]
    member.available_minutes_per_day = 30
    later.member_id = member.id
    db_session.get(Order, later.order_id).due_date = datetime.now(timezone.utc) + timedelta(days=1)
    db_session.commit()
    report(client, work, 6)
    b = detail(client, work)["blockers"][0]
    # 60 minutes over two days, less 50 already committed tomorrow.
    assert next(c["max_units"] for c in b["candidates"] if c["member_id"] == member.id) == 2
    report(client, later, 2)
    assert approve(client, b, target_member_id=member.id, units=1).status_code == 409
