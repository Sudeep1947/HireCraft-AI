export interface SearchResultItem {
  id: string;
  title: string;
  subtitle?: string | null;
  category: string;
  url: string;
  metadata?: Record<string, any>;
}

export interface GlobalSearchResponse {
  query: string;
  total_results: number;
  categories: string[];
  results: Record<string, SearchResultItem[]>;
}
