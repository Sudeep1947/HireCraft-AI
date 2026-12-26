import uuid
from datetime import datetime
from pydantic import BaseModel, Field


# ─── Common ──────────────────────────────────────────────────────────


class TimeRangeRequest(BaseModel):
    start_date: datetime | None = None
    end_date: datetime | None = None
    period: str = Field(default="30d", pattern="^(7d|30d|90d|1y|all)$")


class KPIMetric(BaseModel):
    label: str
    value: float
    unit: str = ""
    change_pct: float = 0.0
    trend: str = "stable"
    icon: str | None = None


class ChartDataPoint(BaseModel):
    label: str
    value: float
    secondary_value: float | None = None
    color: str | None = None


class ChartDataset(BaseModel):
    label: str
    data: list[float]
    color: str | None = None


class ChartData(BaseModel):
    labels: list[str]
    datasets: list[ChartDataset]


class DataDistribution(BaseModel):
    label: str
    count: int
    percentage: float


class StatusBreakdown(BaseModel):
    status: str
    count: int
    percentage: float


# ─── Candidate Analytics ─────────────────────────────────────────────


class CandidatePerformanceResponse(BaseModel):
    overall_score: float
    skill_match_pct: float
    interview_avg_score: float
    resume_score: float
    application_count: int
    interview_count: int
    strongest_skills: list[DataDistribution]
    score_trend: ChartData
    applications_by_status: list[StatusBreakdown]
    improvement_areas: list[str]
    rank_percentile: float
    # Enhanced real DB metrics
    applications_under_review: int = 0
    applications_shortlisted: int = 0
    interviews_completed: int = 0
    interviews_upcoming: int = 0
    assessments_completed: int = 0
    assessments_pending: int = 0
    offers_received: int = 0
    offers_accepted: int = 0
    assessment_avg_score: float = 0.0
    assessment_completion_rate: float = 0.0
    assessment_performance_chart: ChartData | None = None
    skill_readiness_chart: ChartData | None = None
    frequently_missing_skills: list[DataDistribution] = Field(default_factory=list)


class CandidateInsightsResponse(BaseModel):
    strongest_verified_skills: list[DataDistribution] = Field(default_factory=list)
    missing_skills: list[DataDistribution] = Field(default_factory=list)
    career_readiness_score: float = 0.0
    career_readiness_label: str = "Developing"
    recommended_skills_to_improve: list[str] = Field(default_factory=list)
    suitable_job_roles: list[dict] = Field(default_factory=list)
    interview_improvement_areas: list[str] = Field(default_factory=list)
    assessment_improvement_areas: list[str] = Field(default_factory=list)
    resume_improvement_recommendations: list[str] = Field(default_factory=list)
    career_goals_progress: list[dict] = Field(default_factory=list)


# ─── Recruiter Analytics ─────────────────────────────────────────────


class RecruiterAnalyticsResponse(BaseModel):
    total_jobs: int
    active_jobs: int
    total_applicants: int
    avg_time_to_fill: float
    avg_time_to_screen: float
    hire_rate: float
    jobs_by_status: list[StatusBreakdown]
    applicants_trend: ChartData
    top_jobs: list[ChartDataPoint]
    source_effectiveness: list[DataDistribution]
    pipeline_velocity: list[ChartDataPoint]
    # Enhanced real DB metrics
    candidates_screened: int = 0
    candidates_shortlisted: int = 0
    interviews_scheduled: int = 0
    interviews_completed: int = 0
    candidates_advanced_to_hr: int = 0
    offers_generated: int = 0
    offers_accepted: int = 0
    candidates_hired: int = 0
    candidates_rejected: int = 0
    hiring_conversion_rate: float = 0.0
    applications_by_job: list[ChartDataPoint] = Field(default_factory=list)
    hiring_funnel: list[StatusBreakdown] = Field(default_factory=list)
    interview_to_hire_trend: ChartData | None = None


class RecruiterInsightsResponse(BaseModel):
    jobs_attracting_most_qualified: list[dict] = Field(default_factory=list)
    jobs_with_low_applications: list[dict] = Field(default_factory=list)
    recruitment_bottlenecks: list[dict] = Field(default_factory=list)
    interview_conversion_trends: list[dict] = Field(default_factory=list)
    candidate_skill_availability: list[DataDistribution] = Field(default_factory=list)
    most_frequently_missing_skills: list[DataDistribution] = Field(default_factory=list)
    avg_time_spent_per_stage: list[ChartDataPoint] = Field(default_factory=list)
    recruitment_source_performance: list[dict] = Field(default_factory=list)
    strategic_recommendations: list[dict] = Field(default_factory=list)


# ─── HR Analytics ────────────────────────────────────────────────────


class HRAnalyticsResponse(BaseModel):
    total_headcount: int
    open_positions: int
    avg_time_to_hire: float
    acceptance_rate: float
    diversity_index: float
    turnover_rate: float
    headcount_trend: ChartData
    department_distribution: list[DataDistribution]
    gender_distribution: list[DataDistribution]
    hiring_funnel: list[StatusBreakdown]
    recruiter_performance: list[ChartDataPoint]
    # Enhanced real DB metrics
    candidates_awaiting_hr_interview: int = 0
    hr_interviews_scheduled: int = 0
    hr_interviews_completed: int = 0
    candidates_hired: int = 0
    candidates_rejected: int = 0
    offers_generated: int = 0
    offers_accepted: int = 0
    offers_pending: int = 0
    document_verification_progress: list[StatusBreakdown] = Field(default_factory=list)
    pending_mandatory_documents: int = 0
    employees_created: int = 0
    onboarding_completion_rate: float = 0.0
    avg_hr_turnaround_days: float = 0.0
    hr_interview_outcomes_chart: ChartData | None = None
    hiring_decision_distribution_chart: list[StatusBreakdown] = Field(default_factory=list)
    offer_acceptance_trends_chart: ChartData | None = None
    document_status_chart: list[DataDistribution] = Field(default_factory=list)
    onboarding_progress_chart: ChartData | None = None


