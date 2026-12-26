"""Revision ID: 0037_ai_evaluation_runs
Revises: 0036
Create Date: 2026-12-22

Add backward-compatible ai_evaluation_runs table for persisting AI Model
Evaluation & Intelligence Dashboard benchmark runs and history.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0037"
down_revision = "0036"
branch_labels = None
depends_on = None


def _table_exists(bind, table_name: str) -> bool:
    return table_name in inspect(bind).get_table_names()


def upgrade() -> None:
    bind = op.get_bind()
    if _table_exists(bind, "ai_evaluation_runs"):
        return

    op.create_table(
        "ai_evaluation_runs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("version_label", sa.String(80), nullable=False),
        sa.Column(
            "organization_id",
            sa.Uuid(),
            sa.ForeignKey("organizations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "triggered_by_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("dataset_name", sa.String(120), nullable=False),
        sa.Column("dataset_version", sa.String(40), nullable=False, server_default="1.0.0"),
        sa.Column("dataset_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("threshold", sa.Float(), nullable=False, server_default="50.0"),
        sa.Column("status", sa.String(30), nullable=False, server_default="completed"),
        sa.Column("classification_metrics", sa.JSON(), nullable=True),
        sa.Column("ranking_metrics", sa.JSON(), nullable=True),
        sa.Column("model_comparison", sa.JSON(), nullable=True),
        sa.Column("parsing_metrics", sa.JSON(), nullable=True),
        sa.Column("explainability_metrics", sa.JSON(), nullable=True),
        sa.Column("system_snapshot", sa.JSON(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_ai_evaluation_runs_version_label", "ai_evaluation_runs", ["version_label"])
    op.create_index("ix_ai_evaluation_runs_organization_id", "ai_evaluation_runs", ["organization_id"])
    op.create_index("ix_ai_evaluation_runs_triggered_by_id", "ai_evaluation_runs", ["triggered_by_id"])
    op.create_index("ix_ai_evaluation_runs_status", "ai_evaluation_runs", ["status"])


def downgrade() -> None:
    bind = op.get_bind()
    if not _table_exists(bind, "ai_evaluation_runs"):
        return
    op.drop_index("ix_ai_evaluation_runs_status", table_name="ai_evaluation_runs")
    op.drop_index("ix_ai_evaluation_runs_triggered_by_id", table_name="ai_evaluation_runs")
    op.drop_index("ix_ai_evaluation_runs_organization_id", table_name="ai_evaluation_runs")
    op.drop_index("ix_ai_evaluation_runs_version_label", table_name="ai_evaluation_runs")
    op.drop_table("ai_evaluation_runs")
