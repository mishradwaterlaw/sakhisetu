"""Show previously queued workloads in member conversations without dispatching them."""

from alembic import op
from sqlalchemy.orm import Session

from app.services.conversations import backfill_allocations

revision = "0004_allocation_conversations"
down_revision = "0003_leader_accounts"
branch_labels = depends_on = None


def upgrade():
    with Session(bind=op.get_bind()) as db:
        backfill_allocations(db)
        db.commit()


def downgrade():
    # Keep existing conversation history and read markers.
    pass
