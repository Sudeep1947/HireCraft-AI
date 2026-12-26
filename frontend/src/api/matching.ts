import apiClient from "./client";

export interface DimensionContribution {
  dimension: string;
  label: string;
  score: number;
  weight: number;
  contribution: number;
  impact: "positive" | "neutral" | "negative";
  evidence_snippet?: string;
}

export interface MatchExplanationDetail {
  overall_score: number;
  recommendation: string;
  strength_level: string;
  dimension_contributions: DimensionContribution[];
  matched_required_skills: string[];
  missing_required_skills: string[];
  matched_preferred_skills: string[];
  missing_preferred_skills: string[];
  transferable_skills: Array<{
    candidate_skill: string;
    required_skill: string;
    similarity: number;
    explanation: string;
  }>;
  strengths: string[];
  weaknesses: string[];
  actionable_improvements: string[];
  evidence_snippets: Record<string, string>;
  model_version: string;
  evaluated_at: string;
}

export interface CandidateMatchSummary {
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  overall_score: number;
  recommendation: string;
  required_skill_match_pct: number;
  preferred_skill_match_pct: number;
  experience_compatibility: number;
  education_compatibility: number;
  project_compatibility: number;
  certification_compatibility: number;
  matched_skills: string[];
  missing_required_skills: string[];
  transferable_skills_count: number;
  explanation_summary: string;
}

export interface JobRankedCandidatesResponse {
  job_id: string;
  job_title: string;
  total_evaluated: number;
  candidates: CandidateMatchSummary[];
  average_score: number;
  scoring_weights: Record<string, number>;
}

export interface CandidateJobRecommendation {
  job_id: string;
  job_title: string;
  company: string;
  department?: string;
  location: string;
  employment_type: string;
  overall_match_score: number;
  recommendation_tier: string;
  matched_skills: string[];
  missing_skills: string[];
  transferable_skills: string[];
  why_recommended: string;
}

export interface CandidateJobRecommendationsResponse {
  candidate_id: string;
  total_recommendations: number;
  recommendations: CandidateJobRecommendation[];
}

export interface CandidateComparisonItem {
  candidate_id: string;
  candidate_name: string;
  overall_score: number;
  recommendation: string;
  required_skills_matched: string[];
  required_skills_missing: string[];
  preferred_skills_matched: string[];
  preferred_skills_missing: string[];
  experience_years: number;
  education_level: string;
  projects_count: number;
  certifications_count: number;
  dimension_scores: Record<string, number>;
  evidence: string[];
}

export interface MatchingCompareResponse {
  job_id: string;
  job_title: string;
  candidates: CandidateComparisonItem[];
}

export interface CandidateSimulationShift {
  candidate_id: string;
  candidate_name: string;
  baseline_score: number;
  simulated_score: number;
  score_delta: number;
  baseline_rank: number;
  simulated_rank: number;
  rank_delta: number;
  is_shortlisted: boolean;
}

export interface MatchingSimulationResponse {
  job_id: string;
  job_title: string;
  candidates_count: number;
  avg_score_shift: number;
  top_gainers: CandidateSimulationShift[];
  top_decliners: CandidateSimulationShift[];
  simulation_results: CandidateSimulationShift[];
  note: string;
}

export interface MatchingAnalyticsResponse {
  organization_id?: string;
  total_resumes_processed: number;
  total_jobs_evaluated: number;
  average_compatibility_score: number;
  score_distribution: Record<string, number>;
  most_frequently_missing_skills: Array<{ skill: string; frequency: number }>;
  most_common_candidate_skills: Array<{ skill: string; candidates_count: number }>;
  model_performance: {
    active_model: string;
    precision_at_1: number;
    ndcg_at_3: number;
    mean_latency_ms: number;
    status: string;
  };
}

export const matchingApi = {
  evaluateCandidate: (jobId: string, candidateId: string) =>
    apiClient.post<MatchExplanationDetail>(`/matching/evaluate/${jobId}?candidate_id=${candidateId}`).then((r) => r.data),

  getRankedCandidates: (jobId: string) =>
    apiClient.get<JobRankedCandidatesResponse>(`/matching/jobs/${jobId}/candidates`).then((r) => r.data),

  getCandidateRecommendations: (candidateId: string, limit: number = 10) =>
    apiClient.get<CandidateJobRecommendationsResponse>(`/matching/candidates/${candidateId}/jobs?limit=${limit}`).then((r) => r.data),

  getApplicationExplanation: (applicationId: string) =>
    apiClient.get<MatchExplanationDetail>(`/matching/explanations/${applicationId}`).then((r) => r.data),

  compareCandidates: (jobId: string, candidateIds: string[]) =>
    apiClient.post<MatchingCompareResponse>("/matching/compare", { job_id: jobId, candidate_ids: candidateIds }).then((r) => r.data),

  simulateMatching: (data: {
    job_id: string;
    simulated_weights?: Record<string, number>;
    simulated_required_skills?: string[];
    simulated_preferred_skills?: string[];
    simulated_experience_required?: string;
    simulated_threshold?: number;
  }) =>
    apiClient.post<MatchingSimulationResponse>("/matching/simulate", data).then((r) => r.data),

  getAnalytics: () =>
    apiClient.get<MatchingAnalyticsResponse>("/matching/analytics").then((r) => r.data),
};
