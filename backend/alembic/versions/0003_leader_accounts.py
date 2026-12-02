"""Add credentials and backfill buyer relationships without changing group records."""
from alembic import op
from sqlalchemy import text
from app.database import Base

revision = "0003_leader_accounts"
down_revision = "0002_conversations"
branch_labels = depends_on = None
tables = ("leader_accounts", "leader_sessions", "login_windows", "group_buyers")


def upgrade():
    conn = op.get_bind()
    for name in tables:
        Base.metadata.tables[name].create(conn, checkfirst=True)
    conn.execute(text("""
        INSERT INTO group_buyers (shg_id, party_id)
        SELECT r.shg_id, r.party_id FROM (
          SELECT shg_id, buyer_party_id AS party_id FROM orders
          UNION SELECT shg_id, sender_party_id FROM inbound_messages
        ) r JOIN parties p ON p.id = r.party_id
        WHERE r.shg_id IS NOT NULL AND p.party_type = 'buyer'
        ON CONFLICT DO NOTHING
    """))


def downgrade():
    for name in reversed(tables):
        Base.metadata.tables[name].drop(op.get_bind(), checkfirst=True)
