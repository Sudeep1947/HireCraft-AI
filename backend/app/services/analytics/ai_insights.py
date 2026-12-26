"""AI Insights Service — Module 7 (real database metrics, rule-based summaries)."""

from __future__ import annotations

from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analytics_models import AnalyticsInsight
from app.domain.analytics_schemas import (
    AIInsightItem,
    AIInsightsResponse,
    DataDistribution,
)
from app.domain.enums import ResumeStatus
from app.domain.models import Resume
from app.repositories.analytics.analytics import AnalyticsRepository


class AIInsightsService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = AnalyticsRepository(session)

    async def get_insights(self, insight_type: str | None = None) -> AIInsightsResponse:
        db_insights = await self.repo.list_insights(insight_type=insight_type)

        if not db_insights:
            db_insights = await self._generate_rule_based_insights()

        items = [
            AIInsightItem(
                id=i.id,
                insight_type=i.insight_type,
                title=i.title,
                summary=i.summary,
                data_payload=i.data_payload,
                priority=i.priority,
                created_at=i.created_at,
            )
            for i in db_insights
        ]

        cat_counts = Counter(item.insight_type for item in items)
        total = len(items)
        categories = [
            DataDistribution(
                label=label,
                count=count,
                percentage=round(count / total * 100, 1) if total else 0.0,
            )
            for label, count in cat_counts.items()
        ]

        return AIInsightsResponse(
            insights=items,
            total=total,
            categories=categories,
        )

    async def _generate_rule_based_insights(self) -> list:
        total_jobs = await self.repo.count_jobs("published")
        total_apps = await self.repo.count_applications()
        avg_score = await self.repo.avg_screening_score()
        total_interviews = await self.repo.count_interviews()
        completed_interviews = await self.repo.count_interviews("completed")
        completion_rate = (
            round(completed_interviews / total_interviews * 100, 1)
            if total_interviews > 0
            else 0.0
        )

        total_resumes = (
            await self.session.execute(select(func.count()).select_from(Resume))
        ).scalar_one() or 0
        parsed_resumes = (
            await self.session.execute(
                select(func.count())
                .select_from(Resume)
                .where(Resume.status == ResumeStatus.PARSED.value)
            )
        ).scalar_one() or 0
        parse_success_rate = (
            round(parsed_resumes / total_resumes * 100, 1)
            if total_resumes > 0
            else 0.0
        )

        insight_data = [
            {
                "insight_type": "hiring_demand",
                "title": "Active Open Positions",
                "summary": f"There are currently {total_jobs} published job opening(s) in the database.",
                "priority": 8,
                "data_payload": {"active_jobs": total_jobs},
            },
            {
                "insight_type": "candidate_success",
                "title": "Observed Screening Match Score",
                "summary": (
                    f"Average observed screening match score is {round(float(avg_score), 1)}%."
                    if avg_score
                    else "No screening scores have been recorded yet."
                ),
                "priority": 7,
                "data_payload": {"avg_score": round(float(avg_score or 0.0), 1)},
            },
            {
                "insight_type": "bottleneck",
                "title": "Application Pipeline Volume",
                "summary": f"{total_apps} total application(s) are currently recorded across jobs.",
                "priority": 9,
                "data_payload": {"total_applications": total_apps},
            },
            {
                "insight_type": "performance",
                "title": "Interview Completion Rate",
                "summary": (
                    f"{completed_interviews} of {total_interviews} interview(s) completed ({completion_rate}%)."
                    if total_interviews > 0
                    else "No interviews have been scheduled yet."
                ),
                "priority": 5,
                "data_payload": {
                    "completed": completed_interviews,
                    "total": total_interviews,
                    "completion_rate": completion_rate,
                },
            },
            {
                "insight_type": "performance",
                "title": "Resume Parse Success Rate",
                "summary": (
                    f"{parsed_resumes} of {total_resumes} uploaded resume(s) parsed successfully ({parse_success_rate}%)."
                    if total_resumes > 0
                    else "No resumes have been uploaded yet."
                ),
                "priority": 3,
                "data_payload": {
                    "parsed": parsed_resumes,
                    "total": total_resumes,
                    "parse_success_rate": parse_success_rate,
                },
            },
        ]

        created = []
        for data in insight_data:
            insight = AnalyticsInsight(
                **data,
                is_active=True,
                target_roles=["admin", "hr", "recruiter"],
            )
            self.session.add(insight)
            created.append(insight)

        await self.session.flush()
        return created
