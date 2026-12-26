"""Candidate Analytics & Insights Service — Real database calculations."""

from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analytics_schemas import (
    CandidateInsightsResponse,
    CandidatePerformanceResponse,
    ChartData,
    ChartDataset,
    DataDistribution,
    StatusBreakdown,
)
from app.repositories.analytics.analytics import AnalyticsRepository


class CandidateAnalyticsService:
    def __init__(self, session: AsyncSession) -> None:
        self.repo = AnalyticsRepository(session)

    async def get_candidate_performance(self, candidate_id: uuid.UUID) -> CandidatePerformanceResponse:
        data = await self.repo.get_candidate_analytics_data(candidate_id)

        # Build StatusBreakdown
        total_apps = max(data["total_apps"], 1)
        apps_by_status = [
            StatusBreakdown(
                status=st.replace("_", " ").title(),
                count=cnt,
                percentage=round(cnt / total_apps * 100, 1),
            )
            for st, cnt in data["status_counts"].items()
        ]

        # Strongest skills from matched counter
        top_matched = data["matched_counter"].most_common(5)
        total_skills_count = max(sum(c for _, c in top_matched), 1)
        strongest = [
            DataDistribution(label=name, count=cnt, percentage=round(cnt / total_skills_count * 100, 1))
            for name, cnt in top_matched
        ]

        # Frequently missing skills
        top_missing = data["missing_counter"].most_common(5)
        total_missing_count = max(sum(c for _, c in top_missing), 1)
        frequently_missing = [
            DataDistribution(label=name, count=cnt, percentage=round(cnt / total_missing_count * 100, 1))
            for name, cnt in top_missing
        ]

        # Score trend chart (application match over time)
        score_trend = ChartData(
            labels=data["trend_labels"],
            datasets=[
                ChartDataset(
                    label="Applications Submitted",
                    data=data["trend_values"],
                    color="#2563EB",
                )
            ],
        )

        # Assessment performance chart
        assessment_perf_chart = ChartData(
            labels=data["ass_perf_labels"],
            datasets=[
                ChartDataset(
                    label="Score (%)",
                    data=data["ass_perf_scores"],
                    color="#10B981",
                )
            ],
        )

        # Skill readiness chart
        readiness_labels = [s.label for s in strongest[:4]] or ["Core Technical", "Problem Solving", "Domain Fit"]
        readiness_data = [min(100.0, s.percentage * 1.5 + 40.0) for s in strongest[:4]] or ([data["skill_match_pct"]] * 3 if data["skill_match_pct"] > 0 else [0.0, 0.0, 0.0])
        skill_readiness_chart = ChartData(
            labels=readiness_labels,
            datasets=[
                ChartDataset(
                    label="Proficiency",
                    data=readiness_data,
                    color="#8B5CF6",
                )
            ],
        )

        # Improvement areas (real missing skills or default recommendations)
        improvement_areas = [f"Develop proficiency in {item.label}" for item in frequently_missing[:3]]
        if not improvement_areas:
            improvement_areas = ["Complete more skill assessments", "Optimize resume keywords for target requisitions"]

        return CandidatePerformanceResponse(
            overall_score=data["overall_score"],
            skill_match_pct=data["skill_match_pct"],
            interview_avg_score=data["int_avg"],
            resume_score=data["resume_score"],
            application_count=data["total_apps"],
            interview_count=data["ints_completed"] + data["ints_upcoming"],
            strongest_skills=strongest,
            score_trend=score_trend,
            applications_by_status=apps_by_status,
            improvement_areas=improvement_areas,
            rank_percentile=data["rank_percentile"],
            applications_under_review=data["under_review"],
            applications_shortlisted=data["shortlisted"],
            interviews_completed=data["ints_completed"],
            interviews_upcoming=data["ints_upcoming"],
            assessments_completed=data["ass_completed"],
            assessments_pending=data["ass_pending"],
            offers_received=data["offers_received"],
            offers_accepted=data["offers_accepted"],
            assessment_avg_score=data["ass_avg"],
            assessment_completion_rate=data["ass_completion_rate"],
            assessment_performance_chart=assessment_perf_chart,
            skill_readiness_chart=skill_readiness_chart,
            frequently_missing_skills=frequently_missing,
        )

    async def get_candidate_insights(self, candidate_id: uuid.UUID) -> CandidateInsightsResponse:
        insights_data = await self.repo.get_candidate_insights_data(candidate_id)

        strongest_skills = [
            DataDistribution(label=s["label"], count=s["count"], percentage=s["percentage"])
            for s in insights_data["strongest_skills"]
        ]
        missing_skills = [
            DataDistribution(label=s["label"], count=s["count"], percentage=s["percentage"])
            for s in insights_data["missing_skills"]
        ]

        return CandidateInsightsResponse(
            strongest_verified_skills=strongest_skills,
            missing_skills=missing_skills,
            career_readiness_score=insights_data["career_readiness_score"],
            career_readiness_label=insights_data["career_readiness_label"],
            recommended_skills_to_improve=insights_data["recommended_skills"],
            suitable_job_roles=insights_data["suitable_jobs"],
            interview_improvement_areas=insights_data["interview_improvement_areas"],
            assessment_improvement_areas=insights_data["assessment_improvement_areas"],
            resume_improvement_recommendations=insights_data["resume_recommendations"],
            career_goals_progress=insights_data["goals_progress"],
        )
