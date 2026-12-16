"""Leader account lifecycle and isolation across browser and channel entry points."""
import time

from sqlalchemy import select

from app.api.auth import COOKIE, digest
from app.config import get_settings
from app.models.auth import LeaderAccount, LeaderSession
from app.models.governance import Approval
from app.models.intake import InboundMessage, Order
from app.models.money import PayoutBatch
from app.models.people import Member, SHG


def signup(client, n=1, **changes):
    form = dict(username=f" Leader{n} ", email=f"LEADER{n}@example.org", password="a long passphrase",
                name=f"Leader {n}", group_name=f"Group {n}", village="Mysuru", phone=f"988880000{n}", language="kn")
    return client.post("/api/auth/register", json={**form, **changes})


def test_registration_login_and_revocation(anonymous_client, db_session, monkeypatch):
    client = anonymous_client
    created = signup(client)
    assert created.status_code == 201
    me = created.json()
    cookie = created.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "max-age=86400" in cookie
    assert client.get("/api/auth/me").json() == me
    account = db_session.get(LeaderAccount, me["leader_id"])
    assert account.username == "leader1" and account.email == "leader1@example.org"
    assert account.password_hash.startswith("$argon2id$")
    for duplicate in ({"username": "LEADER1"}, {"email": "leader1@example.org"}, {"phone": "9888800001"}):
        assert signup(client, 2, **duplicate).status_code == 409
    assert signup(client, 2, username="u@example.org").status_code == 422
    assert db_session.query(SHG).count() == 2  # existing fixture group plus the successful signup
    assert db_session.query(LeaderAccount).count() == 2  # demo and newly registered leader

    old_cookie = client.cookies.get(COOKIE)
    assert client.post("/api/auth/logout", headers={"Origin": "https://different.example"}).status_code == 403
    assert client.post("/api/auth/logout").is_success
    assert client.get("/api/auth/me", headers={"Cookie": f"{COOKIE}={old_cookie}"}).status_code == 401
    login = "/api/auth/login"
    assert client.post(login, json={"identifier": "leader1", "password": "incorrect"}).status_code == 401
    for identifier in ("LEADER1", " leader1@Example.org "):
        assert client.post(login, json={"identifier": identifier, "password": "a long passphrase"}).is_success
    session = db_session.get(LeaderSession, digest(client.cookies.get(COOKIE)))
    leader = db_session.get(Member, me["leader_id"])
    for row in (leader, leader.shg):
        row.is_active = False
        db_session.commit()
        assert client.get("/api/auth/me").status_code == 401
        row.is_active = True
        db_session.commit()
    session.expires = int(time.time()) - 1
    db_session.commit()
    assert client.get("/api/auth/me").status_code == 401
    monkeypatch.setattr(get_settings(), "web_origin", "https://workspace.example")
    response = client.post(login, json={"identifier": "leader1", "password": "a long passphrase"})
    assert "; Secure" in response.headers["set-cookie"]


def test_sign_in_throttles_unknown_accounts(anonymous_client):
    for _ in range(15):
        assert anonymous_client.post("/api/auth/login", json={"identifier": "missing", "password": "wrong"}).status_code == 401
    assert anonymous_client.post("/api/auth/login", json={"identifier": " MISSING ", "password": "wrong"}).status_code == 429


def test_private_resources_and_nested_ids(client, anonymous_client, db_session):
    original = client.get("/api/auth/me").json()
    order = db_session.scalar(select(Order).where(Order.shg_id == original["shg_id"]))
    batch = PayoutBatch(order_id=order.id, shg_id=order.shg_id)
    db_session.add(batch)
    db_session.commit()
    other = signup(anonymous_client, 2).json()
    base = "/api/leader"
    root = f"{base}/shgs/{other['shg_id']}"
    dash = anonymous_client.get(root + "/dashboard").json()
    assert dash["orders"] == dash["buyers"] == []
    assert [m["id"] for m in dash["members"]] == [other["leader_id"]]
    assert anonymous_client.get(f"{base}/orders/{order.id}").status_code == 404
    assert anonymous_client.get(f"{base}/payouts/{batch.id}/export-bank-csv").status_code == 404
    assert anonymous_client.post(f"{base}/orders/{order.id}/confirm", json={}).status_code == 404
    assert anonymous_client.post(root + "/broadcast", json={"fact_text": "notice", "member_ids": [original["leader_id"]]}).status_code == 404
    manual = {"shg_id": other["shg_id"], "buyer_party_id": order.buyer_party_id, "product_name": "Bag",
              "quantity": 1, "offered_price_per_unit_inr": 100}
    assert anonymous_client.post(base + "/orders/manual", json=manual).status_code == 404
    assert client.post(f"{base}/orders/{order.id}/blockers", json={"assignment_id": "unknown", "reported_by_member_id": other["leader_id"],
                       "reason": "missing parts", "remaining_units": 1}).status_code == 404
    assert client.post(f"{base}/orders/{order.id}/confirm", json={"leader_id": other["leader_id"]}).is_success
    assert db_session.scalar(select(Approval.actor_id).where(Approval.entity_id == order.id)) == original["leader_id"]


