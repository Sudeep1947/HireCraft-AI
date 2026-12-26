"""Pydantic schemas for the Advanced AI Resume Matching & Explainability Engine."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class DimensionContribution(BaseModel):
    dimension: str
    label: str
    score: int
    weight: float
    contribution: float
    impact: Literal["positive", "neutral", "negative"] = "positive"
    evidence_snippet: str | None = None


class MatchExplanationDetail(BaseModel):
    model_config = {"protected_namespaces": ()}
    overall_score: int
    recommendation: str  # Strong Match, Potential Match, Partial Match, Low Match
    strength_level: str
    dimension_contributions: list[DimensionContribution]
    matched_required_skills: list[str]
    missing_required_skills: list[str]
    matched_preferred_skills: list[str]
    missing_preferred_skills: list[str]
    transferable_skills: list[dict[str, Any]]
    strengths: list[str]
    weaknesses: list[str]
    actionable_improvements: list[str]
    evidence_snippets: dict[str, str] = Field(default_factory=dict)
    model_version: str = "MatchingEngine-v2.5"
    evaluated_at: datetime = Field(default_factory=datetime.utcnow)


class CandidateMatchSummary(BaseModel):
    candidate_id: str
    candidate_name: str
    candidate_email: str
    overall_score: int
    recommendation: str
    required_skill_match_pct: float
    preferred_skill_match_pct: float
    experience_compatibility: int
    education_compatibility: int
    project_compatibility: int
    certification_compatibility: int
    matched_skills: list[str]
    missing_required_skills: list[str]
    transferable_skills_count: int
    explanation_summary: str


class JobRankedCandidatesResponse(BaseModel):
    job_id: str
    job_title: str
    total_evaluated: int
    candidates: list[CandidateMatchSummary]
    average_score: float
    scoring_weights: dict[str, float]


class CandidateJobRecommendation(BaseModel):
    job_id: str
    job_title: str
    company: str
    department: str | None = None
    location: str
    employment_type: str
    overall_match_score: int
    recommendation_tier: str  # Strong Match, Potential Match, Partial Match
    matched_skills: list[str]
    missing_skills: list[str]
    transferable_skills: list[str]
    why_recommended: str


class CandidateJobRecommendationsResponse(BaseModel):
    candidate_id: str
    total_recommendations: int
    recommendations: list[CandidateJobRecommendation]


class MatchingCompareRequest(BaseModel):
    job_id: str
    candidate_ids: list[str]


class CandidateComparisonItem(BaseModel):
    candidate_id: str
    candidate_name: str
    overall_score: int
    recommendation: str
    required_skills_matched: list[str]
    required_skills_missing: list[str]
    preferred_skills_matched: list[str]
    preferred_skills_missing: list[str]
    experience_years: float
    education_level: str
    projects_count: int
    certifications_count: int
    dimension_scores: dict[str, int]
    evidence: list[str]


class MatchingCompareResponse(BaseModel):
    job_id: str
    job_title: str
    candidates: list[CandidateComparisonItem]
    pairwise_analysis: list[dict[str, Any]] = Field(default_factory=list)


class MatchingSimulationRequest(BaseModel):
    job_id: str
    simulated_weights: dict[str, float] | None = None
    simulated_required_skills: list[str] | None = None
    simulated_preferred_skills: list[str] | None = None
    simulated_experience_required: str | None = None
    simulated_threshold: int | None = 60


class CandidateSimulationShift(BaseModel):
    candidate_id: str
    candidate_name: str
    baseline_score: int
    simulated_score: int
    score_delta: int
    baseline_rank: int
    simulated_rank: int
    rank_delta: int
    is_shortlisted: bool


class MatchingSimulationResponse(BaseModel):
    job_id: str
    job_title: str
    candidates_count: int
    avg_score_shift: float
    top_gainers: list[CandidateSimulationShift]
    top_decliners: list[CandidateSimulationShift]
    simulation_results: list[CandidateSimulationShift]
    note: str = "Simulation results are preview-only and did not modify database records."


class MatchingAnalyticsResponse(BaseModel):
    model_config = {"protected_namespaces": ()}
    organization_id: str | None
    total_resumes_processed: int
    total_jobs_evaluated: int
    average_compatibility_score: float
    score_distribution: dict[str, int]
    most_frequently_missing_skills: list[dict[str, Any]]
    most_common_candidate_skills: list[dict[str, Any]]
    model_performance: dict[str, Any]
