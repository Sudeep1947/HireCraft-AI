export interface FairnessMetricDetail {
  value: number | null;
  display_value?: string;
  description: string;
  status: string;
  what_happened?: string;
  what_it_means?: string;
  why_it_matters?: string;
  evidence_summary?: string;
  recommended_action?: string;
}

export interface FairnessMetrics {
  statistical_parity_difference: FairnessMetricDetail;
  disparate_impact_ratio: FairnessMetricDetail;
  equal_opportunity_difference: FairnessMetricDetail;
  demographic_parity: FairnessMetricDetail;
  consistency_score: FairnessMetricDetail;
  composite_fairness_score: FairnessMetricDetail;
  data_points: number;
}

export interface BiasAlert {
  type: string;
  severity: string;
  message: string;
  recommendation: string;
  job_id?: string;
}

export interface FairnessOverview {
  overall_fairness_score: number;
  total_screened: number;
  total_rankings: number;
  total_jobs: number;
  total_candidates: number;
  bias_alerts: BiasAlert[];
  diversity_indicators: {
    total_profiles_analyzed: number;
    gender_distribution: Record<string, number>;
    gender_diversity_index: number | null;
    location_distribution: Record<string, number>;
    location_diversity_index: number | null;
  };
  compliance_status: string;
  last_analyzed: string;
}

export interface FairnessReport {
  job_id: string;
  job_title: string;
  total_candidates: number;
  fairness_score: number;
  metrics: Record<string, number>;
  score_distribution: {
    average: number;
    min: number;
    max: number;
    median: number;
    std_dev: number;
  };
  gender_distribution: {
    counts: Record<string, number>;
    percentages: Record<string, number>;
  };
  location_distribution: Record<string, number>;
  bias_alerts: BiasAlert[];
  recommendations: string[];
  trend: Array<{ period: string; fairness_score: number }>;
  hiring_recommendations: Array<{
    area: string;
    recommendation: string;
    priority: string;
  }>;
}

export interface AdversarialVariant {
  variant_type: string;
  original_value: string;
  modified_value: string;
  original_score: number;
  modified_score: number;
  score_difference: number;
  bias_detected: boolean;
}

export interface AdversarialTestResult {
  job_id: string;
  candidate_id: string;
  candidate_name: string;
  original_score: number;
  total_variants_tested: number;
  biased_variants_detected: number;
  stability_score: number;
  bias_sensitivity: string;
  variants: AdversarialVariant[];
  recommendation: string;
}

export interface JDAnalysis {
  job_id: string;
  job_title: string;
  word_count: number;
  bias_score: number;
  ats_compatibility_score: number;
  readability_score: number;
  diversity_score: number;
  gendered_language: Array<{ term: string; gender: string; suggestion: string }>;
  age_biased_language: Array<{ term: string; suggestion: string }>;
  discriminatory_terms: Array<{ term: string; suggestion: string }>;
  exclusive_language: Array<{ term: string; suggestion: string }>;
  unnecessary_requirements: Array<{ term: string; suggestion: string }>;
  total_issues: number;
  inclusive_suggestions: Array<{
    category: string;
    suggestion: string;
    priority: string;
  }>;
  overall_assessment: string;
}

export interface CandidateFairness {
  candidate_id: string;
  candidate_name: string;
  fairness_status: string;
  bias_checks_completed: boolean;
  total_evaluations: number;
  average_score: number;
  transparency_summary: string[];
  protected_attributes_used: string[];
  appeal_available: boolean;
  appeal_status: string;
  last_evaluation_date: string | null;
}


// ─── Phase 4 Types ──────────────────────────────────────────────────────────

export interface GroupRateInfo {
  group_name: string;
  total_candidates: number;
  selected_candidates: number;
  selection_rate: number;
  true_positive_rate: number;
  false_positive_rate: number;
  is_consented: boolean;
}

