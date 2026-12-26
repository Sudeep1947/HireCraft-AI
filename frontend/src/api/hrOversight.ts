import apiClient from "./client";

/**
 * Revised Phase 14 -- HR organization-level oversight.
 *
 * These types mirror the backend contracts in
 * ``app/domain/hr_oversight_schemas.py``. The HR surface is read-only and
 * organization-scoped: there are no POST/PATCH/DELETE helpers here by design,
 * because hiring-state writes belong to the recruiter.
 *
 * `is_platform_scope` matters: when it is true the numbers cover every
 * organization (platform admin only), and the UI labels them as such instead of
 * presenting them as the viewer's own org.
 */

export interface HROverviewCounts {
  open_positions: number;
  total_applications: number;
  distinct_candidates: number;
  distinct_recruiters: number;
  shortlisted: number;
  interview_scheduled: number;
  interview_scheduled_total: number;
  /** Attempts still in `assigned` state only -- not an all-status total. */
  assessments_assigned: number;
  /** Every assessment attempt in scope, whatever its status. */
  assessment_attempts: number;
  selected: number;
  offered: number;
  rejected: number;
  hired: number;
  withdrawn: number;
}

export interface HROverview {
  organization_ids: string[];
  is_platform_scope: boolean;
  counts: HROverviewCounts;
  applications_by_status: Record<string, number>;
  interviews_by_status: Record<string, number>;
  assessments_by_status: Record<string, number>;
}

export interface HRJobSummary {
  id: string;
  title: string;
  company: string;
  description?: string | null;
  department: string | null;
  location: string | null;
  status: string;
  organization_id: string | null;
  recruiter_id: string;
  recruiter_name: string | null;
  created_at: string | null;
  application_count: number;
  applications_by_status: Record<string, number>;
  hired_count: number;
  open_application_count: number;
}

export interface HRJobList {
  is_platform_scope: boolean;
  total: number;
  jobs: HRJobSummary[];
}

export interface HRApplicationSummary {
  id: string;
  job_id: string;
  job_title: string | null;
  candidate_id: string;
  candidate_name: string;
  status: string;
  is_terminal: boolean;
  screening_status: string | null;
  applied_at: string | null;
  decided_at: string | null;
  decided_by: string | null;
  recruiter_id: string;
  recruiter_name: string | null;
  has_interview: boolean;
  has_assessment: boolean;
}

export interface HRApplicationList {
  job_id: string;
  /** The funnel stage that was applied, or null when unfiltered. */
  status_filter: string | null;
  total: number;
  applications: HRApplicationSummary[];
}

export interface HRRecruiterSummary {
  id: string;
  full_name: string;
  email: string | null;
  is_active: boolean;
  open_job_count: number;
  total_job_count: number;
  application_count: number;
  open_application_count: number;
  applications_by_status: Record<string, number>;
  hired_count: number;
  /**
   * Share of applications the recruiter actually acted on. `null` means there
   * were no applications at all, which is not the same as a 0% rate -- the UI
   * must say "no applications" rather than print a number.
   */
  advancement_rate: number | null;
  job_ids: string[];
}

export interface HRRecruiterList {
  is_platform_scope: boolean;
  total: number;
  recruiters: HRRecruiterSummary[];
}

export interface HRRecruiterDetail {
  recruiter: HRRecruiterSummary;
  jobs: HRJobSummary[];
}

/**
 * One deterministic "needs a human look" item.
 *
 * `rule` and `reason` say which condition fired and what was measured, so the
 * screen can explain itself. `measured_value` / `threshold_value` are present
 * for the numeric rules and null for the rest. Nothing here decides anything:
 * a flagged row is a review trigger, and the recruiter write surface is the
 * only thing that can change an application.
 */
export interface HRAttentionItem {
  rule: string;
  severity: string;
  reason: string;
  subject_type: string;
  subject_id: string | null;
  job_id: string | null;
  application_id: string | null;
  recruiter_id: string | null;
  job_title: string | null;
  recruiter_name: string | null;
  status: string | null;
  measured_value: number | null;
  threshold_value: number | null;
}

