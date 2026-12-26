import apiClient from "./client";
import type {
  FairnessOverview,
  FairnessMetrics,
  FairnessReport,
  AdversarialTestResult,
  JDAnalysis,
  CandidateFairness,
  BiasAlert,
} from "../types/fairness";

export async function getFairnessOverview(): Promise<FairnessOverview> {
  const response = await apiClient.get<FairnessOverview>("/fairness/overview");
  return response.data;
}

export async function getFairnessMetrics(): Promise<FairnessMetrics> {
  const response = await apiClient.get<FairnessMetrics>("/fairness/metrics");
  return response.data;
}

export async function getFairnessReport(jobId: string): Promise<FairnessReport> {
  const response = await apiClient.get<FairnessReport>(`/fairness/report/${jobId}`);
  return response.data;
}

export async function analyzeFairness(jobId?: string): Promise<FairnessOverview | FairnessReport> {
  const params = jobId ? `?job_id=${jobId}` : "";
  const response = await apiClient.post<FairnessOverview | FairnessReport>(
    `/fairness/analyze${params}`,
  );
  return response.data;
}

export async function detectRankingBias(
  jobId: string,
): Promise<{ job_id: string; alerts: BiasAlert[]; total_alerts: number; severity_counts: Record<string, number> }> {
  const response = await apiClient.get(`/fairness/bias-detection/${jobId}`);
  return response.data;
}

export async function runAdversarialTest(
  jobId: string,
  candidateId: string,
): Promise<AdversarialTestResult> {
  const response = await apiClient.post<AdversarialTestResult>(
    `/fairness/adversarial-test?job_id=${jobId}&candidate_id=${candidateId}`,
  );
  return response.data;
}

export async function analyzeJobDescription(jobId: string): Promise<JDAnalysis> {
  const response = await apiClient.get<JDAnalysis>(`/fairness/jd-analysis/${jobId}`);
  return response.data;
}

export async function getBiasAlerts(limit: number = 50): Promise<BiasAlert[]> {
  const response = await apiClient.get<BiasAlert[]>(`/fairness/bias-alerts?limit=${limit}`);
  return response.data;
}

export async function getCandidateFairness(candidateId: string): Promise<CandidateFairness> {
  const response = await apiClient.get<CandidateFairness>(`/fairness/candidate/${candidateId}`);
  return response.data;
}

export async function getMyFairness(): Promise<CandidateFairness> {
  const response = await apiClient.get<CandidateFairness>("/fairness/my-fairness");
  return response.data;
}

// ─── Phase 4 API Methods ───────────────────────────────────────────────────

export async function getDetailedFairnessSuite(
  minimumGroupSize: number = 5,
): Promise<import("../types/fairness").DetailedFairnessSuite> {
  const response = await apiClient.get<import("../types/fairness").DetailedFairnessSuite>(
    `/fairness/metrics/detailed?minimum_group_size=${minimumGroupSize}`,
  );
  return response.data;
}

export async function runControlledBiasTest(data?: {
  target_role?: string;
  target_skills?: string[];
  required_exp?: number;
  archetype_id?: string;
  seed?: number;
}): Promise<import("../types/fairness").ControlledBiasTestResult> {
  const response = await apiClient.post<import("../types/fairness").ControlledBiasTestResult>(
    "/fairness/bias-test/controlled",
    data || {},
  );
  return response.data;
}

export async function runMitigationExperiment(data: {
  job_id?: string | null;
  custom_weights?: Record<string, number>;
  qualification_threshold?: number;
  strip_location_proxy?: boolean;
  strip_institution_proxy?: boolean;
}): Promise<import("../types/fairness").MitigationExperimentResult> {
  const response = await apiClient.post<import("../types/fairness").MitigationExperimentResult>(
    "/fairness/mitigation-experiment",
    data,
  );
  return response.data;
}

export async function recordAuditRun(data: {
  job_id?: string | null;
  audit_type?: string;
  algorithm_version?: string;
  dataset_reference?: string;
  sample_size?: number;
  metrics_summary?: any;
  disparities_detected?: any[];
  mitigation_config?: any;
  status?: string;
  reviewer_notes?: string | null;
  human_approved?: boolean;
}): Promise<{ message: string; id: string }> {
  const response = await apiClient.post<{ message: string; id: string }>(
    "/fairness/audit-run",
    data,
  );
  return response.data;
}

