"""HR Analytics & Insights Service — Real database calculations."""

from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analytics_schemas import (
    ChartData,
    ChartDataPoint,
    ChartDataset,
    DataDistribution,
    HRAnalyticsResponse,
    HRInsightsResponse,
    StatusBreakdown,
)
from app.repositories.analytics.analytics import AnalyticsRepository


class HRAnalyticsService:
    def __init__(self, session: AsyncSession) -> None:
        self.repo = AnalyticsRepository(session)
        self._s = session

    async def get_hr_analytics(self, org_id: uuid.UUID | None = None) -> HRAnalyticsResponse:
        data = await self.repo.get_hr_analytics_data(org_id=org_id)

        department_distribution = [
            DataDistribution(label=d["label"], count=d["count"], percentage=d["percentage"])
            for d in data["department_distribution"]
        ]

        gender_distribution = [
            DataDistribution(label=g["label"], count=g["count"], percentage=g["percentage"])
            for g in data["gender_distribution"]
        ]

        hiring_funnel = [
            StatusBreakdown(status=f["status"], count=f["count"], percentage=f["percentage"])
            for f in data["hiring_funnel"]
        ]

        doc_breakdown = [
            StatusBreakdown(status=d["status"], count=d["count"], percentage=d["percentage"])
            for d in data["document_verification_progress"]
        ]

        doc_status_dist = [
            DataDistribution(label=d["status"], count=d["count"], percentage=d["percentage"])
            for d in data["document_verification_progress"]
        ]

        headcount_trend = ChartData(
            labels=["Current Quarter"],
            datasets=[
                ChartDataset(
                    label="Headcount",
                    data=[float(data["total_headcount"])],
                    color="#8B5CF6",
                )
            ],
        )

        hr_interview_outcomes = ChartData(
            labels=["Completed", "Scheduled"],
            datasets=[
                ChartDataset(
                    label="Interviews",
                    data=[float(data["hr_interviews_completed"]), float(data["hr_interviews_scheduled"])],
                    color="#2563EB",
                )
            ],
        )

        offer_acceptance_trend = ChartData(
            labels=["Generated", "Accepted", "Pending"],
            datasets=[
                ChartDataset(
                    label="Offers",
                    data=[
                        float(data["offers_generated"]),
                        float(data["offers_accepted"]),
                        float(data["offers_pending"]),
                    ],
                    color="#10B981",
                )
            ],
        )

        onboarding_chart = ChartData(
            labels=["Completed", "In Progress"],
            datasets=[
                ChartDataset(
                    label="Tasks",
                    data=[
                        float(data["onboarding_completion_rate"]),
                        max(0.0, 100.0 - float(data["onboarding_completion_rate"])),
                    ],
                    color="#F59E0B",
                )
            ],
        )

        return HRAnalyticsResponse(
            total_headcount=data["total_headcount"],
            open_positions=data["open_positions"],
            avg_time_to_hire=data["avg_time_to_hire"],
            acceptance_rate=data["acceptance_rate"],
            diversity_index=data["diversity_index"],
            turnover_rate=data["turnover_rate"],
            headcount_trend=headcount_trend,
            department_distribution=department_distribution,
            gender_distribution=gender_distribution,
            hiring_funnel=hiring_funnel,
            recruiter_performance=[
                ChartDataPoint(label="Completed Interviews", value=float(data["hr_interviews_completed"])),
                ChartDataPoint(label="Accepted Offers", value=float(data["offers_accepted"])),
            ],
            candidates_awaiting_hr_interview=data["candidates_awaiting_hr_interview"],
            hr_interviews_scheduled=data["hr_interviews_scheduled"],
            hr_interviews_completed=data["hr_interviews_completed"],
            candidates_hired=data["candidates_hired"],
            candidates_rejected=data["candidates_rejected"],
            offers_generated=data["offers_generated"],
            offers_accepted=data["offers_accepted"],
            offers_pending=data["offers_pending"],
            document_verification_progress=doc_breakdown,
            pending_mandatory_documents=data["pending_mandatory_documents"],
            employees_created=data["employees_created"],
            onboarding_completion_rate=data["onboarding_completion_rate"],
            avg_hr_turnaround_days=data["avg_hr_turnaround_days"],
            hr_interview_outcomes_chart=hr_interview_outcomes,
            hiring_decision_distribution_chart=hiring_funnel,
            offer_acceptance_trends_chart=offer_acceptance_trend,
            document_status_chart=doc_status_dist,
            onboarding_progress_chart=onboarding_chart,
        )

    async def get_hr_insights(self, org_id: uuid.UUID | None = None) -> HRInsightsResponse:
        data = await self.repo.get_hr_insights_data(org_id=org_id)

        return HRInsightsResponse(
            hr_interview_conversion_rate=data["hr_interview_conversion_rate"],
            reasons_for_hiring_delays=data["reasons_for_hiring_delays"],
            document_verification_bottlenecks=data["document_verification_bottlenecks"],
            offer_acceptance_trends=data["offer_acceptance_trends"],
            onboarding_completion_gaps=data["onboarding_completion_gaps"],
            avg_time_interview_to_decision_days=data["avg_time_interview_to_decision_days"],
            recruitment_to_hr_conversion_rate=data["recruitment_to_hr_conversion_rate"],
            suggested_actions=data["suggested_actions"],
        )
