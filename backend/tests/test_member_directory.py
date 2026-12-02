from datetime import timedelta

from sqlalchemy import select

from app.models.base import utc_now
from app.models.communications import Conversation, ConversationMessage
from app.models.intake import Order
from app.models.people import Member, SHG
from app.models.planning import Task, TaskAssignment
from app.security import blind_index
from app.services.conversations import add_participant


def test_register_member_and_read_empty_work_profile(client, anonymous_client, db_session):
    leader = db_session.scalar(select(Member).where(Member.role == "leader"))
    root = f"/api/leader/shgs/{leader.shg_id}"
    headers = {"X-Leader-Id": leader.id}
    form = {"name": "  Asha  ", "phone": "98888 11111", "preferred_language": "kn"}
    assert anonymous_client.post(root + "/members", json=form, headers=headers).status_code == 401
    result = client.post(root + "/members", json=form, headers=headers)
    assert result.status_code == 201
    identifier = result.json()["member_id"]
    member = db_session.get(Member, identifier)
    assert member.shg_id == leader.shg_id and member.role == "member"
    assert member.name == "Asha" and member.phone_hash == blind_index("+919888811111")
    assert not member.has_completed_onboarding and member.available_minutes_per_day == 240
    assert member.skills == member.tools == []
    profile = root + "/members/" + identifier
    assert client.get(profile, headers=headers).json() == {"recent_assignments": [], "conversation_id": None, "conversations_by_channel": {}}
    open_url = f"{root}/communications/members/{identifier}/conversation"
    for channel in ("basic_phone_voice", "whatsapp_smartphone"):
        member.default_channel = channel
        db_session.commit()
        thread_id = client.put(open_url, headers=headers).json()["id"]
        assert client.put(open_url, headers=headers).json()["id"] == thread_id
        inbox = root + "/communications/conversations"
        thread = next(t for t in client.get(inbox, headers=headers).json()["conversations"] if t["id"] == thread_id)
        assert thread["channel"] == channel and thread["updated_at"] is None and thread["unread"] == 0
        assert client.get(f"{inbox}/{thread_id}", headers=headers).json()["messages"] == []
        assert client.get(profile, headers=headers).json()["conversations_by_channel"][channel] == thread_id
    client.post("/api/webhooks/whatsapp", headers={"Authorization": "Bearer test-wa"}, json={"shg_id": leader.shg_id, "sender_phone": member.phone_enc,
                                                "text": "First packing update"})
    assert any(m["text"] == "First packing update" for m in
               client.get(f"{inbox}/{thread_id}", headers=headers).json()["messages"])
    roster = client.get(root + "/dashboard").json()["members"]
    assert next(m for m in roster if m["id"] == identifier)["created_at"]
    assert client.post(root + "/members", json={**form, "phone": "+91 9888811111"}, headers=headers).status_code == 409
    assert client.post(root + "/members", json={**form, "phone": "abc"}, headers=headers).status_code == 422
    assert anonymous_client.get(profile, headers={"X-Leader-Id": identifier}).status_code == 401
    member.phone_hash = blind_index("9888811111")
    member.phone_enc = "9888811111"
    db_session.commit()
    assert client.post(root + "/members", json=form, headers=headers).status_code == 409
    other = SHG(name="Second SHG")
    db_session.add(other)
    db_session.commit()
    other_root = f"/api/leader/shgs/{other.id}/members"
    assert client.post(other_root, json=form, headers=headers).status_code == 403
    assert client.get(other_root + "/" + identifier, headers=headers).status_code == 403
    member.shg_id = other.id
    db_session.commit()
    assert client.get(profile, headers=headers).status_code == 404


def test_profile_recent_work_and_direct_thread_by_identity(client, db_session):
    leader = db_session.scalar(select(Member).where(Member.role == "leader"))
    member, namesake = db_session.scalars(select(Member).where(Member.role == "member").limit(2)).all()
    namesake.name = member.name
    order = db_session.scalar(select(Order).where(Order.shg_id == leader.shg_id))
    task = Task(order_id=order.id, step_name="stitch", required_skill="stitching", total_units=30,
                minutes_per_unit=2, piece_rate_inr=5)
    db_session.add(task)
    db_session.flush()
    now = utc_now()
    for i in range(1, 5):
        db_session.add(TaskAssignment(member_id=member.id, order_id=order.id, task_id=task.id,
            assigned_units=i, estimated_minutes=i * 2, solver_explanation="Assigned for stitching", created_at=now + timedelta(minutes=i)))
    for participant in (member, namesake):
        thread = Conversation(title=member.name, shg_id=leader.shg_id, kind="member", channel="basic_phone_voice")
        db_session.add(thread)
        db_session.flush()
        add_participant(db_session, thread.id, participant)
        db_session.add(ConversationMessage(conversation_id=thread.id, source_key=thread.id,
            direction="incoming", sender=member.name, body="Hello"))
        if participant == member:
            expected_thread = thread.id
    db_session.commit()
    profile = client.get(f"/api/leader/shgs/{leader.shg_id}/members/{member.id}",
                         headers={"X-Leader-Id": leader.id}).json()
    assert profile["conversations_by_channel"] == {"basic_phone_voice": expected_thread}
    assert profile["conversation_id"] == expected_thread
    assert [a["assigned_units"] for a in profile["recent_assignments"]] == [4, 3, 2]
    assert all(a["order_id"] == order.id and a["step_name"] == "stitch" for a in profile["recent_assignments"])
