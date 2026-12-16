"""Tests for outbound comms queue dispatch, lifecycle triggers, and member self-service IVR."""

from sqlalchemy import select

from app.models.governance import CommsLog
from app.models.intake import Order
from app.models.people import Member, SHG
from app.models.planning import Task, TaskAssignment


def _setup_proposed_order(db_session, *, code: str):
    shg = db_session.scalar(select(SHG))
    leader = db_session.scalar(select(Member).where(Member.shg_id == shg.id, Member.role == "leader"))
    members = db_session.scalars(select(Member).where(Member.shg_id == shg.id, Member.is_active.is_(True))).all()

    order = Order(shg_id=shg.id, order_code=code, status="ALLOCATION_PROPOSED", quantity=30)
    db_session.add(order)
    db_session.flush()

    task = Task(
        order_id=order.id,
        step_name="stitch",
        required_skill="stitching",
        total_units=30,
        minutes_per_unit=10.0,
        piece_rate_inr=25.0,
    )
    db_session.add(task)
    db_session.flush()

    # Pick one member per channel where available
    by_channel = {}
    for m in members:
        by_channel.setdefault(m.default_channel, m)
    chosen = list(by_channel.values())
    for m in chosen:
        db_session.add(
            TaskAssignment(
                order_id=order.id,
                task_id=task.id,
                member_id=m.id,
                assigned_units=10,
                estimated_minutes=100.0,
                solver_explanation="Solver plan",
                status="PROPOSED",
            )
        )
    db_session.commit()
    return shg.id, leader.id, order, chosen


def test_approve_allocation_dispatches_whatsapp_voice_and_cafe(client, db_session, monkeypatch):
    from app.config import get_settings
    from app.services import notifications

    urls = []

    async def sandbox_call(phone, url):
        urls.append(url)
        return {"status": "SANDBOX_CALL_QUEUED"}

    monkeypatch.setattr(notifications, "trigger_exotel_outbound_call", sandbox_call)
    monkeypatch.setenv("WHATSAPP_PROVIDER", "sandbox")
    monkeypatch.setenv("VOICE_PROVIDER", "sandbox")
    get_settings.cache_clear()
    try:
        shg_id, leader_id, order, chosen = _setup_proposed_order(db_session, code="ORD-COMMS1")

        approve_res = client.post(
            f"/api/leader/orders/{order.id}/approve-allocation",
            json={"leader_id": leader_id, "overrides": [], "new_assignments": []},
        )
        assert approve_res.status_code == 200
        body = approve_res.json()
        assert body["status"] == "ALLOCATION_APPROVED"
        assert body["notifications_queued"] == len(chosen)

        logs = db_session.scalars(
            select(CommsLog).where(
                CommsLog.shg_id == shg_id,
                CommsLog.message_category == "ALLOCATION_ASSIGNED",
            )
        ).all()
        assert len(logs) == len(chosen)

        statuses_by_channel = {log.channel: log.delivery_status for log in logs}
        assert statuses_by_channel["whatsapp_smartphone"] == "SANDBOX_SENT"
        assert statuses_by_channel["basic_phone_voice"] == "SANDBOX_CALL_QUEUED"
        assert statuses_by_channel["janai_cafe"] == "READY_FOR_CAFE_PICKUP"

        path = f"/api/leader/shgs/{shg_id}/communications/conversations"
        threads = client.get(path, params={"q": order.order_code}).json()["conversations"]
        assert len(threads) == len(chosen)
        from app.services.conversations import backfill_allocations
        backfill_allocations(db_session)
        db_session.commit()
        for member in chosen:
            thread, = [t for t in threads if t["title"] == member.name]
            assert thread["channel"] == member.default_channel
            assert "tasks" in thread["topics"] and thread["unread"] == 0
            assert thread["order_codes"] == [order.order_code]
            entry, = client.get(f"{path}/{thread['id']}").json()["messages"]
            assert entry["direction"] == "outgoing"
            assert "stitch: 10 units (~100m)" in entry["text"]
            assert entry["delivery_status"] == statuses_by_channel[member.default_channel]

        # The gateway receives a short-lived ticket for this specific notification.
        sample_log = logs[0]
        exoml_res = client.get(f"/api/webhooks/exotel/comms/{sample_log.id}")
        assert exoml_res.status_code == 401
        exoml_res = client.get(urls[0])
        assert exoml_res.status_code == 200
        assert "<Response>" in exoml_res.text
        assert order.order_code in exoml_res.text
    finally:
        get_settings.cache_clear()


def test_group_broadcast_immediate_and_scheduled(client, db_session):
    shg = db_session.scalar(select(SHG))
    leader = db_session.scalar(select(Member).where(Member.shg_id == shg.id, Member.role == "leader"))

    # Immediate broadcast
    r_now = client.post(
        f"/api/leader/shgs/{shg.id}/broadcast",
        json={
            "leader_id": leader.id,
            "fact_text": "Group meeting tomorrow at 10 AM.",
            "action_text": "Bring your finished tote bags.",
            "request_text": "Reply if you cannot attend.",
            "defer_seconds": 0,
        },
    )
    assert r_now.status_code == 200
    assert r_now.json()["queued"] == 5

    # Scheduled broadcast (defer_seconds=120 stays QUEUED until worker fires)
    r_sched = client.post(
        f"/api/leader/shgs/{shg.id}/broadcast",
        json={
            "leader_id": leader.id,
            "fact_text": "Scheduled reminder: QC starts at 4 PM.",
            "defer_seconds": 120,
        },
    )
    assert r_sched.status_code == 200
    sched_data = r_sched.json()
    assert sched_data["queued"] == 5
    assert sched_data["defer_seconds"] == 120
    first_log = db_session.get(CommsLog, sched_data["comms_ids"][0])
    assert first_log is not None
    assert first_log.delivery_status == "QUEUED"

    comms_res = client.get(f"/api/leader/shgs/{shg.id}/comms")
    assert comms_res.status_code == 200
    assert len(comms_res.json()["comms"]) >= 10