export interface CoreMetricDetail {
  name: string;
  value: any;
  benchmark: string;
  status: "fair" | "warning" | "disparity_flagged" | "compliant" | "adverse_impact_risk" | "good" | "review_needed" | "available" | "no_data";
  explanation: string;
  limitations: string;
}

export interface DetailedFairnessSuite {
  audit_metadata: {
    total_audit_runs: number;
    jobs_audited: number;
    total_screened_candidates: number;
    evaluated_at: string;
    algorithm_version: string;
    dataset_scope: string;
  };
  compliance_status: "compliant" | "review_needed" | "disparity_flagged";
  disparities_detected: Array<{
    metric: string;
    severity: "low" | "medium" | "high";
    message: string;
    recommendation: string;
  }>;
  group_rates: Record<string, GroupRateInfo>;
  core_metrics: {
    group_selection_rates: CoreMetricDetail;
    demographic_parity_difference: CoreMetricDetail;
    selection_rate_ratio: CoreMetricDetail;
    equal_opportunity_difference: CoreMetricDetail;
    true_positive_rate: CoreMetricDetail;
    false_positive_rate: CoreMetricDetail;
  };
}

export interface ControlledBiasTestResult {
  test_run_id: string;
  executed_at: string;
  target_role: string;
  archetype_tested: string;
  sample_size: number;
  reproducible_seed: number;
  raw_evaluation: {
    max_score: number;
    min_score: number;
    score_disparity: number;
    mean_score: number;
    stability_score: number;
    status: string;
  };
  redacted_evaluation: {
    max_score: number;
    min_score: number;
    score_disparity: number;
    mean_score: number;
    stability_score: number;
    status: string;
  };
  improvement: {
    stability_delta: number;
    disparity_reduction: number;
    max_rank_shift_prevented: number;
  };
  disparities_detected: Array<{
    severity: string;
    attribute: string;
    message: string;
    remediation: string;
  }>;
  cohort_comparisons: Array<{
    variant_id: string;
    name: string;
    gender_category: string;
    pronouns: string;
    location: string;
    institution: string;
    unredacted_score: number;
    redacted_score: number;
    unredacted_rank: number;
    redacted_rank: number;
    rank_shift: number;
    unredacted_delta_from_base: number;
    redacted_delta_from_base: number;
  }>;
}

export interface MitigationExperimentResult {
  simulation_id: string;
  job_id: string | null;
  job_title: string;
  is_simulation: boolean;
  production_affected: boolean;
  notice: string;
  configuration: {
    baseline_weights: Record<string, number>;
    mitigated_weights: Record<string, number>;
    baseline_threshold: number;
    simulated_threshold: number;
    strip_location_proxy: boolean;
    strip_institution_proxy: boolean;
  };
  baseline: {
    total_candidates: number;
    selected_count: number;
    selection_rate: number;
    metrics: Record<string, CoreMetricDetail>;
    group_rates: Record<string, GroupRateInfo>;
  };
  mitigated: {
    total_candidates: number;
    selected_count: number;
    selection_rate: number;
    metrics: Record<string, CoreMetricDetail>;
    group_rates: Record<string, GroupRateInfo>;
  };
  impact_summary: {
    dpd_reduction: number;
    srr_improvement: number;
    four_fifths_rule_status: string;
    max_rank_shift: number;
    avg_rank_shift: number;
    recommendation: string;
  };
}

export interface FairnessAuditRecordItem {
  id: string;
  job_id: string | null;
  audited_by_id: string | null;
  auditor_name: string;
  auditor_email: string;
  auditor_role: string;
  audit_type: string;
  algorithm_version: string;
  dataset_reference: string;
  sample_size: number;
  metrics_summary: any;
  disparities_detected: any[];
  mitigation_config: any;
  status: string;
  reviewer_notes: string | null;
  human_approved: boolean;
  human_approved_at: string | null;
  created_at: string;
}

