import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { GlobalSearchBar } from "./GlobalSearchBar";
import { searchApi } from "../../api/search";

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "u123",
      full_name: "Pankaja",
      email: "recruiter@hirecraft.ai",
      roles: ["recruiter"],
    },
    logout: vi.fn(),
  }),
}));

vi.mock("../../api/search", () => ({
  searchApi: {
    globalSearch: vi.fn(),
  },
}));

describe("GlobalSearchBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders with role-appropriate placeholder for recruiter", () => {
    render(
      <BrowserRouter>
        <GlobalSearchBar />
      </BrowserRouter>
    );

    const input = screen.getByTestId("global-search-input");
    expect(input).toBeDefined();
    expect(input.getAttribute("placeholder")).toBe("Search candidates, skills, jobs...");
  });

  it("triggers debounced search and displays categorized results", async () => {
    vi.mocked(searchApi.globalSearch).mockResolvedValueOnce({
      query: "python",
      total_results: 2,
      categories: ["JOBS", "CANDIDATES"],
      results: {
        JOBS: [
          {
            id: "j1",
            title: "Python Developer",
            subtitle: "TechCorp • Remote",
            category: "JOBS",
            url: "/recruiter/jobs/j1",
          },
        ],
        CANDIDATES: [
          {
            id: "c1",
            title: "Gagan B",
            subtitle: "DevOps Engineer • Bangalore",
            category: "CANDIDATES",
            url: "/recruiter/top-candidates?candidateId=c1",
          },
        ],
      },
    });

    render(
      <BrowserRouter>
        <GlobalSearchBar />
      </BrowserRouter>
    );

    const input = screen.getByTestId("global-search-input");
    fireEvent.change(input, { target: { value: "python" } });

    await waitFor(() => {
      expect(searchApi.globalSearch).toHaveBeenCalledWith("python", 5, expect.any(AbortSignal));
    });

    await waitFor(() => {
      expect(screen.getByText("Python Developer")).toBeDefined();
      expect(screen.getByText("Gagan B")).toBeDefined();
      expect(screen.getByText("JOBS")).toBeDefined();
      expect(screen.getByText("CANDIDATES")).toBeDefined();
    });
  });

  it("renders empty state when no results match", async () => {
    vi.mocked(searchApi.globalSearch).mockResolvedValueOnce({
      query: "xyznonexistent",
      total_results: 0,
      categories: [],
      results: {},
    });

    render(
      <BrowserRouter>
        <GlobalSearchBar />
      </BrowserRouter>
    );

    const input = screen.getByTestId("global-search-input");
    fireEvent.change(input, { target: { value: "xyznonexistent" } });

    await waitFor(() => {
      expect(screen.getByText("No matching records found")).toBeDefined();
    });
  });

  it("clears query on clear button click", async () => {
    render(
      <BrowserRouter>
        <GlobalSearchBar />
      </BrowserRouter>
    );

    const input = screen.getByTestId("global-search-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "developer" } });
    expect(input.value).toBe("developer");

    const clearBtn = screen.getByLabelText("Clear search");
    fireEvent.click(clearBtn);

    expect(input.value).toBe("");
  });
});