def test_member_self_service_ivr_menu_and_options(client, db_session):
    shg_id, leader_id, order, chosen = _setup_proposed_order(db_session, code="ORD-IVR1")

    res = client.post(
        f"/api/leader/orders/{order.id}/approve-allocation",
        json={"leader_id": leader_id, "overrides": [], "new_assignments": []},
    )
    assert res.status_code == 200

    member = chosen[0]

    # 1. Initial call (no digits) -> ExoML Gather menu
    menu_res = client.post(
        "/api/webhooks/exotel/self-service", headers={"Authorization": "Bearer test-voice"},
        json={"From": member.phone_enc, "shg_id": shg_id},
    )
    assert menu_res.status_code == 200
    assert "<Gather" in menu_res.text
    assert "Press 1 for your current job allocation" in menu_res.text

    # 2. Press 1 -> current job allocation
    opt1 = client.post(
        "/api/webhooks/exotel/self-service", headers={"Authorization": "Bearer test-voice"},
        json={"From": member.phone_enc, "digits": "1", "shg_id": shg_id},
    )
    assert opt1.status_code == 200
    assert order.order_code in opt1.text
    assert "10 units" in opt1.text

    # 3. Press 2 -> earnings & payout status
    opt2 = client.post(
        "/api/webhooks/exotel/self-service", headers={"Authorization": "Bearer test-voice"},
        json={"From": member.phone_enc, "digits": "2", "shg_id": shg_id},
    )
    assert opt2.status_code == 200
    assert "ledger balance" in opt2.text

    # 4. Press 3 -> replay latest CommsLog
    opt3 = client.post(
        "/api/webhooks/exotel/self-service", headers={"Authorization": "Bearer test-voice"},
        json={"From": member.phone_enc, "digits": "3", "shg_id": shg_id},
    )
    assert opt3.status_code == 200
    assert order.order_code in opt3.text


def test_p0_p1_fixes_blocker_auto_create_reject_draft_and_agent_events(client, db_session):
    shg_id, leader_id, order, chosen = _setup_proposed_order(db_session, code="ORD-FIX1")

    # Approve allocation -> quality_rotation should be auto-initialized on GET /orders/{id}
    res = client.post(
        f"/api/leader/orders/{order.id}/approve-allocation",
        json={"leader_id": leader_id, "overrides": [], "new_assignments": []},
    )
    assert res.status_code == 200
    detail = client.get(f"/api/leader/orders/{order.id}")
    assert detail.status_code == 200
    assert detail.json()["quality_rotation"] is not None
    assert len(detail.json()["quality_rotation"]["selected_member_ids"]) >= 1

    # Cafe no longer accepts blockers. WhatsApp still creates both recovery options.
    member = chosen[0]
    cafe_res = client.post(
        "/api/webhooks/janai-cafe",
        json={
            "shg_id": shg_id,
            "member_phone": member.phone_enc,
            "intent_override": "BLOCKER_REPORT",
            "notes_text": "Sewing machine belt snapped",
            "member_consented": True,
        },
    )
    assert cafe_res.status_code == 422
    assert not client.get(f"/api/leader/orders/{order.id}").json()["blockers"]
    response = client.post(
        "/api/webhooks/whatsapp", headers={"Authorization": "Bearer test-wa"},
        json={"sender_phone": member.phone_enc, "button_id": "BLOCKER_REPORT", "text": "Belt snapped"},
    )
    assert response.json()["status"] == "BLOCKER_REPORTED"

    detail_after = client.get(f"/api/leader/orders/{order.id}").json()
    open_blockers = [b for b in detail_after["blockers"] if b["status"] == "OPEN"]
    assert len(open_blockers) >= 1
    assert len(open_blockers[0]["options"]) == 2

    # Draft reject works cleanly
    draft = Order(shg_id=shg_id, order_code="ORD-REJ1", status="DRAFT", quantity=5)
    db_session.add(draft)
    db_session.commit()
    rej = client.post(
        f"/api/leader/orders/{draft.id}/reject",
        json={"leader_id": leader_id, "reason": "Duplicate"},
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "CANCELLED"

    # Agent events endpoint returns recent traced events
    ev_res = client.get(f"/api/leader/shgs/{shg_id}/agent-events")
    assert ev_res.status_code == 200
    assert len(ev_res.json()["events"]) >= 1

    # Member phone & channel update re-hashes blind index for IVR/WhatsApp
    upd = client.put(
        f"/api/leader/members/{member.id}/contact",
        json={"phone": "+919911223344", "default_channel": "whatsapp_smartphone"},
    )
    assert upd.status_code == 200
    assert upd.json()["phone"] == "+919911223344"

    ivr_new = client.post(
        "/api/webhooks/exotel/self-service",
        headers={"Authorization": "Bearer test-voice"},
        json={"From": "+919911223344", "shg_id": shg_id},
    )
    assert ivr_new.status_code == 200
    assert "<Gather" in ivr_new.text

    # Retry & Fallback to Voice Call on CommsLog
    comms_list = client.get(f"/api/leader/shgs/{shg_id}/comms").json()["comms"]
    assert len(comms_list) >= 1
    retry_res = client.post(
        f"/api/leader/comms/{comms_list[0]['id']}/retry",
        json={"fallback_channel": "basic_phone_voice"},
    )
    assert retry_res.status_code == 200
    assert retry_res.json()["channel"] == "basic_phone_voice"
