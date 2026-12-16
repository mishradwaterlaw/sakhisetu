from datetime import timedelta

import pytest

from app.models.governance import CommsLog
from app.models.people import Member
from app.models.planning import Blocker


def test_report_assignment_and_refresh(client, db_session, active_work):
    work = active_work(completed_units=3, passed_units=2)
    other = active_work("ORD-OTHER", passed_units=5)
    active_work("ORD-DONE", completed_units=10)
    active_work("ORD-PASSED", passed_units=10)
    leader = client.get("/api/auth/me").json()
    dashboard = f"/api/leader/shgs/{leader['shg_id']}/dashboard"
    order = f"/api/leader/orders/{work.order_id}"

    def row(data):
        return next(r for r in data["member_live_status"] if r["member_id"] == work.member_id)

    choices = row(client.get(dashboard).json())["reportable_work"]
    assert [(a["id"], a["remaining_units"]) for a in choices] == [(work.id, 7), (other.id, 5)]
    assert client.get(order).json()["reportable_work"] == choices[:1]
    body = dict(reported_by_member_id=work.member_id, assignment_id=work.id,
                reason="Power outage", remaining_units=7, leader_id=work.member_id)

    def report(**changes):
        return client.post(order + "/blockers", json={**body, **changes})

    assert report(reported_by_member_id=leader["leader_id"]).status_code == 404
    assert report(assignment_id=other.id).status_code == 404
    assert report(assignment_id=None).status_code == 422
    assert report(reason=" ").status_code == 422
    assert report(remaining_units=0).status_code == 422
    assert report(remaining_units=6).status_code == report(remaining_units=8).status_code == 409
    result = report().json()
    blocker = db_session.get(Blocker, result["blocker_id"])
    assert blocker.submitted_by_leader_id == leader["leader_id"]
    assert blocker.reported_by_member_id == work.member_id
    assert len(result["options"]) == 2
    assert report().status_code == 409
    dash = client.get(dashboard).json()
    assert row(dash)["live_status"] == "BLOCKED"
    assert row(dash)["reportable_work"] == choices[1:]
    assert dash["open_blockers"] == [dict(
        id=blocker.id, order_id=work.order_id, order_code="ORD-BLOCK", step_name="stitch",
        member_name="Anita Kumari", reason="Power outage", remaining_units=7,
    )]
    detail = client.get(order).json()
    assert not detail["reportable_work"]
    assert detail["blockers"][0]["assignment_id"] == work.id


@pytest.mark.parametrize("voice", [True, False])
def test_channel_clarifies_and_preserves_original_report(client, db_session, active_work, voice):
    work = active_work("ORD-A", passed_units=3)
    other = active_work("ORD-B")
    phone = db_session.get(Member, work.member_id).phone_enc

    def send(code=None):
        if voice:
            return client.post("/api/webhooks/exotel", headers={"Authorization": "Bearer test-voice"},
                               json={"From": phone, "digits": code or "2",
                                     "transcript": None if code else "Machine broke"}).json()
        return client.post("/api/webhooks/whatsapp", headers={"Authorization": "Bearer test-wa"},
                           json={"sender_phone": phone, "text": f"BLOCKER {code}" if code else "Machine broke"}).json()

    prompt = send()
    assert prompt["status"] == "CLARIFY"
    script = prompt["clarification_prompt"]["spoken_script" if voice else "body"]
    assert "11 for ORD-A" in script and "12 for ORD-B" in script
    assert not db_session.query(Blocker).count()
    other.status = "REASSIGNED"
    db_session.commit()
    assert send("11")["status"] == "BLOCKER_REPORTED"
    report = db_session.query(Blocker).one()
    assert report.assignment_id == work.id and report.remaining_units == 7
    assert report.reason == "Machine broke"
    assert report.source_message_id == prompt["inbound_message_id"]
    assert send()["status"] == "CLARIFY"
    assert db_session.query(Blocker).count() == 1


def test_finished_work_and_no_outstanding_assignment(client, db_session, active_work):
    phone = db_session.get(Member, active_work(completed_units=10).member_id).phone_enc
    body = {"member_phone": phone, "notes_text": "machine broken", "member_consented": True}
    assert client.post("/api/webhooks/janai-cafe", json=body).status_code == 422
    response = client.post("/api/webhooks/janai-cafe", json={
        **body, "intent_override": "FINISHED_WORK", "notes_text": "Finished ten pieces",
    })
    assert response.json()["status"] == "FINISHED_WORK"
    result = client.post("/api/webhooks/exotel", headers={"Authorization": "Bearer test-voice"},
                         json={"From": phone, "digits": "2"})
    assert result.json()["status"] == "CLARIFY"
    assert not db_session.query(Blocker).count()


@pytest.mark.parametrize("expired", [False, True])
def test_stale_choice_never_switches_to_a_different_assignment(client, db_session, active_work, expired):
    first = active_work("ORD-A")
    active_work("ORD-B")
    phone = db_session.get(Member, first.member_id).phone_enc

    def send(text):
        return client.post("/api/webhooks/whatsapp", headers={"Authorization": "Bearer test-wa"},
                           json={"sender_phone": phone, "text": text}).json()

    assert send("Machine broken")["status"] == "CLARIFY"
    if expired:
        prompt = db_session.query(CommsLog).filter_by(
            message_category="CLARIFICATION", recipient_member_id=first.member_id,
        ).one()
        prompt.created_at -= timedelta(minutes=31)
    else:
        first.status = "REASSIGNED"
    db_session.commit()
    assert send("BLOCKER 11")["status"] == "CLARIFY"
    assert not db_session.query(Blocker).count()
