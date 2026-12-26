import apiClient from "./client";

export interface CandidateDashboardData {
  total_applications: number;
  saved_jobs: number;
  resume_score: number;
  ats_score: number;
  profile_completion: number;
  recommended_jobs_count: number;
  recent_applications: Record<string, unknown>[];
  ai_suggestions: string[];
}

export interface RecruiterDashboardData {
  total_jobs: number;
  active_jobs: number;
  total_applications: number;
  candidates_screened: number;
  top_candidates: Record<string, unknown>[];
  interview_pipeline: Record<string, number>;
  hiring_status: Record<string, unknown>;
  recent_applications: Record<string, unknown>[];
}

export interface HRDashboardData {
  open_positions: number;
  total_candidates: number;
  total_recruiters: number;
  hiring_funnel: Record<string, number>;
  department_hiring: Record<string, unknown>[];
  recent_activity: Record<string, unknown>[];
  time_to_hire_avg: number;
  hiring_trends: Record<string, unknown>[];
}

export interface AdminDashboardData {
  total_users: number;
  active_users: number;
  total_candidates: number;
  total_recruiters: number;
  total_hr: number;
  total_admins: number;
  system_health: Record<string, unknown>;
  recent_logins: Record<string, unknown>[];
  user_growth: Record<string, unknown>[];
}

export interface AdminUserItem {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  is_verified: boolean;
  roles: string[];
  account_status?: string;
  organization_names?: string[];
  organization_ids?: string[];
  created_at: string;
  updated_at: string;
}

export interface AdminUserStats {
  total_users: number;
  active_users: number;
  pending_approval: number;
  suspended_users: number;
  role_breakdown: Record<string, number>;
}

export interface AdminUserPaginatedResponse {
  items: AdminUserItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  stats: AdminUserStats;
}

export interface AuditLogItem {
  id: string;
  user_id: string | null;
  user_name?: string | null;
  user_email?: string | null;
  action: string;
  action_label?: string | null;
  category?: string | null;
  resource_type: string | null;
  resource_id: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  success: boolean;
  created_at: string;
}

export interface AuditLogStats {
  total_events: number;
  auth_events: number;
  admin_events: number;
  user_activities: number;
  failed_events: number;
}

export interface AuditLogPaginatedResponse {
  items: AuditLogItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  stats: AuditLogStats;
}

export interface AdminUserDetails {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  is_verified: boolean;
  account_status: string;
  roles: string[];
  organizations: Array<{ id: string; name: string; role: string; status: string }>;
  applications_count: number;
  jobs_count: number;
  recent_activity: Array<{ id: string; action: string; resource_type: string | null; success: boolean; created_at: string }>;
  created_at: string | null;
  updated_at: string | null;
}

export interface DiagnosticsServiceCheck {
  status: string;
  latency_ms?: number;
  message?: string;
  details?: string;
  engine?: string;
  mode?: string;
  pii_redaction?: string;
}

export interface DiagnosticsResult {
  status: string;
  timestamp: string;
  latency_ms: number;
  services: Record<string, DiagnosticsServiceCheck>;
}

export const dashboardApi = {
  getCandidate: () =>
    apiClient.get<CandidateDashboardData>("/dashboard/candidate").then((r) => r.data),

  getRecruiter: () =>
    apiClient.get<RecruiterDashboardData>("/dashboard/recruiter").then((r) => r.data),

  getHR: () =>
    apiClient.get<HRDashboardData>("/dashboard/hr").then((r) => r.data),

  getAdmin: () =>
    apiClient.get<AdminDashboardData>("/dashboard/admin").then((r) => r.data),

  getAdminUsers: (page = 1, pageSize = 50) =>
    apiClient.get<AdminUserItem[]>("/dashboard/admin/users", { params: { page, page_size: pageSize, format: "list" } }).then((r) => r.data),

  getAdminUsersPaginated: (params?: {
    page?: number;
    page_size?: number;
    q?: string;
    role?: string;
    status?: string;
    organization_id?: string;
    sort_by?: string;
  }) =>
    apiClient.get<AdminUserPaginatedResponse>("/dashboard/admin/users", { params: { ...params, format: "paginated" } }).then((r) => r.data),

  getAdminUserDetail: (userId: string) =>
    apiClient.get<AdminUserDetails>(`/dashboard/admin/users/${userId}`).then((r) => r.data),

  updateAdminUserStatus: (userId: string, status: string, reason?: string) =>
    apiClient.patch<{ message: string; user_id: string; account_status: string; is_active: boolean }>(
      `/dashboard/admin/users/${userId}/status`,
      { status, reason }
    ).then((r) => r.data),

  updateAdminUser: (userId: string, data: { full_name?: string; email?: string; roles?: string[] }) =>
    apiClient.put<{ message: string; user_id: string }>(`/dashboard/admin/users/${userId}`, data).then((r) => r.data),

  getAdminAuditLogs: (page = 1, pageSize = 50) =>
    apiClient.get<AuditLogItem[]>("/dashboard/admin/audit-logs", { params: { page, page_size: pageSize, format: "list" } }).then((r) => r.data),

  getAdminAuditLogsPaginated: (params?: {
    page?: number;
    page_size?: number;
    q?: string;
    category?: string;
    action?: string;
    user_id?: string;
    resource_type?: string;
    success?: boolean;
    include_token_refresh?: boolean;
    date_range?: string;
  }) =>
    apiClient.get<AuditLogPaginatedResponse>("/dashboard/admin/audit-logs", { params: { ...params, format: "paginated" } }).then((r) => r.data),

  downloadAuditLogsCsvUrl: (params?: { category?: string; include_token_refresh?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.category) q.set("category", params.category);
    if (params?.include_token_refresh) q.set("include_token_refresh", "true");
    return `/dashboard/admin/audit-logs/export?${q.toString()}`;
  },

  runAdminDiagnostics: () =>
    apiClient.post<DiagnosticsResult>("/dashboard/admin/run-diagnostics").then((r) => r.data),

  getAdminStats: () =>
    apiClient.get<Record<string, number>>("/dashboard/admin/stats").then((r) => r.data),
};