export async function getAuditHistory(params?: {
  job_id?: string;
  audit_type?: string;
  limit?: number;
}): Promise<import("../types/fairness").FairnessAuditRecordItem[]> {
  const query = new URLSearchParams();
  if (params?.job_id) query.append("job_id", params.job_id);
  if (params?.audit_type) query.append("audit_type", params.audit_type);
  if (params?.limit) query.append("limit", String(params.limit));

  const qs = query.toString() ? `?${query.toString()}` : "";
  const response = await apiClient.get<import("../types/fairness").FairnessAuditRecordItem[]>(
    `/fairness/audit-history${qs}`,
  );
  return response.data;
}

export async function previewPiiRedaction(data: {
  text: string;
  candidate_name?: string;
}): Promise<{
  original_length: number;
  redacted_text: string;
  redaction_events: any[];
  events_count: number;
  notice: string;
}> {
  const response = await apiClient.post("/fairness/redact-pii", data);
  return response.data;
}

export async function getAdminDiagnostics(): Promise<import("../types/fairness").AdminDiagnosticsResponse> {
  const response = await apiClient.get<import("../types/fairness").AdminDiagnosticsResponse>(
    "/fairness/diagnostics",
  );
  return response.data;
}


// -----------------------------------------------------------------------------
// Advanced AI Fairness & Governance API Methods (All 5 Roles)
// -----------------------------------------------------------------------------

import type {
  ComprehensiveFairnessSuite,
  CandidateAITransparencyDetail,
  HumanReviewRequest,
  FairnessIncident,
  FairnessInvestigation,
  CounterfactualSimulationResult,
  WhatIfSimulationResult,
  InterviewerConsistencyResult,
  ModelDriftResult,
} from "../types/fairness";

export async function getComprehensiveFairnessSuite(params?: {
  jobId?: string;
  orgId?: string;
  department?: string;
  period?: string;
}): Promise<ComprehensiveFairnessSuite> {
  const query = new URLSearchParams();
  if (params?.jobId) query.append("job_id", params.jobId);
  if (params?.orgId) query.append("organization_id", params.orgId);
  if (params?.department) query.append("department", params.department);
  if (params?.period) query.append("evaluation_period", params.period);

  const qs = query.toString() ? `?${query.toString()}` : "";
  const response = await apiClient.get<ComprehensiveFairnessSuite>(`/fairness/suite${qs}`);
  return response.data;
}

export async function getCandidateAITransparency(
  applicationId: string,
): Promise<CandidateAITransparencyDetail> {
  const response = await apiClient.get<CandidateAITransparencyDetail>(
    `/fairness/candidate-transparency/${applicationId}`,
  );
  return response.data;
}

export async function submitHumanReviewRequest(payload: {
  application_id: string;
  request_type: string;
  candidate_explanation: string;
  supporting_information?: Record<string, any>;
}): Promise<HumanReviewRequest> {
  const response = await apiClient.post<HumanReviewRequest>(
    "/fairness/human-review-request",
    payload,
  );
  return response.data;
}

export async function getMyHumanReviewRequests(): Promise<HumanReviewRequest[]> {
  const response = await apiClient.get<HumanReviewRequest[]>("/fairness/my-review-requests");
  return response.data;
}

export async function submitDemographicAudit(payload: {
  gender_identity?: string;
  ethnicity_race?: string;
  age_range?: string;
  veteran_status?: string;
  disability_status?: string;
  consent_given: boolean;
}): Promise<any> {
  const response = await apiClient.post("/fairness/demographic-audit", payload);
  return response.data;
}

export async function getMyDemographicAudit(): Promise<{
  has_submitted: boolean;
  gender_identity?: string;
  ethnicity_race?: string;
  age_range?: string;
  veteran_status?: string;
  disability_status?: string;
  consent_given?: boolean;
  consent_date?: string;
}> {
  const response = await apiClient.get("/fairness/my-demographic-audit");
  return response.data;
}


