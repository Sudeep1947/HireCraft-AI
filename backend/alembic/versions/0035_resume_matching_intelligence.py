"""Revision ID: 0035_resume_matching_intelligence
Revises: 0034
Create Date: 2026-11-13

Add matching_evaluations and matching_simulations tables for reproducible
AI matching audits, explainability feature contribution records, and what-if simulations.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None


def _table_exists(bind, table_name: str) -> bool:
    insp = inspect(bind)
    return table_name in insp.get_table_names()


def upgrade() -> None:
    bind = op.get_bind()

    if not _table_exists(bind, "matching_evaluations"):
        op.create_table(
            "matching_evaluations",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("job_id", sa.Uuid(), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("candidate_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("organization_id", sa.Uuid(), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True, index=True),
            sa.Column("overall_score", sa.Integer(), nullable=False),
            sa.Column("required_skill_score", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("preferred_skill_score", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("experience_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("education_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("project_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("certification_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("semantic_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("matched_skills", sa.JSON(), nullable=True),
            sa.Column("missing_required_skills", sa.JSON(), nullable=True),
            sa.Column("missing_preferred_skills", sa.JSON(), nullable=True),
            sa.Column("transferable_skills", sa.JSON(), nullable=True),
            sa.Column("match_evidence", sa.JSON(), nullable=True),
            sa.Column("feature_contributions", sa.JSON(), nullable=True),
            sa.Column("scoring_weights_used", sa.JSON(), nullable=True),
            sa.Column("model_version", sa.String(100), nullable=False, server_default="MatchingEngine-v2"),
            sa.Column("evaluation_latency_ms", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if not _table_exists(bind, "matching_simulations"):
        op.create_table(
            "matching_simulations",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("job_id", sa.Uuid(), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("recruiter_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("original_weights", sa.JSON(), nullable=False),
            sa.Column("simulated_weights", sa.JSON(), nullable=False),
            sa.Column("simulated_required_skills", sa.JSON(), nullable=True),
            sa.Column("simulated_preferred_skills", sa.JSON(), nullable=True),
            sa.Column("simulated_experience_required", sa.String(255), nullable=True),
            sa.Column("simulation_results", sa.JSON(), nullable=True),
            sa.Column("candidates_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("avg_score_shift", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )


def downgrade() -> None:
    bind = op.get_bind()
    if _table_exists(bind, "matching_simulations"):
        op.drop_table("matching_simulations")
    if _table_exists(bind, "matching_evaluations"):
        op.drop_table("matching_evaluations")
