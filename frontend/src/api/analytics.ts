import apiClient from "./client";
import type {
  AdminAnalytics,
  AdminInsightsResponse,
  AIInsightsResponse,
  AlertRule,
  AlertRuleCreateRequest,
  CandidateInsightsResponse,
  CandidatePerformance,
  DashboardLayout,
  DashboardLayoutRequest,
  ExecutiveKPIs,
  ExportResponse,
  HRAnalytics,
  HRInsightsResponse,
  PredictiveAnalytics,
  RecruiterAnalytics,
  RecruiterInsightsResponse,
  Report,
  ReportCreateRequest,
  ReportListResponse,
} from "../types/analytics";

export const analyticsApi = {
  getCandidatePerformance: async (): Promise<CandidatePerformance> => {
    const res = await apiClient.get("/analytics/candidate");
    return res.data;
  },

  getCandidateInsights: async (): Promise<CandidateInsightsResponse> => {
    const res = await apiClient.get("/analytics/candidate/insights");
    return res.data;
  },

  getRecruiterAnalytics: async (organizationId?: string): Promise<RecruiterAnalytics> => {
    const params = organizationId ? { organization_id: organizationId } : {};
    const res = await apiClient.get("/analytics/recruiter", { params });
    return res.data;
  },

  getRecruiterInsights: async (organizationId?: string): Promise<RecruiterInsightsResponse> => {
    const params = organizationId ? { organization_id: organizationId } : {};
    const res = await apiClient.get("/analytics/recruiter/insights", { params });
    return res.data;
  },

  getHRAnalytics: async (organizationId?: string): Promise<HRAnalytics> => {
    const params = organizationId ? { organization_id: organizationId } : {};
    const res = await apiClient.get("/analytics/hr", { params });
    return res.data;
  },

  getHRInsights: async (organizationId?: string): Promise<HRInsightsResponse> => {
    const params = organizationId ? { organization_id: organizationId } : {};
    const res = await apiClient.get("/analytics/hr/insights", { params });
    return res.data;
  },

  getAdminAnalytics: async (organizationId?: string): Promise<AdminAnalytics> => {
    const params = organizationId ? { organization_id: organizationId } : {};
    const res = await apiClient.get("/analytics/admin", { params });
    return res.data;
  },

  getAdminInsights: async (organizationId?: string): Promise<AdminInsightsResponse> => {
    const params = organizationId ? { organization_id: organizationId } : {};
    const res = await apiClient.get("/analytics/admin/insights", { params });
    return res.data;
  },

  getExecutiveKPIs: async (): Promise<ExecutiveKPIs> => {
    const res = await apiClient.get("/analytics/executive");
    return res.data;
  },

  getPredictions: async (): Promise<PredictiveAnalytics> => {
    const res = await apiClient.get("/analytics/predictions");
    return res.data;
  },

  getInsights: async (insightType?: string): Promise<AIInsightsResponse> => {
    const params = insightType ? { insight_type: insightType } : {};
    const res = await apiClient.get("/analytics/insights", { params });
    return res.data;
  },

  getReports: async (): Promise<ReportListResponse> => {
    const res = await apiClient.get("/analytics/reports");
    return res.data;
  },

  createReport: async (data: ReportCreateRequest): Promise<Report> => {
    const res = await apiClient.post("/analytics/reports", data);
    return res.data;
  },

  exportReport: async (reportType: string, format: string = "pdf"): Promise<ExportResponse> => {
    const res = await apiClient.post("/analytics/export", { report_type: reportType, format });
    return res.data;
  },

  getAlertRules: async (): Promise<AlertRule[]> => {
    const res = await apiClient.get("/analytics/alerts");
    return res.data;
  },

  createAlertRule: async (data: AlertRuleCreateRequest): Promise<AlertRule> => {
    const res = await apiClient.post("/analytics/alerts", data);
    return res.data;
  },

  getDashboardLayout: async (dashboardKey: string): Promise<DashboardLayout | null> => {
    const res = await apiClient.get("/analytics/dashboard-layout", { params: { dashboard_key: dashboardKey } });
    return res.data;
  },

  saveDashboardLayout: async (data: DashboardLayoutRequest): Promise<DashboardLayout> => {
    const res = await apiClient.post("/analytics/dashboard-layout", data);
    return res.data;
  },
};
