"""Predictive Analytics Service — Module 6 (grounded in observed database records)."""

from __future__ import annotations

from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analytics_schemas import (
    ChartData,
    ChartDataPoint,
    ChartDataset,
    DataDistribution,
    PredictiveAnalyticsResponse,
)
from app.domain.models import Job, JobApplication, ScreeningResult
from app.repositories.analytics.analytics import AnalyticsRepository


class PredictiveAnalyticsService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = AnalyticsRepository(session)

    async def get_predictions(self) -> PredictiveAnalyticsResponse:
        total_jobs = await self.repo.count_jobs("published")
        total_apps = await self.repo.count_applications()

        # Real department demand (open positions per department)
        dept_rows = (
            await self.session.execute(
                select(
                    func.coalesce(Job.department, "Unassigned"),
                    func.count(Job.id),
                )
                .where(Job.status == "published")
                .group_by(func.coalesce(Job.department, "Unassigned"))
                .order_by(func.count(Job.id).desc())
                .limit(6)
            )
        ).all()
        dept_labels = [str(d) for d, _ in dept_rows] or ["No Open Jobs"]
        dept_counts = [float(c) for _, c in dept_rows] or [0.0]

        # Real observed low-match share per department (not fabricated attrition rates)
        score_rows = (
            await self.session.execute(
                select(
                    func.coalesce(Job.department, "Unassigned"),
                    ScreeningResult.overall_match_score,
                )
                .join(Job, Job.id == ScreeningResult.job_id)
            )
        ).all()
        dept_totals: Counter[str] = Counter()
        dept_low: Counter[str] = Counter()
        for dept, score in score_rows:
            dept_totals[str(dept)] += 1
            if score is not None and score < 50:
                dept_low[str(dept)] += 1
        attrition_risk = [
            ChartDataPoint(
                label=dept,
                value=round(dept_low[dept] / count * 100, 1) if count else 0.0,
            )
            for dept, count in dept_totals.most_common(6)
        ]

        # Real most-frequently missing required skills from actual ScreeningResult rows
        missing_rows = (
            await self.session.execute(select(ScreeningResult.missing_required_skills))
        ).scalars().all()
        missing_counter: Counter[str] = Counter()
        for skills in missing_rows:
            if isinstance(skills, list):
                for s in skills:
                    name = str(s).strip()
                    if name:
                        missing_counter[name] += 1
        total_missing = sum(missing_counter.values())
        skill_gap = [
            DataDistribution(
                label=skill,
                count=cnt,
                percentage=round(cnt / total_missing * 100, 1) if total_missing else 0.0,
            )
            for skill, cnt in missing_counter.most_common(8)
        ]

        # Observed application count per published job (no fabricated monthly projection)
        apps_per_job = round(total_apps / total_jobs, 1) if total_jobs > 0 else 0.0
        timeline = ChartData(
            labels=["Published Jobs", "Total Applications", "Avg Apps / Job"],
            datasets=[
                ChartDataset(
                    label="Observed Volume",
                    data=[float(total_jobs), float(total_apps), float(apps_per_job)],
                    color="#EC4899",
                ),
            ],
        )

        # Budget data is not stored in HireCraft AI; return empty datasets honestly
        budget = ChartData(labels=[], datasets=[])

        # Transparency: confidence reflects observed sample size, capped conservatively
        scored_count = sum(dept_totals.values())
        confidence = round(min(90.0, (scored_count / 50.0) * 90.0), 1) if scored_count else 0.0

        recommendations: list[str] = []
        if skill_gap:
            recommendations.append(
                f"Most frequently missing candidate skill is '{skill_gap[0].label}' ({skill_gap[0].count} screening records)."
            )
        if total_jobs > 0 and apps_per_job < 3:
            recommendations.append(
                f"Low application volume ({apps_per_job} avg per published job). Consider reviewing job descriptions or outreach."
            )
        if scored_count == 0:
            recommendations.append(
                "Run AI screening on submitted applications to unlock evidence-based skill gap and readiness insights."
            )
        if not recommendations:
            recommendations.append(
                f"Monitoring {total_jobs} published job(s) and {total_apps} application(s) with {scored_count} scored screening record(s)."
            )

        return PredictiveAnalyticsResponse(
            demand_forecast=ChartData(
                labels=dept_labels,
                datasets=[ChartDataset(label="Open Positions", data=dept_counts, color="#10B981")],
            ),
            attrition_risk=attrition_risk,
            skill_gap_forecast=skill_gap,
            hiring_timeline=timeline,
            budget_projection=budget,
            confidence_score=confidence,
            recommendations=recommendations,
        )
