"""Schemas for the Advanced AI Bias Detection & Fairness Governance System.

Supports all 5 roles: Candidate, Recruiter, HR Manager, Org Admin, Platform Admin.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# 1. Metric Details & Pipeline Stage Schemas
# ---------------------------------------------------------------------------

class ConfidenceInterval(BaseModel):
    lower: float
    upper: float
    confidence_level: float = 0.95


class FairnessMetricDetail(BaseModel):
    metric_name: str
    definition: str
    calculated_value: float | None = None
    reference_group: str
    comparison_group: str
    sample_size: int
    evaluation_period: str = "all_time"
    threshold: str | float
    interpretation: str
    risk_level: Literal["low", "medium", "high", "critical"] = "low"
    data_sufficiency_status: Literal["sufficient", "insufficient", "missing_demographic_data"] = "sufficient"
    confidence_interval: ConfidenceInterval | None = None
    p_value: float | None = None
    statistically_significant: bool | None = None


class GroupMetrics(BaseModel):
    group_name: str
    sample_size: int
    selection_rate: float
    true_positive_rate: float | None = None
    false_positive_rate: float | None = None
    false_negative_rate: float | None = None
    calibration_score: float | None = None


class StageFairnessAnalysis(BaseModel):
    stage: str  # resume_screening, ai_candidate_ranking, shortlisting, assessment_selection, recruiter_interview_advancement, hr_interview_advancement, final_hiring, offer_acceptance
    stage_display_name: str
    sample_size: int
    group_metrics: dict[str, GroupMetrics]
    demographic_parity_difference: float | None = None
    disparate_impact_ratio: float | None = None
    equal_opportunity_difference: float | None = None
    equalized_odds_difference: float | None = None
    metrics: list[FairnessMetricDetail] = Field(default_factory=list)
    alerts: list[dict[str, Any]] = Field(default_factory=list)
    data_sufficiency_status: Literal["sufficient", "insufficient", "missing_demographic_data"] = "sufficient"
    warnings: list[str] = Field(default_factory=list)


class FairnessIndicatorDetail(BaseModel):
    name: str
    status: str
    value: float | None = None
    label: str
    tooltip: dict[str, str] = Field(default_factory=dict)


class ConversationalDisparity(BaseModel):
    comparison_text: str
    practical_meaning: str
    sample_size_adequate: bool = True
    sample_size_explanation: str
    investigation_guidance: str


class ActionableRecommendation(BaseModel):
    id: str
    concern: str
    supporting_evidence: str
    explanation: str
    suggested_action: str
    priority: Literal["high", "medium", "low"] = "medium"
    assigned_role: str = "HR Manager"
    status: Literal["pending", "in_progress", "implemented", "resolved"] = "pending"
    resolution_notes: str | None = None


class ComprehensiveFairnessOverview(BaseModel):
    overall_fairness_score: float | None = None
    overall_status: str
    total_candidates_analyzed: int
    total_screenings_analyzed: int
    demographic_coverage_pct: float
    evaluation_period: str = "all_time"
    metrics_summary: list[FairnessMetricDetail] = Field(default_factory=list)
    stages: dict[str, StageFairnessAnalysis] = Field(default_factory=dict)
    active_incidents_count: int = 0
    resolved_incidents_count: int = 0
    open_investigations_count: int = 0
    human_reviews_pending_count: int = 0
    recently_completed_reviews_count: int = 0
    recent_alerts: list[dict[str, Any]] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    actionable_recommendations: list[ActionableRecommendation] = Field(default_factory=list)
    indicators: dict[str, FairnessIndicatorDetail] = Field(default_factory=dict)
    conversational_insights: list[ConversationalDisparity] = Field(default_factory=list)
    stages_requiring_attention: list[str] = Field(default_factory=list)
    trends: dict[str, list[dict[str, Any]]] = Field(default_factory=dict)
    drift_status: dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# 2. Demographic Audit Input Schema
# ---------------------------------------------------------------------------

class DemographicAuditDataInput(BaseModel):
    gender_identity: str | None = None  # female, male, non_binary, prefer_not_to_say
    ethnicity_race: str | None = None
    age_range: str | None = None  # 18-29, 30-44, 45-59, 60+
    veteran_status: str | None = None
    disability_status: str | None = None
    consent_given: bool = True


class DemographicAuditDataResponse(BaseModel):
    id: uuid.UUID
    candidate_id: uuid.UUID
    gender_identity: str | None
    ethnicity_race: str | None
    age_range: str | None
    veteran_status: str | None
    disability_status: str | None
    consent_given: bool
    created_at: datetime


# ---------------------------------------------------------------------------
# 3. Fairness Incident & Investigation Schemas
# ---------------------------------------------------------------------------

class FairnessIncidentResponse(BaseModel):
    id: uuid.UUID
    incident_id: str
    organization_id: uuid.UUID
    job_id: uuid.UUID | None
    job_title: str | None = None
    stage: str
    detection_source: str
    metric_name: str
    trigger_metric_value: float
    threshold_value: float
    evidence_payload: dict[str, Any] | None = None
    risk_level: Literal["low", "medium", "high", "critical"]
    status: Literal["open", "under_investigation", "action_required", "resolved", "closed"]
    assigned_to_id: uuid.UUID | None = None
    assigned_to_name: str | None = None
    resolution_notes: str | None = None
    corrective_action: str | None = None
    resolved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class FairnessInvestigationCreate(BaseModel):
    action_type: Literal[
        "note_added",
        "hr_review_requested",
        "corrective_action_recorded",
        "escalated_to_admin",
        "resolved_with_evidence",
    ]
    notes: str
    evidence_attachments: dict[str, Any] | None = None


class FairnessInvestigationResponse(BaseModel):
    id: uuid.UUID
    incident_id: uuid.UUID
    investigator_id: uuid.UUID
    investigator_name: str | None = None
    action_type: str
    notes: str
    evidence_attachments: dict[str, Any] | None = None
    created_at: datetime


class IncidentStatusUpdate(BaseModel):
    status: Literal["open", "under_investigation", "action_required", "resolved", "closed"]
    assigned_to_id: uuid.UUID | None = None
    resolution_notes: str | None = None
    corrective_action: str | None = None


# ---------------------------------------------------------------------------
# 4. Candidate Transparency & Human Review Requests
# ---------------------------------------------------------------------------

class CandidateAITransparencyDetail(BaseModel):
    application_id: uuid.UUID
    job_id: uuid.UUID
    job_title: str
    company_name: str
    ai_screening_used: bool
    ai_recommendation: str | None = None
    match_score: float | None = None
    influencing_criteria: list[dict[str, Any]] = Field(default_factory=list)
    top_contributing_skills: list[str] = Field(default_factory=list)
    missing_or_unparsed_qualifications: list[str] = Field(default_factory=list)
    explanation: str
    human_review_status: str | None = None
    human_decision_recorded: bool = False
    final_human_status: str | None = None
    protected_attributes_excluded: bool = True


class HumanReviewRequestCreate(BaseModel):
    application_id: uuid.UUID
    request_type: Literal[
        "ai_recommendation_dispute",
        "resume_parsing_error",
        "skill_extraction_challenge",
        "general_human_review",
    ] = "ai_recommendation_dispute"
    candidate_explanation: str = Field(min_length=10, max_length=2000)
    supporting_information: dict[str, Any] | None = None


class HumanReviewRequestResponse(BaseModel):
    id: uuid.UUID
    candidate_id: uuid.UUID
    application_id: uuid.UUID
    job_id: uuid.UUID
    job_title: str | None = None
    request_type: str
    candidate_explanation: str
    supporting_information: dict[str, Any] | None = None
    status: Literal[
        "submitted",
        "under_review",
        "additional_info_required",
        "resolved",
        "rejected_with_explanation",
    ]
    reviewer_id: uuid.UUID | None = None
    reviewer_name: str | None = None
    reviewer_response: str | None = None
    recalculated_match_score: float | None = None
    resolved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class HumanReviewStatusUpdate(BaseModel):
    status: Literal[
        "under_review",
        "additional_info_required",
        "resolved",
        "rejected_with_explanation",
    ]
    reviewer_response: str
    recalculated_match_score: float | None = None


# ---------------------------------------------------------------------------
# 5. Advanced Simulation & Consistency Schemas
# ---------------------------------------------------------------------------

class CounterfactualSimulationRequest(BaseModel):
    job_id: uuid.UUID
    candidate_id: uuid.UUID
    attribute_to_perturb: Literal[
        "gender_proxy",
        "age_proxy",
        "location_proxy",
        "institution_prestige_proxy",
    ] = "gender_proxy"


class CounterfactualSimulationResponse(BaseModel):
    job_id: uuid.UUID
    candidate_id: uuid.UUID
    attribute_tested: str
    baseline_match_score: float
    counterfactual_match_score: float
    score_differential: float
    rank_differential: int
    contributing_feature_inputs: list[dict[str, Any]]
    explanation: str
    is_synthetic: bool = True
    notice: str = "This simulation strictly uses synthetic perturbations in controlled test data. Real candidate records were not altered."


class WhatIfSimulationRequest(BaseModel):
    job_id: uuid.UUID
    simulated_threshold: float = Field(ge=0.0, le=100.0)
    simulated_weights: dict[str, float] | None = None  # e.g., {"skills": 0.5, "experience": 0.3, "education": 0.2}


class WhatIfSimulationResponse(BaseModel):
    job_id: uuid.UUID
    baseline_threshold: float
    simulated_threshold: float
    baseline_pass_count: int
    simulated_pass_count: int
    baseline_selection_rates: dict[str, float]
    simulated_selection_rates: dict[str, float]
    baseline_disparate_impact: float | None
    simulated_disparate_impact: float | None
    projected_parity_improvement: float
    trade_off_analysis: str


class InterviewerConsistencyMetric(BaseModel):
    interviewer_id: uuid.UUID
    interviewer_name: str
    evaluations_count: int
    mean_score: float
    std_dev: float
    min_score: int
    max_score: int
    is_outlier: bool
    outlier_direction: str | None = None  # "harsh" or "lenient"


class RecruiterVsHRComparison(BaseModel):
    application_id: uuid.UUID
    candidate_id: uuid.UUID
    candidate_name: str
    job_id: uuid.UUID
    recruiter_recommendation: str | None
    hr_recommendation: str | None
    recruiter_score: float | None
    hr_score: float | None
    score_divergence: float | None
    decision_justification: str | None


class InterviewerConsistencyResponse(BaseModel):
    total_evaluations: int
    interviewers: list[InterviewerConsistencyMetric]
    recruiter_vs_hr_comparisons: list[RecruiterVsHRComparison]
    systemic_patterns: list[str]
    scoring_distribution: dict[str, int]


class ModelDriftResponse(BaseModel):
    model_config = {"protected_namespaces": ()}
    model_version: str
    evaluation_date: datetime
    selection_rate_drift: float
    demographic_parity_drift: float
    tpr_drift: float
    drift_detected: bool
    alert_triggered: bool
    baseline_metrics: dict[str, Any] | None
    current_metrics: dict[str, Any] | None
    drift_details: list[str]
