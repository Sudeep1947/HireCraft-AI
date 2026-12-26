import apiClient from "./client";

export interface AccessRequest {
  id: string;
  full_name: string;
  email: string;
  organization_id: string;
  organization_name: string;
  requested_role: string | null;
  status: string;
  email_verified_at: string | null;
  approved_role: string | null;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_user_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccessRequestStats {
  total: number;
  needs_review: number;
  approved: number;
  rejected: number;
  activated: number;
}

export interface AccessRequestListResponse {
  requests: AccessRequest[];
  total: number;
  stats: AccessRequestStats;
}

export interface AccessRequestFilterParams {
  status?: string;
  role?: string;
  search?: string;
  organization_id?: string;
  sort?: "newest" | "oldest";
  offset?: number;
  limit?: number;
}

export interface AccessRequestActionResponse {
  status: string;
  message: string;
  request_id: string;
}

export interface AccessRequestBulkActionResponse {
  status: string;
  message: string;
  processed_count: number;
  failed_count: number;
}

export const accessRequestsApi = {
  list: async (params: AccessRequestFilterParams = {}): Promise<AccessRequestListResponse> => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.role) query.set("role", params.role);
    if (params.search) query.set("search", params.search);
    if (params.organization_id) query.set("organization_id", params.organization_id);
    if (params.sort) query.set("sort", params.sort);
    if (params.offset !== undefined) query.set("offset", String(params.offset));
    if (params.limit !== undefined) query.set("limit", String(params.limit));

    const response = await apiClient.get<AccessRequestListResponse>(`/access-requests?${query.toString()}`);
    return response.data;
  },

  getStats: async (): Promise<AccessRequestStats> => {
    const response = await apiClient.get<AccessRequestStats>("/access-requests/stats");
    return response.data;
  },

  getById: async (requestId: string): Promise<AccessRequest> => {
    const response = await apiClient.get<AccessRequest>(`/access-requests/${requestId}`);
    return response.data;
  },

  approve: async (requestId: string, approvedRole: "hr_manager" | "recruiter"): Promise<AccessRequestActionResponse> => {
    const response = await apiClient.post<AccessRequestActionResponse>(`/access-requests/${requestId}/approve`, {
      approved_role: approvedRole,
    });
    return response.data;
  },

  reject: async (requestId: string, reason?: string): Promise<AccessRequestActionResponse> => {
    const response = await apiClient.post<AccessRequestActionResponse>(`/access-requests/${requestId}/reject`, {
      reason,
    });
    return response.data;
  },

  bulkApprove: async (requestIds: string[], approvedRole: "hr_manager" | "recruiter"): Promise<AccessRequestBulkActionResponse> => {
    const response = await apiClient.post<AccessRequestBulkActionResponse>("/access-requests/bulk-approve", {
      request_ids: requestIds,
      approved_role: approvedRole,
    });
    return response.data;
  },

  bulkReject: async (requestIds: string[], reason?: string): Promise<AccessRequestBulkActionResponse> => {
    const response = await apiClient.post<AccessRequestBulkActionResponse>("/access-requests/bulk-reject", {
      request_ids: requestIds,
      reason,
    });
    return response.data;
  },
};
