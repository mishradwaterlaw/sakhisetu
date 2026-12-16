"""Record the authenticated leader who entered a member's blocker."""

from alembic import op
import sqlalchemy as sa

revision = "0005_blocker_reporter"
down_revision = "0004_allocation_conversations"
branch_labels = depends_on = None


def upgrade():
    # Revision 0001 creates the current metadata on a fresh installation.
    columns = sa.inspect(op.get_bind()).get_columns("blockers")
    if not any(c["name"] == "submitted_by_leader_id" for c in columns):
        op.add_column("blockers", sa.Column("submitted_by_leader_id", sa.String(36), nullable=True))


def downgrade():
    op.drop_column("blockers", "submitted_by_leader_id")
