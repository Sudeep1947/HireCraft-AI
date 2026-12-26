import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";

import { CandidateExplainability } from "./CandidateExplainability";
import * as screeningApi from "../../api/screening";
import type { CandidateExplanation } from "../../types/screening";

vi.mock("../../api/screening", () => ({
  getMyExplanation: vi.fn(),
}));

vi.mock("../../api/jobs", () => ({
  candidateJobApi: {
    getMyApplications: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("../../contexts/ToastContext", () => ({
  useToast: () => ({
    addToast: vi.fn(),
  }),
}));

const mockGetMyExplanation = vi.mocked(screeningApi.getMyExplanation);

const sampleExplanation: CandidateExplanation = {
  candidate_id: "cand-1",
  candidate_name: "Gagan B",
  job_id: "job-1",
  job_title: "Cloud Architect",
  overall_score: 84,
  recommendation: "strongly_recommend",
  strength_level: "strong",
  confidence: {
    score: 85,
    level: "very_high",
    description: "High Data Confidence (85%): Analysis grounded in verified resume parsing and requirement coverage.",
    data_completeness_pct: 85.7,
    data_points_available: 6,
    data_points_max: 7,
  },
  reasoning_summary:
    "This candidate is a strong match (84%) for the Cloud Architect role. Key strengths include technical skills (88%) and verified experience (85%). Successfully matched 6 verified core skills. Recommendation: Strongly Recommended.",
  matched_skills: ["AWS", "Docker", "Kubernetes", "Python", "Linux", "Microservices"],
  missing_skills: ["Terraform", "CI/CD"],
  partially_matched_skills: ["Docker -> Kubernetes", "PostgreSQL -> Cloud Databases"],
  transferable_skills: ["Docker -> Kubernetes", "PostgreSQL -> Cloud Databases"],
  experience_years: 5.2,
  required_experience_years: 5.0,
  education_degree: "B.Tech Computer Science",
  required_education: "Bachelor's Degree",
  feature_importance: [
    {
      category: "technical_skills",
      label: "Technical Skills",
      score: 88,
      weight: 0.30,
      contribution_pct: 31.2,
      impact: "positive",
      impact_description: "Strong alignment with required technical stack",
    },
    {
      category: "experience",
      label: "Experience",
      score: 85,
      weight: 0.20,
      contribution_pct: 20.1,
      impact: "positive",
      impact_description: "Experience level meets or exceeds role requirements",
    },
    {
      category: "education",
      label: "Education",
      score: 80,
      weight: 0.15,
      contribution_pct: 14.2,
      impact: "positive",
      impact_description: "Educational background aligns well with requirements",
    },
  ],
  positive_factors: [
    {
      category: "Technical Skills",
      score: 88,
      contribution_pct: 31.2,
      reason: "High competency in cloud architecture, containers, and backend services.",
    },
    {
      category: "Matched Core Skills",
      score: 88,
      contribution_pct: 0,
      reason: "Demonstrated verified alignment across 6 core requirements: AWS, Docker, Kubernetes, Python, Linux, Microservices",
    },
  ],
  negative_factors: [
    {
      category: "Target Skill Gaps",
      score: 40,
      contribution_pct: 0,
      reason: "Role requirements specify 2 unverified skills: Terraform, CI/CD. Developing these provides the fastest match increase.",
    },
  ],
  improvement_suggestions: {
    skill_improvements: [
      {
        skill: "Terraform / IaC",
        priority: "high",
        reason: "Prerequisite for Cloud Architect; mastering this directly elevates application rank.",
        estimated_time: "2-3 weeks",
      },
    ],
    certification_recommendations: [
      {
        area: "Cloud Architecture",
        suggestion: "AWS Certified Solutions Architect – Professional",
        priority: "high",
      },
    ],
    project_suggestions: [
      "Build and document a multi-tier cloud infrastructure project with automated Terraform provisioning.",
    ],
    resume_improvements: [
      "Quantify technical contributions using measurable business metrics.",
    ],
    interview_preparation: [
      "Prepare architectural trade-off rationales tailored to the Cloud Architect role.",
    ],
    learning_roadmap: [
      {
        step: 1,
        title: "Master Terraform / IaC",
        description: "Prerequisite for Cloud Architect; mastering this directly elevates application rank.",
        duration: "2-3 weeks",
        resource_type: "Interactive Hands-on Lab",
        status: "in_progress",
      },
      {
        step: 2,
        title: "Pursue AWS Certified Solutions Architect – Professional",
        description: "Validates Cloud Architecture competency for competitive advantage.",
        duration: "4-6 weeks",
        resource_type: "Official Certification Track",
        status: "not_started",
      },
    ],
  },
  strengths: ["Technical Skills", "Matched Core Skills"],
  weaknesses: ["Target Skill Gaps"],
  shap_available: true,
  lime_available: false,
};

describe("CandidateExplainability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading skeleton and then full explanation dashboard", async () => {
    mockGetMyExplanation.mockResolvedValue(sampleExplanation);

    render(
      <BrowserRouter>
        <CandidateExplainability />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("My AI Explanation")).toBeInTheDocument();
    });

    // Check header and classification
    expect(screen.getByText("Strong Match")).toBeInTheDocument();
    expect(screen.getByText("Cloud Architect")).toBeInTheDocument();

    // Check stat boxes
    expect(screen.getByText("Overall Match")).toBeInTheDocument();
    expect(screen.getByText("84%")).toBeInTheDocument();
    expect(screen.getByText("Matched Skills")).toBeInTheDocument();
    expect(screen.getAllByText("6").length).toBeGreaterThan(0);
    expect(screen.getByText("Skill Gaps")).toBeInTheDocument();
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);

    // Check Data Confidence badge
    expect(screen.getByText(/Data Confidence: Very High \(85%\)/)).toBeInTheDocument();

    // Check AI assessment summary
    expect(
      screen.getByText(/This candidate is a strong match \(84%\) for the Cloud Architect role/)
    ).toBeInTheDocument();

    // Check feature importance
    expect(screen.getAllByText("Technical Skills").length).toBeGreaterThan(0);
    expect(screen.getByText("Weight: 30%")).toBeInTheDocument();

    // Check verified strengths and areas for improvement
    expect(screen.getByText("Verified Strengths")).toBeInTheDocument();
    expect(screen.getByText("Actionable Areas for Improvement")).toBeInTheDocument();
    expect(screen.getByText(/High competency in cloud architecture/)).toBeInTheDocument();
    expect(screen.getByText(/Role requirements specify 2 unverified skills/)).toBeInTheDocument();

    // Check recommendations
    expect(screen.getByText("Personalized AI Recommendations")).toBeInTheDocument();
    expect(screen.getByText("Terraform / IaC")).toBeInTheDocument();
    expect(screen.getByText("AWS Certified Solutions Architect – Professional")).toBeInTheDocument();

    // Check interactive learning roadmap
    expect(screen.getByText("Interactive Learning Roadmap")).toBeInTheDocument();
    expect(screen.getByText("Master Terraform / IaC")).toBeInTheDocument();
    const inProgressBtn = screen.getByText("In Progress");
    expect(inProgressBtn).toBeInTheDocument();

    // Toggle roadmap status
    fireEvent.click(inProgressBtn);
    expect(screen.getByText("✓ Completed")).toBeInTheDocument();
  }, 20000);

  it("renders empty state gracefully when no explanation is available", async () => {
    mockGetMyExplanation.mockRejectedValue(new Error("Not found"));

    render(
      <BrowserRouter>
        <CandidateExplainability />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("No AI explanation available yet")).toBeInTheDocument();
    });
  });
});