def test_channels_route_by_member_and_trusted_receiver(anonymous_client, db_session, monkeypatch):
    client = anonymous_client
    members = []
    for n in (1, 2):
        leader = signup(client, n).json()
        group = leader["shg_id"]
        phone = f"+91987770000{n}"
        member = client.post(f"/api/leader/shgs/{group}/members", json={
            "name": f"Member {n}", "preferred_language": "en", "phone": phone,
            "default_channel": "whatsapp_smartphone" if n == 1 else "basic_phone_voice"})
        assert member.status_code == 201
        members.append((group, phone, member.json()["member_id"]))
    settings = get_settings()
    monkeypatch.setattr(settings, "voice_gateway_keys", {"voice": "*"})
    monkeypatch.setattr(settings, "whatsapp_gateway_keys", {"wa": "*", "wa-local": members[0][0]})
    voice = {"Authorization": "Bearer voice"}
    whatsapp = {"Authorization": "Bearer wa"}
    for i, (group, phone, member_id) in enumerate(members):
        data = {"sender_phone": phone, "text": "packing update"}
        assert client.post("/api/webhooks/whatsapp", json=data).status_code == 401
        result = client.post("/api/webhooks/whatsapp", json=data, headers=whatsapp)
        msg = db_session.get(InboundMessage, result.json()["inbound_message_id"])
        assert (msg.shg_id, msg.sender_member_id) == (group, member_id)
        other_group = members[1-i][0]
        assert client.post("/api/webhooks/whatsapp", json={**data, "shg_id": other_group}, headers=whatsapp).status_code == 403
        ivr = "/api/webhooks/exotel/self-service"
        assert client.post(ivr, json={"From": phone}).status_code == 401
        assert f"Member {i+1}" in client.post(ivr, json={"From": phone}, headers=voice).text
        assert client.post(ivr, json={"From": phone, "shg_id": other_group}, headers=voice).status_code == 403
        assert client.get(f"/api/member/{member_id}/record", headers={"X-Member-Id": member_id}).status_code == 401
    unknown = {"sender_phone": "+919811111111", "shg_id": members[0][0], "text": "new buyer"}
    assert client.post("/api/webhooks/whatsapp", json=unknown, headers=whatsapp).status_code == 403
    result = client.post("/api/webhooks/whatsapp", json=unknown, headers={"Authorization": "Bearer wa-local"})
    assert result.json()["status"] == "QUARANTINED"
    assert client.post("/api/webhooks/janai-cafe", json={"member_phone": members[0][1], "notes_text": "update",
                       "member_consented": True}).status_code == 403


def test_demo_buyer_cannot_follow_contact_into_real_group(anonymous_client, db_session, monkeypatch):
    http = anonymous_client
    monkeypatch.setattr(get_settings(), "demo_enabled", False)
    assert http.post("/api/bootstrap").status_code == 404
    monkeypatch.setattr(get_settings(), "demo_enabled", True)
    boot = http.post("/api/bootstrap").json()
    assert set(boot) == {"buyer_party_id"}
    headers = {"X-Buyer-Party-Id": boot["buyer_party_id"]}
    real = signup(http, 3).json()
    order = Order(shg_id=real["shg_id"], buyer_party_id=boot["buyer_party_id"], order_code="PRIVATE")
    db_session.add(order)
    db_session.commit()
    assert "PRIVATE" not in http.get("/api/buyer/orders", headers=headers).text
    assert http.get(f"/api/buyer/orders/{order.id}", headers=headers).status_code == 404
    assert http.post(f"/api/buyer/orders/{order.id}/revised-offer", headers=headers,
                     json={"offered_price_per_unit_inr": 12}).status_code == 404


def test_outbound_destination_and_personal_replay(anonymous_client, db_session, monkeypatch):
    from app.services import notifications

    http = anonymous_client
    calls, texts = [], []

    async def call(phone, url):
        calls.append((phone, url))
        return {"status": "SANDBOX_CALL_QUEUED"}

    async def send(phone, prompt):
        texts.append((phone, prompt.fact))
        return {"status": "SANDBOX_SENT"}

    monkeypatch.setattr(notifications, "trigger_exotel_outbound_call", call)
    monkeypatch.setattr(notifications, "send_whatsapp_prompt", send)
    monkeypatch.setattr(get_settings(), "voice_gateway_keys", {"test-voice": "*"})
    for n in (1, 2):
        group = signup(http, n).json()["shg_id"]
        root = f"/api/leader/shgs/{group}"
        for digit, channel in [(1, "basic_phone_voice"), (2, "whatsapp_smartphone")]:
            phone = f"+9198800000{n}{digit}"
            member = http.post(root + "/members", json={"name": "Member", "phone": phone,
                        "preferred_language": "en", "default_channel": channel}).json()["member_id"]
            response = http.post(root + "/broadcast", json={"fact_text": f"Group {n} notice", "member_ids": [member]})
            assert response.is_success
            replay = http.post("/api/webhooks/exotel/self-service", headers={"Authorization": "Bearer test-voice"},
                               json={"From": phone, "digits": "3"})
            assert f"Group {n} notice" in replay.text
    assert texts == [("+919880000012", "Group 1 notice"), ("+919880000022", "Group 2 notice")]
    for n, (phone, url) in enumerate(calls, 1):
        assert phone == f"+9198800000{n}1"
        assert f"Group {n} notice" in http.get(url).text
    assert len(calls) == 2
    foreign_ticket = calls[0][1].split("?")[1]
    assert http.get(calls[1][1].split("?")[0] + "?" + foreign_ticket).status_code == 401