export interface HRAttention {
  is_platform_scope: boolean;
  /** The thresholds the backend actually applied, echoed for transparency. */
  thresholds: Record<string, number>;
  /** How many items qualified, before the cap. */
  total_flagged: number;
  items: HRAttentionItem[];
  /** True when the cap dropped qualifying items. */
  truncated: boolean;
}

export interface HRQualityCoverage {
  total_applications: number;
  screening_by_status: Record<string, number>;
  screening_rate: number | null;
  interview_rate: number | null;
  decision_rate: number | null;
  hire_rate: number | null;
  screened_count?: number;
  interview_count?: number;
  decision_count?: number;
  hired_count?: number;
  unique_candidates_count?: number;
}

export interface HRQualityCounts {
  total_applications: number;
  unique_candidates: number;
  screened_count: number;
  interview_count: number;
  decision_count: number;
  hired_count: number;
}

export interface HRQualityStageConversion {
  applied_to_screened_pct: number | null;
  screened_to_interview_pct: number | null;
  interview_to_decision_pct: number | null;
  decision_to_hired_pct: number | null;
  overall_conversion_pct: number | null;
}

export interface HRQualityTrendPoint {
  date: string;
  total_applications: number;
  screened: number;
  interviewed: number;
  decided: number;
  hired: number;
}

export interface HRQualityPreviousPeriod {
  has_data: boolean;
  total_applications: number;
  screening_rate: number | null;
  interview_rate: number | null;
  decision_rate: number | null;
  hire_rate: number | null;
  screening_delta: number | null;
  interview_delta: number | null;
  decision_delta: number | null;
  hire_delta: number | null;
}

export interface HRQualityFairnessSummary {
  disparate_impact_ratio: number | null;
  threshold_value: number;
  status: "verified" | "alert" | "insufficient_data";
  has_sufficient_demographics: boolean;
  data_points: number;
  detail: string | null;
}

export interface HRQualityApplicationRecord {
  id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string | null;
  candidate_avatar_url: string | null;
  job_id: string;
  job_title: string;
  company: string | null;
  applied_at: string | null;
  status: string;
  screening_status: string;
  screening_score: number | null;
  interview_status: string;
  decision_status: string;
  hiring_status: string;
  current_stage: string;
}

export interface HRFairnessAlert {
  job_id: string | null;
  job_title: string | null;
  metric: string;
  observed_value: number;
  threshold_value: number;
  detail: string | null;
}

export interface HRHiringQuality {
  is_platform_scope: boolean;
  organization_ids: string[];
  coverage: HRQualityCoverage;
  counts?: HRQualityCounts;
  conversions?: HRQualityStageConversion;
  trends?: HRQualityTrendPoint[];
  has_sufficient_trend_data?: boolean;
  previous_period?: HRQualityPreviousPeriod;
  fairness_summary?: HRQualityFairnessSummary;
  fairness_alerts: HRFairnessAlert[];
  fairness_gap_threshold: number;
  applications?: HRQualityApplicationRecord[];
  days_filter?: number | null;
}

export interface HRStageJobCount {
  job_id: string;
  job_title: string;
  recruiter_id: string;
  recruiter_name: string | null;
  count: number;
}

/**
 * The records behind one overview funnel bar, grouped by job.
 *
 * The overview funnel is organization-wide, so a single stage can stand for
 * thousands of applications across many jobs. The backend groups them instead
 * of flattening them, and each `HRStageJobCount` links to that job's
 * stage-filtered application list.
 */
export interface HRStageDrilldown {
  status: string;
  total: number;
  jobs: HRStageJobCount[];
}

/**
 * The candidate projection is intentionally narrow. The backend sends only
 * these six fields, and the UI must not expect roles, memberships, a resume
 * body or the cover-letter text.
 */
export interface HRCandidateView {
  id: string;
  full_name: string;
  email: string | null;
  is_active: boolean;
  account_status: string | null;
  has_resume: boolean;
  avatar_url?: string | null;
  phone?: string | null;
  location?: string | null;
  resume_url?: string | null;
  resume_filename?: string | null;
  skills?: string[];
  experience_years?: number | null;
  bio?: string | null;
  current_role?: string | null;
}

