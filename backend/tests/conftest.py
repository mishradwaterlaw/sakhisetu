"""Pytest fixtures with isolated SQLite test DB + buyer_order_summary_v view."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.seed import seed_demo_data


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE VIEW buyer_order_summary_v AS
                SELECT
                    o.id AS order_id,
                    o.order_code,
                    o.shg_id,
                    s.name AS shg_name,
                    o.buyer_party_id,
                    o.status,
                    o.quantity,
                    o.due_date,
                    o.agreed_price_per_unit_inr,
                    o.rubric_disagreement_risk,
                    o.created_at,
                    o.updated_at,
                    COALESCE((SELECT COUNT(*) FROM tasks t WHERE t.order_id = o.id), 0) AS total_tasks,
                    COALESCE((SELECT COUNT(*) FROM tasks t WHERE t.order_id = o.id AND t.status = 'COMPLETED'), 0) AS completed_tasks,
                    COALESCE((SELECT SUM(q.units_checked) FROM qc_checks q WHERE q.order_id = o.id AND q.outcome = 'PASS'), 0) AS group_qc_passed_units,
                    COALESCE((SELECT SUM(q.units_checked) FROM qc_checks q WHERE q.order_id = o.id AND q.outcome IN ('FLAG', 'ESCALATE')), 0) AS group_qc_flagged_units
                FROM orders o
                JOIN shgs s ON s.id = o.shg_id
                """
            )
        )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = TestingSession()
    seed_demo_data(session)
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def anonymous_client(db_session):
    def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    # Do not enter lifespan(app) in unit tests so TestClient uses the in-memory SQLite db_session
    # instead of attempting to connect to the default PostgreSQL host.
    yield TestClient(app)
    app.dependency_overrides.clear()

@pytest.fixture
def sign_in_as(db_session):
    from app.api.auth import hash_password
    from app.models.auth import LeaderAccount

    def login(client, member):
        username = "leader-" + member.id
        db_session.add(LeaderAccount(member_id=member.id, username=username, email=username+"@example.org",
                                     password_hash=hash_password("test-passphrase")))
        db_session.commit()
        assert client.post("/api/auth/login", json={"identifier": username, "password": "test-passphrase"}).is_success
    return login


@pytest.fixture
def client(db_session, anonymous_client, monkeypatch):
    from app.config import get_settings
    from app.models.people import Member
    leader = db_session.query(Member).filter_by(role="leader").one()
    settings = get_settings()
    monkeypatch.setattr(settings, "demo_enabled", True)
    monkeypatch.setattr(settings, "sakhi_jwt_secret", "isolated-test-signing-key" * 2)
    monkeypatch.setattr(settings, "whatsapp_gateway_keys", {"test-wa": leader.shg_id})
    monkeypatch.setattr(settings, "voice_gateway_keys", {"test-voice": leader.shg_id})
    authenticated = TestClient(app)
    assert authenticated.post("/api/auth/login", json={
        "identifier": "demo", "password": "SakhiDemo123",
    }).is_success
    yield authenticated
    authenticated.close()


@pytest.fixture
def active_work(db_session):
    from app.models.intake import Order
    from app.models.people import Member
    from app.models.planning import Task, TaskAssignment

    def create(code="ORD-BLOCK", **progress):
        member = db_session.query(Member).filter_by(name="Anita Kumari").one()
        order = Order(shg_id=member.shg_id, order_code=code, status="IN_PRODUCTION", quantity=10)
        db_session.add(order)
        db_session.flush()
        task = Task(order_id=order.id, step_name="stitch", required_skill="stitching",
                    total_units=10, minutes_per_unit=5, piece_rate_inr=15)
        db_session.add(task)
        db_session.flush()
        work = TaskAssignment(order_id=order.id, member_id=member.id, task_id=task.id,
                              assigned_units=10, status="APPROVED", estimated_minutes=50,
                              solver_explanation="Test allocation", **progress)
        db_session.add(work)
        db_session.commit()
        return work

    return create
