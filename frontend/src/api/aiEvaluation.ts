import apiClient from "./client";
import type {
  AISystemMonitoring,
  EvaluationCompareResponse,
  EvaluationDatasetMeta,
  EvaluationRunCreateRequest,
  EvaluationRunDetail,
  EvaluationRunSummary,
} from "../types/aiEvaluation";

export const aiEvaluationApi = {
  async listDatasets(): Promise<EvaluationDatasetMeta[]> {
    const res = await apiClient.get<EvaluationDatasetMeta[]>("/ai-evaluation/datasets");
    return res.data;
  },

  async getMonitoring(): Promise<AISystemMonitoring> {
    const res = await apiClient.get<AISystemMonitoring>("/ai-evaluation/monitoring");
    return res.data;
  },

  async listRuns(limit = 25): Promise<EvaluationRunSummary[]> {
    const res = await apiClient.get<EvaluationRunSummary[]>(`/ai-evaluation/runs?limit=${limit}`);
    return res.data;
  },

  async getRun(runId: string): Promise<EvaluationRunDetail> {
    const res = await apiClient.get<EvaluationRunDetail>(`/ai-evaluation/runs/${runId}`);
    return res.data;
  },

  async runEvaluation(payload: EvaluationRunCreateRequest): Promise<EvaluationRunDetail> {
    const res = await apiClient.post<EvaluationRunDetail>("/ai-evaluation/runs", payload);
    return res.data;
  },

  async compareRuns(baseId: string, targetId: string): Promise<EvaluationCompareResponse> {
    const res = await apiClient.get<EvaluationCompareResponse>(
      `/ai-evaluation/compare?base_id=${encodeURIComponent(baseId)}&target_id=${encodeURIComponent(targetId)}`
    );
    return res.data;
  },

  async exportRun(runId: string, format: "json" | "csv"): Promise<Blob> {
    const res = await apiClient.get(`/ai-evaluation/runs/${runId}/export?format=${format}`, {
      responseType: "blob",
    });
    return res.data as Blob;
  },
};
