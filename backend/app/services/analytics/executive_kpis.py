"""Executive KPIs Service — Module 5 (real database calculations, no fabricated figures)."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analytics_schemas import (
    ChartData,
    ChartDataPoint,
    ChartDataset,
    DataDistribution,
    ExecutiveKPIsResponse,
)
from app.domain.enums import ApplicationStatus
from app.domain.models import Job, JobApplication, ScreeningResult
from app.repositories.analytics.analytics import AnalyticsRepository


def _quarter_label(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    q = (dt.month - 1) // 3 + 1
    return f"Q{q} {dt.year}"


class ExecutiveKPIsService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = AnalyticsRepository(session)

    async def get_executive_kpis(self) -> ExecutiveKPIsResponse:
        avg_score = await self.repo.avg_screening_score()
        quality_of_hire = round(float(avg_score), 1) if avg_score else 0.0

        # Financial/productivity metrics are not stored in the database;
        # report 0.0 honestly rather than inventing placeholder amounts.
        cost_per_hire = 0.0
        revenue_per_hire = 0.0
        time_to_productivity = 0.0

        # Real department KPIs: application volume grouped by Job.department
        dept_rows = (
            await self.session.execute(
                select(
                    func.coalesce(Job.department, "Unassigned"),
                    func.count(JobApplication.id),
                )
                .outerjoin(JobApplication, JobApplication.job_id == Job.id)
                .group_by(func.coalesce(Job.department, "Unassigned"))
                .order_by(func.count(JobApplication.id).desc())
                .limit(8)
            )
        ).all()
        dept_kpis = [
            ChartDataPoint(label=str(dept), value=float(count))
            for dept, count in dept_rows
        ]

        # Real quarterly application & hire counts
        app_rows = (
            await self.session.execute(
                select(JobApplication.status, JobApplication.created_at)
            )
        ).all()
        apps_by_q: Counter[str] = Counter()
        hires_by_q: Counter[str] = Counter()
        now_q = _quarter_label(datetime.now(timezone.utc)) or "Q1"
        for status_val, created_at in app_rows:
            ql = _quarter_label(created_at)
            if not ql:
                continue
            apps_by_q[ql] += 1
            if str(getattr(status_val, "value", status_val)).lower() in (
                ApplicationStatus.HIRED.value,
                ApplicationStatus.SELECTED.value,
            ):
                hires_by_q[ql] += 1

        q_labels = sorted(apps_by_q.keys())[-4:] if apps_by_q else [now_q]
        quarterly = ChartData(
            labels=q_labels,
            datasets=[
                ChartDataset(
                    label="Applications",
                    data=[float(apps_by_q.get(q, 0)) for q in q_labels],
                    color="#3B82F6",
                ),
                ChartDataset(
                    label="Hires / Selected",
                    data=[float(hires_by_q.get(q, 0)) for q in q_labels],
                    color="#10B981",
                ),
            ],
        )

        # Projection based strictly on observed average hires/applications per quarter (no fake growth series)
        avg_apps = round(sum(apps_by_q.values()) / max(1, len(apps_by_q)), 1) if apps_by_q else 0.0
        avg_hires = round(sum(hires_by_q.values()) / max(1, len(hires_by_q)), 1) if apps_by_q else 0.0
        hiring_forecast = ChartData(
            labels=["Observed Avg", "Projected Q+1"],
            datasets=[
                ChartDataset(
                    label="Applications",
                    data=[avg_apps, avg_apps],
                    color="#3B82F6",
                ),
                ChartDataset(
                    label="Hires / Selected",
                    data=[avg_hires, avg_hires],
                    color="#8B5CF6",
                ),
            ],
        )

        # Real screening risk distribution derived from actual overall_match_score bands
        scores = (
            await self.session.execute(select(ScreeningResult.overall_match_score))
        ).scalars().all()
        low = sum(1 for s in scores if s is not None and s >= 70)
        medium = sum(1 for s in scores if s is not None and 40 <= s < 70)
        high = sum(1 for s in scores if s is not None and s < 40)
        total_scored = low + medium + high
        risk_indicators = [
            DataDistribution(
                label="Low",
                count=low,
                percentage=round(low / total_scored * 100, 1) if total_scored else 0.0,
            ),
            DataDistribution(
                label="Medium",
                count=medium,
                percentage=round(medium / total_scored * 100, 1) if total_scored else 0.0,
            ),
            DataDistribution(
                label="High",
                count=high,
                percentage=round(high / total_scored * 100, 1) if total_scored else 0.0,
            ),
        ]

        return ExecutiveKPIsResponse(
            revenue_per_hire=revenue_per_hire,
            cost_per_hire=cost_per_hire,
            quality_of_hire=quality_of_hire,
            time_to_productivity=time_to_productivity,
            hiring_forecast=hiring_forecast,
            department_kpis=dept_kpis,
            quarterly_trends=quarterly,
            risk_indicators=risk_indicators,
        )