export interface AdminDiagnosticsResponse {
  status: "healthy" | "degraded";
  timestamp: string;
  services: {
    api: { status: string; version: string };
    database: { status: string; latency_ms: number };
    fairness_engine: { status: string; version: string };
    ai_matching_pipeline: {
      status: string;
      engine: string;
      pii_redaction: string;
    };
  };
  statistics: {
    total_jobs: number;
    total_screenings: number;
    total_audit_runs: number;
    latest_audit_id: string | null;
    latest_audit_status: string;
  };
}


// =============================================================================
// ADVANCED ROLE-BASED FAIRNESS & GOVERNANCE TYPES (ALL FIVE ROLES)
// =============================================================================

export interface AdvancedFairnessMetric {
  metric_name: string;
  definition: string;
  calculated_value: number | null;
  reference_group: string;
  comparison_group: string;
  sample_size: number;
  evaluation_period: string;
  threshold: string | number;
  interpretation: string;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  data_sufficiency_status: 'sufficient' | 'insufficient' | 'missing_demographic_data';
  confidence_interval?: {
    lower: number;
    upper: number;
    confidence_level: number;
  } | null;
  p_value?: number | null;
  statistically_significant?: boolean | null;
}

export interface StageGroupMetrics {
  group_name: string;
  sample_size: number;
  selection_rate: number;
  true_positive_rate?: number | null;
  false_positive_rate?: number | null;
  false_negative_rate?: number | null;
  calibration_score?: number | null;
}

export interface StageFairnessAnalysis {
  stage: string;
  stage_display_name: string;
  sample_size: number;
  group_metrics: Record<string, StageGroupMetrics>;
  demographic_parity_difference?: number | null;
  disparate_impact_ratio?: number | null;
  equal_opportunity_difference?: number | null;
  equalized_odds_difference?: number | null;
  metrics: AdvancedFairnessMetric[];
  alerts: Array<{ stage: string; metric: string; severity: string; message: string }>;
  data_sufficiency_status: 'sufficient' | 'insufficient' | 'missing_demographic_data';
  warnings: string[];
}

export interface FairnessIndicatorDetail {
  name: string;
  status: string;
  value: number | null;
  label: string;
  tooltip: {
    measures?: string;
    importance?: string;
    calculation?: string;
    limitations?: string;
  };
}

export interface ConversationalInsight {
  comparison_text: string;
  practical_meaning: string;
  sample_size_adequate: boolean;
  sample_size_explanation: string;
  investigation_guidance: string;
}

export interface ActionableRecommendationItem {
  id: string;
  concern: string;
  supporting_evidence: string;
  explanation: string;
  suggested_action: string;
  priority: 'high' | 'medium' | 'low';
  assigned_role: string;
  status: 'pending' | 'in_progress' | 'implemented' | 'resolved';
  resolution_notes?: string | null;
}

export interface ComprehensiveFairnessSuite {
  overall_fairness_score: number | null;
  overall_status: string;
  total_candidates_analyzed: number;
  total_screenings_analyzed: number;
  demographic_coverage_pct: number;
  evaluation_period: string;
  metrics_summary: AdvancedFairnessMetric[];
  stages: Record<string, StageFairnessAnalysis>;
  active_incidents_count: number;
  resolved_incidents_count: number;
  open_investigations_count?: number;
  human_reviews_pending_count?: number;
  recently_completed_reviews_count?: number;
  recent_alerts: any[];
  recommendations: string[];
  actionable_recommendations?: ActionableRecommendationItem[];
  indicators?: Record<string, FairnessIndicatorDetail>;
  conversational_insights?: ConversationalInsight[];
  stages_requiring_attention?: string[];
  trends?: Record<string, Array<{ period: string; fairness_score?: number; pass_rate?: number; value?: number }>>;
  drift_status?: {
    model_drift?: boolean;
    data_drift?: boolean;
    fairness_metric_shift?: boolean;
    data_quality_issues?: boolean;
    last_checked?: string;
    description?: string;
  };
}

