export interface KPIMetric {
  label: string;
  value: number;
  unit: string;
  change_pct: number;
  trend: string;
  icon: string | null;
}

export interface ChartDataset {
  label: string;
  data: number[];
  color: string | null;
}

export interface ChartData {
  labels: string[];
  datasets: ChartDataset[];
}

export interface DataDistribution {
  label: string;
  count: number;
  percentage: number;
}

export interface StatusBreakdown {
  status: string;
  count: number;
  percentage: number;
}

export interface ChartDataPoint {
  label: string;
  value: number;
  secondary_value: number | null;
  color: string | null;
}

// ── Candidate Analytics ─────────────────────────────────────────────

export interface CandidatePerformance {
  overall_score: number;
  skill_match_pct: number;
  interview_avg_score: number;
  resume_score: number;
  application_count: number;
  interview_count: number;
  strongest_skills: DataDistribution[];
  score_trend: ChartData;
  applications_by_status: StatusBreakdown[];
  improvement_areas: string[];
  rank_percentile: number;
  // Enhanced real DB metrics
  applications_under_review?: number;
  applications_shortlisted?: number;
  interviews_completed?: number;
  interviews_upcoming?: number;
  assessments_completed?: number;
  assessments_pending?: number;
  offers_received?: number;
  offers_accepted?: number;
  assessment_avg_score?: number;
  assessment_completion_rate?: number;
  assessment_performance_chart?: ChartData | null;
  skill_readiness_chart?: ChartData | null;
  frequently_missing_skills?: DataDistribution[];
}

export interface CandidateInsightsResponse {
  strongest_verified_skills: DataDistribution[];
  missing_skills: DataDistribution[];
  career_readiness_score: number;
  career_readiness_label: string;
  recommended_skills_to_improve: string[];
  suitable_job_roles: Array<{
    id: string;
    title: string;
    company: string;
    location: string;
    match_score: number;
  }>;
  interview_improvement_areas: string[];
  assessment_improvement_areas: string[];
  resume_improvement_recommendations: string[];
  career_goals_progress: Array<{
    goal: string;
    current: number;
    target: number;
    progress_pct: number;
  }>;
}

// ── Recruiter Analytics ─────────────────────────────────────────────

export interface RecruiterAnalytics {
  total_jobs: number;
  active_jobs: number;
  total_applicants: number;
  avg_time_to_fill: number;
  avg_time_to_screen: number;
  hire_rate: number;
  jobs_by_status: StatusBreakdown[];
  applicants_trend: ChartData;
  top_jobs: ChartDataPoint[];
  source_effectiveness: DataDistribution[];
  pipeline_velocity: ChartDataPoint[];
  // Enhanced real DB metrics
  candidates_screened?: number;
  candidates_shortlisted?: number;
  interviews_scheduled?: number;
  interviews_completed?: number;
  candidates_advanced_to_hr?: number;
  offers_generated?: number;
  offers_accepted?: number;
  candidates_hired?: number;
  candidates_rejected?: number;
  hiring_conversion_rate?: number;
  applications_by_job?: ChartDataPoint[];
  hiring_funnel?: StatusBreakdown[];
  interview_to_hire_trend?: ChartData | null;
}

export interface RecruiterInsightsResponse {
  jobs_attracting_most_qualified: Array<{
    job_title: string;
    applicant_count: number;
    avg_match_score: number;
  }>;
  jobs_with_low_applications: Array<{
    job_title: string;
    applicant_count: number;
    status: string;
  }>;
  recruitment_bottlenecks: Array<{
    stage: string;
    avg_days: number;
    stalled_count: number;
    severity: string;
  }>;
  interview_conversion_trends: Array<{
    metric: string;
    rate: number;
  }>;
  candidate_skill_availability: DataDistribution[];
  most_frequently_missing_skills: DataDistribution[];
  avg_time_spent_per_stage: ChartDataPoint[];
  recruitment_source_performance: Array<{
    source: string;
    hire_conversion: number;
    volume: number;
  }>;
  strategic_recommendations: Array<{
    type: string;
    title: string;
    description: string;
    action: string;
  }>;
}

// ── HR Analytics ────────────────────────────────────────────────────

export interface HRAnalytics {
  total_headcount: number;
  open_positions: number;
  avg_time_to_hire: number;
  acceptance_rate: number;
  diversity_index: number;
  turnover_rate: number;
  headcount_trend: ChartData;
  department_distribution: DataDistribution[];
  gender_distribution: DataDistribution[];
  hiring_funnel: StatusBreakdown[];
  recruiter_performance: ChartDataPoint[];
  // Enhanced real DB metrics
  candidates_awaiting_hr_interview?: number;
  hr_interviews_scheduled?: number;
  hr_interviews_completed?: number;
  candidates_hired?: number;
  candidates_rejected?: number;
  offers_generated?: number;
  offers_accepted?: number;
  offers_pending?: number;
  document_verification_progress?: StatusBreakdown[];
  pending_mandatory_documents?: number;
  employees_created?: number;
  onboarding_completion_rate?: number;
  avg_hr_turnaround_days?: number;
  hr_interview_outcomes_chart?: ChartData | null;
  hiring_decision_distribution_chart?: StatusBreakdown[];
  offer_acceptance_trends_chart?: ChartData | null;
  document_status_chart?: DataDistribution[];
  onboarding_progress_chart?: ChartData | null;
}

