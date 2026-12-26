import apiClient from "./client";

export interface JDIssue {
  category: string;
  severity: "high" | "medium" | "low";
  message: string;
  suggestion: string;
}

export interface JDAnalysisResult {
  quality_score: number;
  issue_count: number;
  duplicate_skills: string[];
  issues: JDIssue[];
  suggestions: string[];
  strengths: string[];
  methodology: string;
  human_review_required: boolean;
}

export interface RediscoveredCandidate {
  candidate_id: string;
  full_name: string;
  headline: string | null;
  location: string | null;
  total_experience_years: number | null;
  match_score: number;
  matched_required_skills: string[];
  matched_preferred_skills: string[];
  missing_required_skills: string[];
  reasons: string[];
}

export interface RediscoveryResponse {
  job_id: string;
  job_title: string;
  total_evaluated: number;
  matches_found: number;
  candidates: RediscoveredCandidate[];
  methodology: string;
  privacy_note: string;
}

export interface DecisionReportSource {
  source_type: string;
  source_id: string;
  summary: string;
}

export interface DecisionReportResponse {
  application_id: string;
  job_id: string;
  job_title: string;
  candidate_id: string;
  candidate_name: string | null;
  current_status: string;
  screening: {
    overall_match_score: number;
    skills_match_score: number;
    experience_match_score: number;
    education_match_score: number;
    matched_skills: string[];
    missing_required_skills: string[];
    recommendation: string;
    source_id: string;
  } | null;
  assessments: Array<{
    attempt_id: string;
    status: string;
    attempt_number: number;
    submitted_at: string | null;
    overall_score: number | null;
    accuracy: number | null;
    readiness_level: string | null;
    recommendation: string | null;
  }>;
  recruiter_interviews: Array<Record<string, unknown>>;
  hr_interviews: Array<Record<string, unknown>>;
  strengths: Array<{ point: string; source: string }>;
  development_areas: Array<{ point: string; source: string }>;
  missing_evidence: string[];
  sources: DecisionReportSource[];
  human_decision_required: boolean;
  disclaimer: string;
}

export const advancedIntelligenceApi = {
  analyzeJobDescription: (payload: {
    title: string;
    description: string;
    required_skills: string[];
    preferred_skills: string[];
    experience_required?: string | null;
  }) =>
    apiClient
      .post<JDAnalysisResult>("/ai/analyze-job-description", payload)
      .then((r) => r.data),

  rediscoverCandidates: (jobId: string, limit = 15) =>
    apiClient
      .get<RediscoveryResponse>(`/ai/rediscover/${jobId}`, { params: { limit } })
      .then((r) => r.data),

  getDecisionReport: (applicationId: string) =>
    apiClient
      .get<DecisionReportResponse>(`/ai/decision-report/${applicationId}`)
      .then((r) => r.data),
};
