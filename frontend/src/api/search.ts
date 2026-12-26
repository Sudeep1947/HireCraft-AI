import apiClient from "./client";
import type { GlobalSearchResponse } from "../types/search";

export const searchApi = {
  async globalSearch(query: string, limit: number = 5, signal?: AbortSignal): Promise<GlobalSearchResponse> {
    const response = await apiClient.get<GlobalSearchResponse>("/search", {
      params: { q: query, limit },
      signal,
    });
    return response.data;
  },
};