export interface HRDecisionView {
  status: string;
  is_terminal: boolean;
  decision_reason: string | null;
  decision_reason_code: string | null;
  decision_comment: string | null;
  decided_at: string | null;
  decided_by: string | null;
  decided_by_name: string | null;
}

export interface HRScreeningSummary {
  status: string;
  attempts: number;
  started_at: string | null;
  completed_at: string | null;
  error: string | null;
  score?: number | null;
  recommendation?: string | null;
}

export interface HRTimelineEvent {
  id: string;
  /** "status_history" | "interview" | "assessment" -- never synthesized. */
  source: string;
  event: string;
  at: string | null;
  from_status: string | null;
  to_status: string | null;
  actor_id: string | null;
  actor_name: string | null;
  detail: string | null;
}

export interface HRApplicationDetail {
  id: string;
  status: string;
  is_terminal: boolean;
  job: HRJobSummary;
  candidate: HRCandidateView;
  decision: HRDecisionView;
  screening: HRScreeningSummary;
  applied_at: string | null;
  cover_letter_available: boolean;
  /** Reused recruiter explainability projection, or null when unavailable. */
  explainability: Record<string, unknown> | null;
  /** Reused fairness context, or null when the cohort is too small. */
  fairness: Record<string, unknown> | null;
  /** Reused Phase 11 interview evidence, or null when unscheduled. */
  interview: Record<string, unknown> | null;
  /** Reused Phase 12 assessment evidence, or null when unavailable. */
  assessment: Record<string, unknown> | null;
  timeline: HRTimelineEvent[];
}


export interface HRInterviewItem {
  id: string | null;
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string | null;
  job_id: string;
  job_title: string;
  organization_id: string | null;
  organization_name: string | null;
  stage: string;
  status: string;
  scheduled_at: string | null;
  completion_deadline?: string | null;
  deadline_status?: string | null;
  duration_minutes: number | null;
  room_id: string | null;
  interviewer_id: string | null;
  interviewer_name: string | null;
  recruiter_name?: string | null;
  recruiter_score: number | null;
  recruiter_recommendation: string | null;
  recruiter_notes: string | null;
  hr_score: number | null;
  hr_recommendation: string | null;
  hr_notes: string | null;
  application_status: string;
  advanced_to_hr_at: string | null;
  candidate_avatar_url?: string | null;
  is_terminal: boolean;
}

export interface HRInterviewSummary {
  total: number;
  upcoming: number;
  scheduled: number;
  completed: number;
  overdue?: number;
  cancelled: number;
  pending_schedule: number;
}

export interface HRInterviewList {
  items: HRInterviewItem[];
  total: number;
  summary?: HRInterviewSummary;
}

export interface HRPipelineItem {
  id: string;
  job_id: string;
  job_title: string;
  company?: string | null;
  candidate_id: string;
  candidate_name: string;
  candidate_email?: string | null;
  candidate_avatar_url?: string | null;
  candidate_phone?: string | null;
  candidate_location?: string | null;
  candidate_skills: string[];
  status: string;
  stage_label: string;
  current_stage_index: number;
  applied_at?: string | null;
  recruiter_id?: string | null;
  recruiter_name?: string | null;
  has_resume: boolean;
  resume_id?: string | null;
  screening_score?: number | null;
  screening_recommendation?: string | null;
  has_recruiter_interview: boolean;
  recruiter_interview_status?: string | null;
  recruiter_interview_score?: number | null;
  recruiter_interview_recommendation?: string | null;
  has_hr_interview: boolean;
  hr_interview_id?: string | null;
  hr_interview_status?: string | null;
  hr_interview_score?: number | null;
  hr_interview_recommendation?: string | null;
  hr_interview_scheduled_at?: string | null;
  hr_room_id?: string | null;
  advanced_to_hr_at?: string | null;
  is_terminal: boolean;
  time_to_hire_days?: number | null;
}

export interface HRPipelineStageCount {
  stage: string;
  label: string;
  count: number;
  percentage: number;
}

