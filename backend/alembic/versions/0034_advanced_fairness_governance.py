"""Create Advanced AI Fairness and Governance tables

Revision ID: 0034
Revises: 0033
Create Date: 2026-11-13

Supports PostgreSQL and SQLite.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0034"
down_revision = "0033"
branch_labels = None
depends_on = None


def _table_exists(bind, table_name: str) -> bool:
    insp = inspect(bind)
    return table_name in insp.get_table_names()


def upgrade() -> None:
    bind = op.get_bind()

    # 1. demographic_audit_data
    if not _table_exists(bind, "demographic_audit_data"):
        op.create_table(
            "demographic_audit_data",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("candidate_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("gender_identity", sa.String(50), nullable=True),
            sa.Column("ethnicity_race", sa.String(100), nullable=True),
            sa.Column("age_range", sa.String(30), nullable=True),
            sa.Column("veteran_status", sa.String(50), nullable=True),
            sa.Column("disability_status", sa.String(50), nullable=True),
            sa.Column("consent_given", sa.Boolean(), default=False, nullable=False),
            sa.Column("consent_date", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_demographic_audit_data_candidate_id", "demographic_audit_data", ["candidate_id"])

    # 2. fairness_policies
    if not _table_exists(bind, "fairness_policies"):
        op.create_table(
            "fairness_policies",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("organization_id", sa.String(36), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True),
            sa.Column("policy_name", sa.String(120), nullable=False, default="Standard Recruitment Fairness Policy"),
            sa.Column("demographic_parity_threshold", sa.Float(), nullable=False, default=0.10),
            sa.Column("disparate_impact_ratio_min", sa.Float(), nullable=False, default=0.80),
            sa.Column("disparate_impact_ratio_max", sa.Float(), nullable=False, default=1.25),
            sa.Column("equal_opportunity_threshold", sa.Float(), nullable=False, default=0.10),
            sa.Column("equalized_odds_threshold", sa.Float(), nullable=False, default=0.10),
            sa.Column("min_sample_size", sa.Integer(), nullable=False, default=30),
            sa.Column("min_group_size", sa.Integer(), nullable=False, default=5),
            sa.Column("significance_level", sa.Float(), nullable=False, default=0.05),
            sa.Column("is_active", sa.Boolean(), nullable=False, default=True),
        )
        op.create_index("ix_fairness_policies_organization_id", "fairness_policies", ["organization_id"])

    # 3. fairness_incidents
    if not _table_exists(bind, "fairness_incidents"):
        op.create_table(
            "fairness_incidents",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("incident_id", sa.String(50), nullable=False, unique=True),
            sa.Column("organization_id", sa.String(36), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True),
            sa.Column("stage", sa.String(50), nullable=False, default="resume_screening"),
            sa.Column("detection_source", sa.String(100), nullable=False, default="automated_monitoring"),
            sa.Column("metric_name", sa.String(100), nullable=False),
            sa.Column("trigger_metric_value", sa.Float(), nullable=False),
            sa.Column("threshold_value", sa.Float(), nullable=False),
            sa.Column("evidence_payload", sa.JSON(), nullable=True),
            sa.Column("risk_level", sa.String(20), nullable=False, default="medium"),
            sa.Column("status", sa.String(30), nullable=False, default="open"),
            sa.Column("assigned_to_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("resolution_notes", sa.Text(), nullable=True),
            sa.Column("corrective_action", sa.Text(), nullable=True),
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_fairness_incidents_incident_id", "fairness_incidents", ["incident_id"])
        op.create_index("ix_fairness_incidents_organization_id", "fairness_incidents", ["organization_id"])
        op.create_index("ix_fairness_incidents_job_id", "fairness_incidents", ["job_id"])

    # 4. fairness_investigations
    if not _table_exists(bind, "fairness_investigations"):
        op.create_table(
            "fairness_investigations",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("incident_id", sa.String(36), sa.ForeignKey("fairness_incidents.id", ondelete="CASCADE"), nullable=False),
            sa.Column("investigator_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("action_type", sa.String(50), nullable=False),
            sa.Column("notes", sa.Text(), nullable=False),
            sa.Column("evidence_attachments", sa.JSON(), nullable=True),
        )
        op.create_index("ix_fairness_investigations_incident_id", "fairness_investigations", ["incident_id"])
        op.create_index("ix_fairness_investigations_investigator_id", "fairness_investigations", ["investigator_id"])

    # 5. candidate_human_review_requests
    if not _table_exists(bind, "candidate_human_review_requests"):
        op.create_table(
            "candidate_human_review_requests",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("candidate_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("application_id", sa.String(36), sa.ForeignKey("job_applications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("request_type", sa.String(50), nullable=False, default="ai_recommendation_dispute"),
            sa.Column("candidate_explanation", sa.Text(), nullable=False),
            sa.Column("supporting_information", sa.JSON(), nullable=True),
            sa.Column("status", sa.String(50), nullable=False, default="submitted"),
            sa.Column("reviewer_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("reviewer_response", sa.Text(), nullable=True),
            sa.Column("recalculated_match_score", sa.Float(), nullable=True),
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_candidate_human_review_requests_candidate_id", "candidate_human_review_requests", ["candidate_id"])
        op.create_index("ix_candidate_human_review_requests_application_id", "candidate_human_review_requests", ["application_id"])
        op.create_index("ix_candidate_human_review_requests_job_id", "candidate_human_review_requests", ["job_id"])

    # 6. fairness_stage_evaluations
    if not _table_exists(bind, "fairness_stage_evaluations"):
        op.create_table(
            "fairness_stage_evaluations",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("organization_id", sa.String(36), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=True),
            sa.Column("department", sa.String(255), nullable=True),
            sa.Column("stage", sa.String(50), nullable=False),
            sa.Column("evaluation_period", sa.String(50), nullable=False, default="all_time"),
            sa.Column("metrics_summary", sa.JSON(), nullable=True),
            sa.Column("alerts", sa.JSON(), nullable=True),
            sa.Column("sample_size", sa.Integer(), nullable=False, default=0),
            sa.Column("data_sufficiency_status", sa.String(50), nullable=False, default="sufficient"),
        )
        op.create_index("ix_fairness_stage_evaluations_organization_id", "fairness_stage_evaluations", ["organization_id"])
        op.create_index("ix_fairness_stage_evaluations_stage", "fairness_stage_evaluations", ["stage"])

    # 7. counterfactual_experiments
    if not _table_exists(bind, "counterfactual_experiments"):
        op.create_table(
            "counterfactual_experiments",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=True),
            sa.Column("created_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("attribute_tested", sa.String(50), nullable=False),
            sa.Column("baseline_prediction", sa.Float(), nullable=False),
            sa.Column("counterfactual_prediction", sa.Float(), nullable=False),
            sa.Column("score_differential", sa.Float(), nullable=False),
            sa.Column("rank_differential", sa.Integer(), nullable=False, default=0),
            sa.Column("feature_contributions", sa.JSON(), nullable=True),
            sa.Column("is_synthetic", sa.Boolean(), nullable=False, default=True),
        )
        op.create_index("ix_counterfactual_experiments_job_id", "counterfactual_experiments", ["job_id"])

    # 8. model_drift_records
    if not _table_exists(bind, "model_drift_records"):
        op.create_table(
            "model_drift_records",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
            sa.Column("model_version", sa.String(100), nullable=False, default="MatchingEngine v2.4"),
            sa.Column("evaluation_date", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("selection_rate_drift", sa.Float(), nullable=False, default=0.0),
            sa.Column("demographic_parity_drift", sa.Float(), nullable=False, default=0.0),
            sa.Column("tpr_drift", sa.Float(), nullable=False, default=0.0),
            sa.Column("baseline_metrics", sa.JSON(), nullable=True),
            sa.Column("current_metrics", sa.JSON(), nullable=True),
            sa.Column("drift_detected", sa.Boolean(), nullable=False, default=False),
            sa.Column("alert_triggered", sa.Boolean(), nullable=False, default=False),
        )
        op.create_index("ix_model_drift_records_model_version", "model_drift_records", ["model_version"])


def downgrade() -> None:
    bind = op.get_bind()
    for tbl in [
        "model_drift_records",
        "counterfactual_experiments",
        "fairness_stage_evaluations",
        "candidate_human_review_requests",
        "fairness_investigations",
        "fairness_incidents",
        "fairness_policies",
        "demographic_audit_data",
    ]:
        if _table_exists(bind, tbl):
            op.drop_table(tbl)