export interface HRInsightsResponse {
  hr_interview_conversion_rate: number;
  reasons_for_hiring_delays: Array<{
    area: string;
    impact: string;
    status: string;
  }>;
  document_verification_bottlenecks: Array<{
    document_type: string;
    status: string;
    count: number;
  }>;
  offer_acceptance_trends: Array<{
    metric: string;
    count?: number;
    rate: number;
  }>;
  onboarding_completion_gaps: Array<{
    department: string;
    completion_rate: number;
    pending_count: number;
  }>;
  avg_time_interview_to_decision_days: number;
  recruitment_to_hr_conversion_rate: number;
  suggested_actions: Array<{
    title: string;
    description: string;
    priority: string;
    action: string;
  }>;
}

// ── Admin Analytics ─────────────────────────────────────────────────

export interface AdminAnalytics {
  total_users: number;
  active_users: number;
  total_jobs: number;
  total_applications: number;
  system_health_score: number;
  storage_used_mb: number;
  api_calls_today: number;
  users_by_role: DataDistribution[];
  users_trend: ChartData;
  security_events: ChartDataPoint[];
  system_load: ChartDataPoint[];
  // Enhanced real DB metrics
  organization_id?: string | null;
  organization_name?: string;
  active_candidates?: number;
  recruiters_count?: number;
  hr_managers_count?: number;
  active_job_postings?: number;
  interviews_conducted?: number;
  total_hires?: number;
  pending_offers?: number;
  employee_count?: number;
  onboarding_progress_pct?: number;
  organization_activity_trend?: ChartData | null;
  department_recruitment_chart?: ChartDataPoint[];
  pipeline_summary_chart?: StatusBreakdown[];
  employee_onboarding_chart?: DataDistribution[];
}

export interface AdminInsightsResponse {
  organization_name: string;
  recruitment_growth_trends: Array<{
    period: string;
    jobs_added: number;
    applications_received: number;
  }>;
  hiring_efficiency: {
    avg_time_to_fill_days?: number;
    overall_conversion_rate?: number;
    offer_acceptance_rate?: number;
  };
  department_performance: Array<{
    department: string;
    open_jobs: number;
    applicants: number;
  }>;
  recruiter_workload_distribution: Array<{
    recruiter_name: string;
    jobs_managed: number;
    applications_handled: number;
  }>;
  hr_workload_distribution: Array<{
    role: string;
    active_employees: number;
    pending_offers: number;
  }>;
  job_posting_effectiveness: Array<{
    metric: string;
    value: number;
  }>;
  pending_workflow_bottlenecks: Array<{
    area: string;
    status: string;
    throughput: string;
  }>;
  organization_activity_summaries: Array<{
    metric: string;
    value: number;
  }>;
  operational_recommendations: Array<{
    category: string;
    title: string;
    summary: string;
  }>;
}

// ── Executive KPIs ──────────────────────────────────────────────────

export interface ExecutiveKPIs {
  revenue_per_hire: number;
  cost_per_hire: number;
  quality_of_hire: number;
  time_to_productivity: number;
  hiring_forecast: ChartData;
  department_kpis: ChartDataPoint[];
  quarterly_trends: ChartData;
  risk_indicators: DataDistribution[];
}

// ── Predictive Analytics ────────────────────────────────────────────

export interface PredictiveAnalytics {
  demand_forecast: ChartData;
  attrition_risk: ChartDataPoint[];
  skill_gap_forecast: DataDistribution[];
  hiring_timeline: ChartData;
  budget_projection: ChartData;
  confidence_score: number;
  recommendations: string[];
}

// ── AI Insights ─────────────────────────────────────────────────────

export interface AIInsightItem {
  id: string;
  insight_type: string;
  title: string;
  summary: string;
  data_payload: Record<string, unknown> | null;
  priority: number;
  created_at: string;
}

export interface AIInsightsResponse {
  insights: AIInsightItem[];
  total: number;
  categories: DataDistribution[];
}

// ── Reports ─────────────────────────────────────────────────────────

export interface Report {
  id: string;
  title: string;
  report_type: string;
  config: Record<string, unknown> | null;
  is_scheduled: boolean;
  schedule_cron: string | null;
  last_generated_at: string | null;
  created_at: string;
}

export interface ReportListResponse {
  reports: Report[];
  total: number;
}

export interface ReportCreateRequest {
  title: string;
  report_type: string;
  config?: Record<string, unknown>;
  is_scheduled?: boolean;
  schedule_cron?: string;
}

export interface ExportResponse {
  download_url: string;
  format: string;
  generated_at: string;
}

// ── Alert Rules ─────────────────────────────────────────────────────

export interface AlertRule {
  id: string;
  alert_type: string;
  title: string;
  condition_config: Record<string, unknown>;
  is_active: boolean;
  threshold: number | null;
  last_triggered_at: string | null;
  created_at: string;
}

export interface AlertRuleCreateRequest {
  alert_type: string;
  title: string;
  condition_config: Record<string, unknown>;
  threshold?: number;
}

// ── Dashboard Layout ────────────────────────────────────────────────

export interface DashboardLayout {
  id: string;
  dashboard_key: string;
  layout_config: Record<string, unknown>;
  created_at: string;
}

export interface DashboardLayoutRequest {
  dashboard_key: string;
  layout_config: Record<string, unknown>;
}
