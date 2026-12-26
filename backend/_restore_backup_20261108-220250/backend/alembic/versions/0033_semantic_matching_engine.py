"""Add semantic job matching columns: scoring_weights to jobs, and transferable_skills, scoring_weights, match_details, explanation_report to screening_results

Revision ID: 0033
Revises: 0032
Create Date: 2026-11-08

Supports PostgreSQL and SQLite.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def _column_exists(bind, table_name: str, column_name: str) -> bool:
    insp = inspect(bind)
    columns = [c["name"] for c in insp.get_columns(table_name)]
    return column_name in columns


def upgrade() -> None:
    bind = op.get_bind()

    # Add scoring_weights to jobs if not present
    if not _column_exists(bind, "jobs", "scoring_weights"):
        op.add_column("jobs", sa.Column("scoring_weights", sa.JSON(), nullable=True))

    # Add new semantic matching columns to screening_results
    if not _column_exists(bind, "screening_results", "transferable_skills"):
        op.add_column("screening_results", sa.Column("transferable_skills", sa.JSON(), nullable=True))

    if not _column_exists(bind, "screening_results", "scoring_weights"):
        op.add_column("screening_results", sa.Column("scoring_weights", sa.JSON(), nullable=True))

    if not _column_exists(bind, "screening_results", "match_details"):
        op.add_column("screening_results", sa.Column("match_details", sa.JSON(), nullable=True))

    if not _column_exists(bind, "screening_results", "explanation_report"):
        op.add_column("screening_results", sa.Column("explanation_report", sa.JSON(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()

    if _column_exists(bind, "screening_results", "explanation_report"):
        op.drop_column("screening_results", "explanation_report")

    if _column_exists(bind, "screening_results", "match_details"):
        op.drop_column("screening_results", "match_details")

    if _column_exists(bind, "screening_results", "scoring_weights"):
        op.drop_column("screening_results", "scoring_weights")

    if _column_exists(bind, "screening_results", "transferable_skills"):
        op.drop_column("screening_results", "transferable_skills")

    if _column_exists(bind, "jobs", "scoring_weights"):
        op.drop_column("jobs", "scoring_weights")