export interface HRPipelineAnalytics {
  total_candidates: number;
  applied_count: number;
  screened_count: number;
  interviewed_count: number;
  shortlisted_count: number;
  advanced_to_hr_count: number;
  hired_count: number;
  rejected_count: number;
  screening_pass_rate: number;
  interview_to_offer_rate: number;
  overall_conversion_rate: number;
  avg_time_to_hire_days?: number | null;
  stage_distribution: HRPipelineStageCount[];
}

export interface HRPipelineResponse {
  is_platform_scope: boolean;
  organization_ids: string[];
  items: HRPipelineItem[];
  total: number;
  analytics: HRPipelineAnalytics;
  jobs_filter_options: Array<{
    id: string;
    title: string;
    company: string;
    count: number;
  }>;
}

export const hrApi = {
  /** One request for the whole overview -- no per-card waterfall. */
  getOverview: () =>
    apiClient.get<HROverview>("/hr/overview").then((r) => r.data),

  /** Jobs with their real application funnel already attached. */
  getJobs: () => apiClient.get<HRJobList>("/hr/jobs").then((r) => r.data),

  /**
   * Applications for one job, optionally narrowed to a single funnel stage so
   * the clickable pipeline can drill into one bar. The backend checks access
   * to that job, so this cannot read another organization's applications, and
   * an unrecognised stage matches nothing rather than widening back to all.
   */
  getJobApplications: (jobId: string, status?: string) =>
    apiClient
      .get<HRApplicationList>(`/hr/jobs/${jobId}/applications`, {
        params: status ? { status } : undefined,
      })
      .then((r) => r.data),

  /** Employers in scope, rolled up with their real funnel. */
  getRecruiters: () =>
    apiClient.get<HRRecruiterList>("/hr/recruiters").then((r) => r.data),

  /** One recruiter plus the jobs behind their aggregate. */
  getRecruiter: (recruiterId: string) =>
    apiClient
      .get<HRRecruiterDetail>(`/hr/recruiters/${recruiterId}`)
      .then((r) => r.data),

  /** Deterministic review triggers with the thresholds that produced them. */
  getAttention: () =>
    apiClient.get<HRAttention>("/hr/attention").then((r) => r.data),

  /** Organization-scoped coverage of the existing quality signals. */
  getHiringQuality: (days?: number | null) =>
    apiClient
      .get<HRHiringQuality>("/hr/quality", {
        params: days ? { days } : undefined,
      })
      .then((r) => r.data),

  /** Which jobs hold the applications in one funnel stage, for the overview. */
  getStageDrilldown: (status: string) =>
    apiClient
      .get<HRStageDrilldown>(`/hr/pipeline/${status}`)
      .then((r) => r.data),

  /** Full drill-down in a single call: evidence blocks + composed timeline. */
  getApplicationDetail: (applicationId: string) =>
    apiClient
      .get<HRApplicationDetail>(`/hr/applications/${applicationId}`)
      .then((r) => r.data),

  /** Candidate recruitment pipeline tracking across all candidate stages for HR. */
  getRecruitmentPipeline: (params?: { job_id?: string; status?: string; search?: string }) =>
    apiClient
      .get<HRPipelineResponse>("/hr/pipeline", { params })
      .then((r) => r.data),
};

export const hrDecisionApi = {
  /** Candidates eligible for HR or with HR interviews in scope. */
  getHrInterviews: () =>
    apiClient.get<HRInterviewList>("/hr/interviews").then((r) => r.data),

  /** Record an explicit HR manager decision: Hire / Select, Reject, or Pending. */
  recordDecision: (
    applicationId: string,
    data: {
      decision: "hire" | "select" | "reject" | "keep_under_review";
      rejection_reason?: string;
      internal_note?: string;
    },
  ) =>
    apiClient
      .post(`/hr/applications/${applicationId}/decision`, data)
      .then((r) => r.data),

  requestAdditionalInterview: (
    applicationId: string,
    data: {
      scheduled_at?: string;
      duration_minutes?: number;
      notes?: string;
    },
  ) =>
    apiClient
      .post(`/hr/applications/${applicationId}/additional-interview`, data)
      .then((r) => r.data),
};