def test_self_profile_edit_is_atomic_and_session_scoped(anonymous_client, db_session):
    client = anonymous_client
    path = "/api/auth/profile"
    assert client.get(path, headers={"X-Leader-Id": "claimed"}).status_code == 401
    first = signup(client, 1).json()
    first_profile = client.get(path).json()
    second = signup(client, 2).json()
    original = client.get(path).json()
    details = dict(name="Updated leader", phone="9876501234", email="New@Example.org", language="hi")
    for conflict in ({"phone": first_profile["phone"]}, {"email": first_profile["email"]}):
        assert client.put(path, json={**details, **conflict}).status_code == 409
        assert client.get(path).json() == original
    result = client.put(path, json={**details, "leader_id": first["leader_id"]}).json()
    assert result["username"] == original["username"] and result["group"] == original["group"]
    assert result["phone"] == "+919876501234" and result["email"] == "new@example.org"
    assert result["name"] == details["name"] and result["language"] == "hi"
    assert db_session.get(Member, first["leader_id"]).name == first_profile["name"]
    assert client.post("/api/auth/logout").is_success
    assert client.put(path, json=details).status_code == 401
    login = client.post("/api/auth/login", json={"identifier": result["email"], "password": "a long passphrase"})
    assert login.json()["leader_id"] == second["leader_id"]
    assert client.get(path).json() == result


def test_first_buyer_and_manual_order(client, anonymous_client, db_session):
    group = signup(anonymous_client, 2).json()
    root = f"/api/leader/shgs/{group['shg_id']}"
    data = {"name": "  Asha Textiles  ", "phone": "98765 43210"}
    assert client.post(root + "/buyers", json=data).status_code == 403
    for invalid in ({"name": " "}, {"phone": "123"}):
        assert anonymous_client.post(root + "/buyers", json=data | invalid).status_code == 422

    response = anonymous_client.post(root + "/buyers", json=data)
    assert response.status_code == 201
    buyer = response.json()
    assert buyer["name"] == "Asha Textiles"
    assert anonymous_client.post(root + "/buyers", json=data | {"phone": "+919876543210"}).status_code == 409
    assert anonymous_client.get(root + "/dashboard").json()["buyers"] == [buyer]

    result = anonymous_client.post("/api/leader/orders/manual", json={
        "shg_id": group["shg_id"], "buyer_party_id": buyer["id"], "product_name": "Cotton Tote Bag",
        "quantity": 20, "offered_price_per_unit_inr": 70,
    }).json()
    order = db_session.get(Order, result["order_id"])
    assert order.status == "DRAFT"
    assert order.buyer_party_id == buyer["id"]


def test_simulate_order_without_gateway_credentials(anonymous_client, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "whatsapp_gateway_keys", {})
    client = anonymous_client
    path = "/api/leader/orders/simulate"
    assert client.post(path).status_code == 401
    me = signup(client).json()
    buyer_ids = set()
    for _ in range(2):
        result = client.post(path)
        assert result.status_code == 200, result.text
        order = db_session.get(Order, result.json()["order_id"])
        assert order.shg_id == me["shg_id"]
        assert order.status == "DRAFT"
        assert order.quantity == 40 and order.offered_price_per_unit_inr == 185
        buyer_ids.add(order.buyer_party_id)
        assert client.get("/api/auth/me").json() == me
    assert len(buyer_ids) == 1
    dashboard = client.get(f"/api/leader/shgs/{me['shg_id']}/dashboard").json()
    assert len(dashboard["orders"]) == 2
    assert all(row["buyer_name"] == "Sample Buyer" for row in dashboard["orders"])


def test_demo_login_survives_restart_and_respects_demo_flag(anonymous_client, db_session, monkeypatch):
    from app.seed import seed_demo_data

    client = anonymous_client
    monkeypatch.setattr(get_settings(), "demo_enabled", True)
    credentials = {"identifier": "demo", "password": "SakhiDemo123"}
    leader = client.post("/api/auth/login", json=credentials).json()
    assert leader["name"] == "Lakshmi Devi"
    account = db_session.get(LeaderAccount, leader["leader_id"])
    original_hash = account.password_hash
    assert original_hash.startswith("$argon2id$")
    assert seed_demo_data(db_session)["leader_id"] == leader["leader_id"]
    assert account.password_hash == original_hash
    dashboard = client.get(f"/api/leader/shgs/{leader['shg_id']}/dashboard").json()
    assert dashboard["shg"]["name"] == "Kaveri Mahila Sangha"
    assert dashboard["orders"]
    monkeypatch.setattr(get_settings(), "demo_enabled", False)
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/login", json=credentials).status_code == 401
