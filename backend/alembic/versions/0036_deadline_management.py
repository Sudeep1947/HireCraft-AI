"""Revision ID: 0036_deadline_management
Revises: 0035
Create Date: 2026-12-22

Add nullable, backward-compatible deadline columns for:
- interviews.completion_deadline (distinct from scheduled_at)
- candidate_assessments.submission_deadline (distinct from expires_at attempt timer)
- candidate_documents.submission_deadline and extension_granted_until
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0036"
down_revision = "0035"
branch_labels = None
depends_on = None


def _table_exists(bind, table_name: str) -> bool:
    return table_name in inspect(bind).get_table_names()


def _column_exists(bind, table_name: str, column_name: str) -> bool:
    if not _table_exists(bind, table_name):
        return False
    return column_name in {c["name"] for c in inspect(bind).get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()

    additions = [
        ("interviews", "completion_deadline"),
        ("candidate_assessments", "submission_deadline"),
        ("candidate_documents", "submission_deadline"),
        ("candidate_documents", "extension_granted_until"),
    ]
    for table_name, column_name in additions:
        if _table_exists(bind, table_name) and not _column_exists(bind, table_name, column_name):
            op.add_column(
                table_name,
                sa.Column(column_name, sa.DateTime(timezone=True), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()

    removals = [
        ("candidate_documents", "extension_granted_until"),
        ("candidate_documents", "submission_deadline"),
        ("candidate_assessments", "submission_deadline"),
        ("interviews", "completion_deadline"),
    ]
    for table_name, column_name in removals:
        if _table_exists(bind, table_name) and _column_exists(bind, table_name, column_name):
            with op.batch_alter_table(table_name) as batch_op:
                batch_op.drop_column(column_name)