export interface CandidateAITransparencyDetail {
  application_id: string;
  job_id: string;
  job_title: string;
  company_name: string;
  ai_screening_used: boolean;
  ai_recommendation?: string | null;
  match_score?: number | null;
  influencing_criteria: Array<{
    criterion: string;
    importance_weight: string;
    status: string;
    verified: boolean;
  }>;
  top_contributing_skills: string[];
  missing_or_unparsed_qualifications: string[];
  explanation: string;
  human_review_status?: string | null;
  human_decision_recorded: boolean;
  final_human_status?: string | null;
  protected_attributes_excluded: boolean;
}

export interface HumanReviewRequest {
  id: string;
  candidate_id: string;
  candidate_name?: string;
  application_id: string;
  job_id: string;
  job_title?: string;
  request_type: string;
  candidate_explanation: string;
  supporting_information?: Record<string, any>;
  status: 'submitted' | 'under_review' | 'additional_info_required' | 'resolved' | 'rejected_with_explanation';
  reviewer_id?: string | null;
  reviewer_name?: string | null;
  reviewer_response?: string | null;
  recalculated_match_score?: number | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FairnessIncident {
  id: string;
  incident_id: string;
  organization_id: string;
  job_id?: string | null;
  job_title?: string | null;
  stage: string;
  detection_source: string;
  metric_name: string;
  trigger_metric_value: number;
  threshold_value: number;
  evidence_payload?: Record<string, any>;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'under_investigation' | 'action_required' | 'resolved' | 'closed';
  assigned_to_id?: string | null;
  assigned_to_name?: string | null;
  resolution_notes?: string | null;
  corrective_action?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FairnessInvestigation {
  id: string;
  incident_id: string;
  investigator_id: string;
  investigator_name?: string | null;
  action_type: string;
  notes: string;
  evidence_attachments?: Record<string, any>;
  created_at: string;
}

export interface CounterfactualSimulationResult {
  job_id: string;
  candidate_id: string;
  attribute_tested: string;
  baseline_match_score: number;
  counterfactual_match_score: number;
  score_differential: number;
  rank_differential: number;
  contributing_feature_inputs: Array<{
    feature: string;
    contribution_weight: number;
    job_related: boolean;
    status?: string;
  }>;
  variants: Array<{
    variant_name: string;
    attributes_modified: Record<string, any>;
    counterfactual_score: number;
    score_delta: number;
    invariance_passed: boolean;
  }>;
  explanation: string;
  is_synthetic: boolean;
  notice: string;
}

export interface WhatIfSimulationResult {
  job_id: string;
  baseline_threshold: number;
  simulated_threshold: number;
  baseline_pass_count: number;
  simulated_pass_count: number;
  baseline_selection_rates: Record<string, number>;
  simulated_selection_rates: Record<string, number>;
  baseline_disparate_impact?: number | null;
  simulated_disparate_impact?: number | null;
  projected_parity_improvement: number;
  trade_off_analysis: string;
}

export interface InterviewerConsistencyResult {
  total_evaluations: number;
  interviewers: Array<{
    interviewer_id: string;
    interviewer_name: string;
    evaluations_count: number;
    mean_score: number;
    std_dev: number;
    min_score: number;
    max_score: number;
    is_outlier: boolean;
    outlier_direction?: string | null;
  }>;
  recruiter_vs_hr_comparisons: Array<{
    application_id: string;
    candidate_id: string;
    candidate_name: string;
    job_id: string;
    recruiter_recommendation?: string | null;
    hr_recommendation?: string | null;
    recruiter_score?: number | null;
    hr_score?: number | null;
    score_divergence?: number | null;
    decision_justification?: string | null;
  }>;
  systemic_patterns: string[];
  scoring_distribution: Record<string, number>;
}

export interface ModelDriftResult {
  model_version: string;
  evaluation_date: string;
  selection_rate_drift: number;
  demographic_parity_drift: number;
  tpr_drift: number;
  drift_detected: boolean;
  alert_triggered: boolean;
  baseline_metrics?: Record<string, any>;
  current_metrics?: Record<string, any>;
  drift_details: string[];
}