class HRInsightsResponse(BaseModel):
    hr_interview_conversion_rate: float = 0.0
    reasons_for_hiring_delays: list[dict] = Field(default_factory=list)
    document_verification_bottlenecks: list[dict] = Field(default_factory=list)
    offer_acceptance_trends: list[dict] = Field(default_factory=list)
    onboarding_completion_gaps: list[dict] = Field(default_factory=list)
    avg_time_interview_to_decision_days: float = 0.0
    recruitment_to_hr_conversion_rate: float = 0.0
    suggested_actions: list[dict] = Field(default_factory=list)


# ─── Admin Analytics ─────────────────────────────────────────────────


class AdminAnalyticsResponse(BaseModel):
    total_users: int
    active_users: int
    total_jobs: int
    total_applications: int
    system_health_score: float
    storage_used_mb: float
    api_calls_today: int
    users_by_role: list[DataDistribution]
    users_trend: ChartData
    security_events: list[ChartDataPoint]
    system_load: list[ChartDataPoint]
    # Enhanced real DB metrics (organization-scoped)
    organization_id: str | None = None
    organization_name: str = "Organization"
    active_candidates: int = 0
    recruiters_count: int = 0
    hr_managers_count: int = 0
    active_job_postings: int = 0
    interviews_conducted: int = 0
    total_hires: int = 0
    pending_offers: int = 0
    employee_count: int = 0
    onboarding_progress_pct: float = 0.0
    organization_activity_trend: ChartData | None = None
    department_recruitment_chart: list[ChartDataPoint] = Field(default_factory=list)
    pipeline_summary_chart: list[StatusBreakdown] = Field(default_factory=list)
    employee_onboarding_chart: list[DataDistribution] = Field(default_factory=list)


class AdminInsightsResponse(BaseModel):
    organization_name: str = "Organization"
    recruitment_growth_trends: list[dict] = Field(default_factory=list)
    hiring_efficiency: dict = Field(default_factory=dict)
    department_performance: list[dict] = Field(default_factory=list)
    recruiter_workload_distribution: list[dict] = Field(default_factory=list)
    hr_workload_distribution: list[dict] = Field(default_factory=list)
    job_posting_effectiveness: list[dict] = Field(default_factory=list)
    pending_workflow_bottlenecks: list[dict] = Field(default_factory=list)
    organization_activity_summaries: list[dict] = Field(default_factory=list)
    operational_recommendations: list[dict] = Field(default_factory=list)


# ─── Executive KPIs ──────────────────────────────────────────────────


class ExecutiveKPIsResponse(BaseModel):
    revenue_per_hire: float
    cost_per_hire: float
    quality_of_hire: float
    time_to_productivity: float
    hiring_forecast: ChartData
    department_kpis: list[ChartDataPoint]
    quarterly_trends: ChartData
    risk_indicators: list[DataDistribution]


# ─── Predictive Analytics ────────────────────────────────────────────


class PredictiveAnalyticsResponse(BaseModel):
    demand_forecast: ChartData
    attrition_risk: list[ChartDataPoint]
    skill_gap_forecast: list[DataDistribution]
    hiring_timeline: ChartData
    budget_projection: ChartData
    confidence_score: float
    recommendations: list[str]


# ─── AI Insights ─────────────────────────────────────────────────────


class AIInsightItem(BaseModel):
    id: uuid.UUID
    insight_type: str
    title: str
    summary: str
    data_payload: dict | None = None
    priority: int
    created_at: datetime


class AIInsightsResponse(BaseModel):
    insights: list[AIInsightItem]
    total: int
    categories: list[DataDistribution]


# ─── Reports ─────────────────────────────────────────────────────────


class ReportCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    report_type: str = Field(..., pattern="^(candidate|recruiter|hr|admin|executive)$")
    config: dict | None = None
    is_scheduled: bool = False
    schedule_cron: str | None = None


class ReportResponse(BaseModel):
    id: uuid.UUID
    title: str
    report_type: str
    config: dict | None
    is_scheduled: bool
    schedule_cron: str | None
    last_generated_at: datetime | None
    created_at: datetime


class ReportListResponse(BaseModel):
    reports: list[ReportResponse]
    total: int


class ExportRequest(BaseModel):
    report_type: str = Field(..., pattern="^(candidate|recruiter|hr|admin|executive)$")
    format: str = Field(default="pdf", pattern="^(pdf|excel|csv)$")
    filters: dict | None = None


class ExportResponse(BaseModel):
    download_url: str
    format: str
    generated_at: datetime


# ─── Alert Rules ─────────────────────────────────────────────────────


class AlertRuleCreateRequest(BaseModel):
    alert_type: str = Field(..., pattern="^(hiring_delay|low_volume|bias_warning|security_event|system_health|schedule_conflict|job_expiring)$")
    title: str = Field(..., min_length=1, max_length=255)
    condition_config: dict
    threshold: int | None = None


class AlertRuleResponse(BaseModel):
    id: uuid.UUID
    alert_type: str
    title: str
    condition_config: dict
    is_active: bool
    threshold: int | None
    last_triggered_at: datetime | None
    created_at: datetime


# ─── Dashboard Layout ────────────────────────────────────────────────


class DashboardLayoutRequest(BaseModel):
    dashboard_key: str = Field(..., min_length=1, max_length=100)
    layout_config: dict


class DashboardLayoutResponse(BaseModel):
    id: uuid.UUID
    dashboard_key: str
    layout_config: dict
    created_at: datetime
