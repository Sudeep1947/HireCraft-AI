"""Recruiter Analytics & Insights Service — Real database calculations."""

from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analytics_schemas import (
    ChartData,
    ChartDataset,
    ChartDataPoint,
    DataDistribution,
    RecruiterAnalyticsResponse,
    RecruiterInsightsResponse,
    StatusBreakdown,
)
from app.repositories.analytics.analytics import AnalyticsRepository


class RecruiterAnalyticsService:
    def __init__(self, session: AsyncSession) -> None:
        self.repo = AnalyticsRepository(session)

    async def get_recruiter_analytics(
        self,
        recruiter_id: uuid.UUID | None = None,
        org_id: uuid.UUID | None = None,
    ) -> RecruiterAnalyticsResponse:
        data = await self.repo.get_recruiter_analytics_data(org_id=org_id, recruiter_id=recruiter_id)

        jobs_by_status = [
            StatusBreakdown(status=s["status"].replace("_", " ").title(), count=s["count"], percentage=s["percentage"])
            for s in data["jobs_by_status"]
        ]

        top_jobs = [
            ChartDataPoint(label=j["label"], value=j["value"])
            for j in data["top_jobs"]
        ]

        source_effectiveness = [
            DataDistribution(label=s["label"], count=s["count"], percentage=s["percentage"])
            for s in data["source_effectiveness"]
        ]

        pipeline_velocity = [
            ChartDataPoint(label=p["label"], value=p["value"], color=p.get("color"))
            for p in data["pipeline_velocity"]
        ]

        hiring_funnel = [
            StatusBreakdown(status=f["status"], count=f["count"], percentage=f["percentage"])
            for f in data["hiring_funnel"]
        ]

        applicants_trend = ChartData(
            labels=data["applicants_trend_labels"],
            datasets=[
                ChartDataset(
                    label="Applications",
                    data=data["applicants_trend_values"],
                    color="#10B981",
                )
            ],
        )

        interview_to_hire_trend = ChartData(
            labels=["Screened", "Shortlisted", "Interviewed", "Advanced to HR", "Hired"],
            datasets=[
                ChartDataset(
                    label="Conversion Count",
                    data=[
                        float(data["candidates_screened"]),
                        float(data["candidates_shortlisted"]),
                        float(data["interviews_completed"]),
                        float(data["candidates_advanced_to_hr"]),
                        float(data["candidates_hired"]),
                    ],
                    color="#2563EB",
                )
            ],
        )

        return RecruiterAnalyticsResponse(
            total_jobs=data["total_jobs"],
            active_jobs=data["active_jobs"],
            total_applicants=data["total_applicants"],
            avg_time_to_fill=data["avg_time_to_fill"],
            avg_time_to_screen=data["avg_time_to_screen"],
            hire_rate=data["hire_rate"],
            jobs_by_status=jobs_by_status,
            applicants_trend=applicants_trend,
            top_jobs=top_jobs,
            source_effectiveness=source_effectiveness,
            pipeline_velocity=pipeline_velocity,
            candidates_screened=data["candidates_screened"],
            candidates_shortlisted=data["candidates_shortlisted"],
            interviews_scheduled=data["interviews_scheduled"],
            interviews_completed=data["interviews_completed"],
            candidates_advanced_to_hr=data["candidates_advanced_to_hr"],
            offers_generated=data["offers_generated"],
            offers_accepted=data["offers_accepted"],
            candidates_hired=data["candidates_hired"],
            candidates_rejected=data["candidates_rejected"],
            hiring_conversion_rate=data["hiring_conversion_rate"],
            applications_by_job=top_jobs,
            hiring_funnel=hiring_funnel,
            interview_to_hire_trend=interview_to_hire_trend,
        )

    async def get_recruiter_insights(
        self,
        recruiter_id: uuid.UUID | None = None,
        org_id: uuid.UUID | None = None,
    ) -> RecruiterInsightsResponse:
        data = await self.repo.get_recruiter_insights_data(org_id=org_id, recruiter_id=recruiter_id)

        skill_availability = [
            DataDistribution(label=s["label"], count=s["count"], percentage=s["percentage"])
            for s in data["candidate_skill_availability"]
        ]

        most_missing = [
            DataDistribution(label=s["label"], count=s["count"], percentage=s["percentage"])
            for s in data["most_frequently_missing_skills"]
        ]

        avg_time_per_stage = [
            ChartDataPoint(label=p["label"], value=p["value"], color=p.get("color"))
            for p in data["avg_time_spent_per_stage"]
        ]

        return RecruiterInsightsResponse(
            jobs_attracting_most_qualified=data["jobs_attracting_most_qualified"],
            jobs_with_low_applications=data["jobs_with_low_applications"],
            recruitment_bottlenecks=data["recruitment_bottlenecks"],
            interview_conversion_trends=data["interview_conversion_trends"],
            candidate_skill_availability=skill_availability,
            most_frequently_missing_skills=most_missing,
            avg_time_spent_per_stage=avg_time_per_stage,
            recruitment_source_performance=data["recruitment_source_performance"],
            strategic_recommendations=data["strategic_recommendations"],
        )