export async function getFairCandidateComparison(jobId: string): Promise<any> {
  const response = await apiClient.get(`/fairness/candidate-comparison/${jobId}`);
  return response.data;
}

export async function runCounterfactualSimulation(payload: {
  job_id: string;
  candidate_id: string;
  attribute_to_perturb: string;
}): Promise<CounterfactualSimulationResult> {
  const response = await apiClient.post<CounterfactualSimulationResult>(
    "/fairness/counterfactual-tests",
    payload,
  );
  return response.data;
}

export async function runWhatIfSimulation(payload: {
  job_id: string;
  simulated_threshold: number;
  simulated_weights?: Record<string, number>;
}): Promise<WhatIfSimulationResult> {
  const response = await apiClient.post<WhatIfSimulationResult>(
    "/fairness/simulations",
    payload,
  );
  return response.data;
}

export async function getInterviewerConsistency(params?: {
  jobId?: string;
  orgId?: string;
}): Promise<InterviewerConsistencyResult> {
  const query = new URLSearchParams();
  if (params?.jobId) query.append("job_id", params.jobId);
  if (params?.orgId) query.append("organization_id", params.orgId);
  const qs = query.toString() ? `?${query.toString()}` : "";
  const response = await apiClient.get<InterviewerConsistencyResult>(
    `/fairness/interviewer-consistency${qs}`,
  );
  return response.data;
}

export async function getFairnessIncidents(params?: {
  orgId?: string;
  jobId?: string;
  status?: string;
  riskLevel?: string;
}): Promise<FairnessIncident[]> {
  const query = new URLSearchParams();
  if (params?.orgId) query.append("organization_id", params.orgId);
  if (params?.jobId) query.append("job_id", params.jobId);
  if (params?.status) query.append("status", params.status);
  if (params?.riskLevel) query.append("risk_level", params.riskLevel);
  const qs = query.toString() ? `?${query.toString()}` : "";
  const response = await apiClient.get<FairnessIncident[]>(`/fairness/incidents${qs}`);
  return response.data;
}

export async function addIncidentInvestigation(
  incidentId: string,
  payload: {
    action_type: string;
    notes: string;
    evidence_attachments?: Record<string, any>;
  },
): Promise<FairnessInvestigation> {
  const response = await apiClient.post<FairnessInvestigation>(
    `/fairness/incidents/${incidentId}/investigate`,
    payload,
  );
  return response.data;
}

export async function updateIncidentStatus(
  incidentId: string,
  payload: {
    status: string;
    assigned_to_id?: string;
    resolution_notes?: string;
    corrective_action?: string;
  },
): Promise<FairnessIncident> {
  const response = await apiClient.patch<FairnessIncident>(
    `/fairness/incidents/${incidentId}`,
    payload,
  );
  return response.data;
}

export async function getCandidateReviewRequests(params?: {
  orgId?: string;
  jobId?: string;
}): Promise<HumanReviewRequest[]> {
  const query = new URLSearchParams();
  if (params?.orgId) query.append("organization_id", params.orgId);
  if (params?.jobId) query.append("job_id", params.jobId);
  const qs = query.toString() ? `?${query.toString()}` : "";
  const response = await apiClient.get<HumanReviewRequest[]>(`/fairness/review-requests${qs}`);
  return response.data;
}

export async function resolveCandidateReview(
  requestId: string,
  payload: {
    status: string;
    reviewer_response: string;
    recalculated_match_score?: number;
  },
): Promise<HumanReviewRequest> {
  const response = await apiClient.post<HumanReviewRequest>(
    `/fairness/review-requests/${requestId}/resolve`,
    payload,
  );
  return response.data;
}

export async function getModelFairnessDrift(): Promise<ModelDriftResult> {
  const response = await apiClient.get<ModelDriftResult>("/fairness/platform/model-drift");
  return response.data;
}

export async function getOrganizationAuditReport(orgId: string): Promise<any> {
  const response = await apiClient.get(`/fairness/organizations/${orgId}/audit-report`);
  return response.data;
}
