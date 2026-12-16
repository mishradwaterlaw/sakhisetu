"""Persist order deadline extension requests and buyer decisions."""

from alembic import op
from app.models.planning import DeadlineExtension

revision = "0006_deadline_extensions"
down_revision = "0005_blocker_reporter"
branch_labels = depends_on = None


def upgrade():
    DeadlineExtension.__table__.create(op.get_bind(), checkfirst=True)


def downgrade():
    DeadlineExtension.__table__.drop(op.get_bind(), checkfirst=True)
