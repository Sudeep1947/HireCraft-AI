export interface EvaluationDatasetMeta {
  name: string;
  label: string;
  description: string;
  data_origin: string;
  contains_real_pii: boolean;
  matching_version: string;
  parsing_version: string;
  matching_jobs: number;
  matching_pairs: number;
  annotated_resumes: number;
}

export interface EvaluationRunCreateRequest {
  version_label: string;
  dataset_name: "default_synthetic_v1";
  threshold: number;
  notes?: string;
}

export interface EvaluationRunSummary {
  id: string;
  version_label: string;
  organization_id: string | null;
  dataset_name: string;
  dataset_version: string;
  dataset_size: number;
  threshold: number;
  status: string;
  precision: number | null;
  recall: number | null;
  f1_score: number | null;
  accuracy: number | null;
  ndcg_at_3: number | null;
  skill_extraction_f1: number | null;
  evidence_rate: number | null;
  notes: string | null;
  created_at: string;
}

export interface ClassificationPredictionRow {
  job_id: string;
  job_title: string;
  candidate_id: string;
  ground_truth_relevance: number;
  ground_truth_label: number;
  predicted_label: number;
  correct: boolean;
  hybrid_score: number;
  skill_score: number;
  semantic_score: number;
  keyword_baseline_score: number;
}

export interface ClassificationMetrics {
  dataset_size: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  correct_predictions: number;
  incorrect_predictions: number;
  precision: number;
  recall: number;
  f1_score: number;
  accuracy: number;
  confusion_matrix: {
    labels: string[];
    matrix: number[][];
  };
  threshold: number;
  positive_label_rule: string;
  prediction_rule: string;
  metric_distinction_note: string;
  data_origin: string;
  predictions: ClassificationPredictionRow[];
}

export interface RankingMetrics {
  precision_at_1: number;
  precision_at_3: number;
  recall_at_3: number;
  ndcg_at_3: number;
  skill_extraction_precision: number;
  skill_extraction_recall: number;
  matching_consistency_pct: number;
  mean_processing_latency_ms: number;
  total_jobs_evaluated: number;
  total_pairs_evaluated: number;
  data_origin: string;
}

export interface ModelComparisonRow {
  model_id: string;
  label: string;
  category: string;
  comparable: boolean;
  status?: string;
  precision: number | null;
  recall: number | null;
  f1_score: number | null;
  accuracy: number | null;
  ndcg_at_3: number | null;
  mean_latency_ms: number | null;
  avg_score_positive: number | null;
  avg_score_negative: number | null;
  limitations: string;
}

export interface ResumeParsingItemResult {
  resume_id: string;
  role_category: string;
  skill_precision: number;
  skill_recall: number;
  missing_skills: string[];
  unexpected_skills: string[];
  education_matched: number;
  education_expected: number;
  missing_education: string[];
  experience_matched: number;
  experience_expected: number;
  missing_experience: string[];
  certifications_matched: number;
  certifications_expected: number;
  missing_certifications: string[];
  unexpected_certifications: string[];
}

export interface ResumeParsingMetrics {
  data_origin: string;
  contains_real_pii: boolean;
  benchmark_version: string;
  resumes_evaluated: number;
  mean_parse_latency_ms: number;
  skill_extraction_precision: number;
  skill_extraction_recall: number;
  skill_extraction_f1: number;
  education_extraction_accuracy: number;
  education_matched: number;
  education_expected: number;
  education_extracted: number;
  experience_extraction_accuracy: number;
  experience_matched: number;
  experience_expected: number;
  experience_extracted: number;
  certification_extraction_accuracy: number;
  certifications_matched: number;
  certifications_expected: number;
  certifications_extracted: number;
  per_resume: ResumeParsingItemResult[];
}

export interface ExplainabilityMetrics {
  data_origin: string;
  matched_skill_evidence_rate: number;
  matched_skills_verified: number;
  total_matched_skills: number;
  missing_skill_accuracy_rate: number;
  missing_skills_confirmed: number;
  total_missing_required: number;
  factor_alignment_rate: number;
  factor_checks_passed: number;
  factor_checks_total: number;
  unsupported_claims_count: number;
  unsupported_claims: Array<{
    job_id: string;
    candidate_id: string;
    type: string;
    skill: string;
  }>;
  note: string;
}

export interface LLMProviderItem {
  name: string;
  model: string;
  status: string;
  success_rate: number;
  avg_latency_ms: number;
  total_requests: number;
}

export interface AISystemMonitoring {
  llm_runtime: {
    scope: string;
    telemetry_started_at: string;
    configured_provider_count: number;
    available_provider_count: number;
    total_requests: number;
    successful_requests: number;
    failed_requests: number;
    fallback_count: number;
    avg_latency_ms: number;
    provider_usage: Record<
      string,
      { requests: number; successes: number; failures: number; avg_latency_ms: number }
    >;
    providers: LLMProviderItem[];
    availability_status: string;
  };
  database_records: {
    scope: string;
    organization_scoped: boolean;
    total_screenings: number | null;
    total_resumes: number | null;
    parsed_resumes: number | null;
    failed_resumes: number | null;
    processing_resumes: number | null;
    total_evaluation_runs: number | null;
  };
  semantic_backend: string;
  unavailable_metrics: string[];
}

export interface EvaluationRunDetail {
  id: string;
  version_label: string;
  organization_id: string | null;
  dataset_name: string;
  dataset_version: string;
  dataset_size: number;
  threshold: number;
  status: string;
  classification_metrics: ClassificationMetrics | null;
  ranking_metrics: RankingMetrics | null;
  model_comparison: ModelComparisonRow[] | null;
  parsing_metrics: ResumeParsingMetrics | null;
  explainability_metrics: ExplainabilityMetrics | null;
  system_snapshot: AISystemMonitoring | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EvaluationCompareResponse {
  base_run: { id: string; version_label: string; threshold: number; created_at: string | null };
  target_run: { id: string; version_label: string; threshold: number; created_at: string | null };
  deltas: Array<{
    metric: string;
    base: number | null;
    target: number | null;
    delta: number | null;
  }>;
}
