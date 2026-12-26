"""Interview Analytics Engine with Real Data Pipeline & Human-Understandable Insights."""

from __future__ import annotations

import re
import uuid
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.domain.models import (
    Interview,
    InterviewAnswer,
    InterviewEvaluation,
    InterviewQuestion,
    InterviewScorecard,
    Job,
    User,
)
from app.repositories.interview.interview import (
    InterviewRepository,
    InterviewScorecardRepository,
)


def _parse_feedback(notes: str | None) -> tuple[list[str], list[str]]:
    """Extract strengths and concerns from recruiter evaluation notes."""
    if not notes:
        return [], []
    strengths: list[str] = []
    concerns: list[str] = []
    current_section = None
    for line in notes.split("\n"):
        line_clean = line.strip()
        if not line_clean:
            continue
        lower = line_clean.lower()
        if lower.startswith("strengths:"):
            current_section = "strengths"
            content = line_clean[len("strengths:"):].strip()
            if content and not content.lower().startswith("nothing"):
                strengths.append(content)
            continue
        elif lower.startswith("concerns:"):
            current_section = "concerns"
            content = line_clean[len("concerns:"):].strip()
            if content:
                concerns.append(content)
            continue
        elif lower.startswith("notes:"):
            current_section = "notes"
            continue

        item = line_clean.lstrip("-*• ").strip()
        if current_section == "strengths" and item:
            strengths.append(item)
        elif current_section == "concerns" and item:
            concerns.append(item)

    if not strengths and not concerns and notes:
        if any(w in notes.lower() for w in ["good", "strong", "excellent", "recommended"]):
            strengths.append(notes)
        else:
            concerns.append(notes)

    return strengths, concerns


class InterviewAnalytics:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.interview_repo = InterviewRepository(session)
        self.scorecard_repo = InterviewScorecardRepository(session)

    async def get_analytics(
        self,
        recruiter_id: uuid.UUID | None = None,
        candidate_id: uuid.UUID | None = None,
        job_ids: list[uuid.UUID] | None = None,
        filter_job_id: uuid.UUID | None = None,
        filter_status: str | None = None,
        filter_interviewer_id: uuid.UUID | None = None,
        filter_date_range: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
    ) -> dict:
        """Aggregate interview outcomes for one audience with real data and human-understandable insights.

        Honors RBAC and tenant boundaries:
        - Recruiter sees interviews for jobs they own OR where they were the scheduled interviewer.
        - HR caller sees interviews for jobs within authorized tenant scope.
        - Candidate caller sees their own interviews.
        """
        owned_job_ids: list[uuid.UUID] = []
        if candidate_id:
            base_scope = Interview.candidate_id == candidate_id
        elif recruiter_id:
            job_stmt = select(Job.id).where(Job.recruiter_id == recruiter_id)
            job_res = await self.session.execute(job_stmt)
            owned_job_ids = list(job_res.scalars().all())
            if owned_job_ids:
                base_scope = or_(
                    Interview.recruiter_id == recruiter_id,
                    Interview.job_id.in_(owned_job_ids),
                )
            else:
                base_scope = Interview.recruiter_id == recruiter_id
        elif job_ids is not None:
            if not job_ids:
                return self._empty_analytics_response()
            base_scope = Interview.job_id.in_(job_ids)
            owned_job_ids = list(job_ids)
        else:
            return self._empty_analytics_response()

        # Build filter options (Jobs and Interviewers) within this scope
        filter_options = await self._build_filter_options(base_scope, owned_job_ids, recruiter_id)

        # Construct query with eager-loading for candidate, job, recruiter, and scorecard
        query = (
            select(Interview)
            .options(
                selectinload(Interview.candidate),
                selectinload(Interview.job),
                selectinload(Interview.recruiter),
                selectinload(Interview.scorecard),
            )
            .where(base_scope)
            .order_by(Interview.scheduled_at.desc(), Interview.created_at.desc())
        )

        # Apply user filters
        if filter_job_id:
            query = query.where(Interview.job_id == filter_job_id)
        if filter_status and filter_status != "all":
            query = query.where(Interview.status == filter_status)
        if filter_interviewer_id:
            query = query.where(Interview.recruiter_id == filter_interviewer_id)

        now_utc = datetime.now(timezone.utc)
        if filter_date_range == "7d":
            query = query.where(
                or_(
                    Interview.scheduled_at >= now_utc - timedelta(days=7),
                    Interview.created_at >= now_utc - timedelta(days=7),
                )
            )
        elif filter_date_range == "30d":
            query = query.where(
                or_(
                    Interview.scheduled_at >= now_utc - timedelta(days=30),
                    Interview.created_at >= now_utc - timedelta(days=30),
                )
            )
        elif filter_date_range == "90d":
            query = query.where(
                or_(
                    Interview.scheduled_at >= now_utc - timedelta(days=90),
                    Interview.created_at >= now_utc - timedelta(days=90),
                )
            )

        if date_from:
            query = query.where(Interview.scheduled_at >= date_from)
        if date_to:
            query = query.where(Interview.scheduled_at <= date_to)

        result = await self.session.execute(query)
        interviews = list(result.scalars().all())

        total = len(interviews)
        if total == 0:
            return self._empty_analytics_response(filter_options=filter_options)

        completed = [iv for iv in interviews if (iv.status.value if hasattr(iv.status, "value") else str(iv.status)) == "completed"]
        completion_rate = (len(completed) / total * 100) if total > 0 else 0.0

        pending_interviews = len(
            [iv for iv in interviews if (iv.status.value if hasattr(iv.status, "value") else str(iv.status)) in ("scheduled", "in_progress")]
        )

        # Scorecard analysis
        scores: list[float] = []
        scorecards_map: dict[uuid.UUID, InterviewScorecard] = {}
        for iv in completed:
            sc = iv.scorecard
            if sc and sc.overall_score is not None:
                scores.append(float(sc.overall_score))
                scorecards_map[iv.id] = sc

        pending_evaluations = len(completed) - len(scores)
        avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0
        sorted_scores = sorted(scores)
        median_score = (
            sorted_scores[len(sorted_scores) // 2]
            if sorted_scores
            else 0.0
        )

        # Mutually exclusive score distribution covering 0-100 range
        score_dist = {"excellent": 0, "good": 0, "average": 0, "below_average": 0}
        for s in scores:
            if s >= 80:
                score_dist["excellent"] += 1
            elif s >= 65:
                score_dist["good"] += 1
            elif s >= 45:
                score_dist["average"] += 1
            else:
                score_dist["below_average"] += 1

        # Category performance
        cat_scores: dict[str, list[float]] = {
            "technical": [],
            "communication": [],
            "problem_solving": [],
            "teamwork": [],
            "leadership": [],
            "culture_fit": [],
        }
        for sc in scorecards_map.values():
            if sc.technical_skills is not None:
                cat_scores["technical"].append(float(sc.technical_skills))
            if sc.communication is not None:
                cat_scores["communication"].append(float(sc.communication))
            if sc.problem_solving is not None:
                cat_scores["problem_solving"].append(float(sc.problem_solving))
            if sc.teamwork is not None:
                cat_scores["teamwork"].append(float(sc.teamwork))
            if sc.leadership is not None:
                cat_scores["leadership"].append(float(sc.leadership))
            if sc.culture_fit is not None:
                cat_scores["culture_fit"].append(float(sc.culture_fit))

        # Prioritize question-level evaluation categories if questions and evaluations exist
        q_perf = await self._category_performance(completed)
        if q_perf:
            category_perf = q_perf
        else:
            category_perf = {
                cat: round(sum(vals) / len(vals), 1)
                for cat, vals in cat_scores.items()
                if vals
            }

        # Status breakdown
        status_counts = Counter(
            iv.status.value if hasattr(iv.status, "value") else str(iv.status)
            for iv in interviews
        )
        status_breakdown = {
            "completed": status_counts.get("completed", 0),
            "scheduled": status_counts.get("scheduled", 0),
            "in_progress": status_counts.get("in_progress", 0),
            "cancelled": status_counts.get("cancelled", 0),
            "rescheduled": len([iv for iv in interviews if iv.rescheduled_at is not None]),
            "missed": status_counts.get("missed", 0),
        }

        # Recommendation breakdown
        rec_breakdown = {
            "strongly_recommend": 0,
            "recommend": 0,
            "consider": 0,
            "not_recommended": 0,
        }
        for sc in scorecards_map.values():
            rec_key = sc.recommendation.lower() if sc.recommendation else ""
            if rec_key in rec_breakdown:
                rec_breakdown[rec_key] += 1
            elif "strong" in rec_key:
                rec_breakdown["strongly_recommend"] += 1
            elif "not" in rec_key:
                rec_breakdown["not_recommended"] += 1
            elif "rec" in rec_key:
                rec_breakdown["recommend"] += 1
            elif "con" in rec_key:
                rec_breakdown["consider"] += 1

        # Outcome Readiness Summary (Fixes previous 3% bug permanently)
        qualified_count = score_dist["excellent"] + score_dist["good"]
        total_eval = len(scores)
        readiness_rate = round((qualified_count / total_eval * 100), 1) if total_eval > 0 else 0.0
        needs_review_pct = round((score_dist["average"] / total_eval * 100), 1) if total_eval > 0 else 0.0
        unlikely_hire_pct = round((score_dist["below_average"] / total_eval * 100), 1) if total_eval > 0 else 0.0

        outcome_readiness = {
            "readiness_rate": readiness_rate,
            "qualified_candidates": qualified_count,
            "total_evaluated": total_eval,
            "benchmark_score": 65,
            "sample_size_flag": total_eval < 5,
            "sample_size_notice": (
                "Preliminary data (sample size < 5); interpret with caution"
                if total_eval < 5
                else "Sufficient statistical sample size"
            ),
            "compliance_disclaimer": (
                "Interview evaluations reflect stage-level competency assessments. "
                "Final hiring decisions are governed by authorized HR review and organization policy."
            ),
        }

        difficulty_dist = self._difficulty_distribution(interviews)
        skill_perf = await self._skill_performance(completed)
        trends = await self._compute_trends(completed)

        # Build detailed interview records list
        interview_records = []
        for iv in interviews:
            sc = iv.scorecard
            strengths, concerns = _parse_feedback(sc.recruiter_notes if sc else None)
            cand = iv.candidate
            job_obj = iv.job
            recruiter_obj = iv.recruiter

            interview_records.append({
                "id": str(iv.id),
                "candidate_id": str(iv.candidate_id),
                "candidate_name": cand.full_name if cand else "Candidate",
                "candidate_email": cand.email if cand else "",
                "job_id": str(iv.job_id),
                "job_title": job_obj.title if job_obj else "Engineering Position",
                "interview_type": iv.interview_type.value if hasattr(iv.interview_type, "value") else str(iv.interview_type),
                "stage": iv.stage or "recruiter",
                "status": iv.status.value if hasattr(iv.status, "value") else str(iv.status),
                "scheduled_at": iv.scheduled_at.isoformat() if iv.scheduled_at else None,
                "completed_at": iv.completed_at.isoformat() if iv.completed_at else None,
                "duration_minutes": iv.duration_minutes or 45,
                "room_id": iv.room_id,
                "interviewer_id": str(iv.recruiter_id) if iv.recruiter_id else None,
                "interviewer_name": recruiter_obj.full_name if recruiter_obj else "Assigned Interviewer",
                "overall_score": float(sc.overall_score) if sc and sc.overall_score is not None else None,
                "technical_score": float(sc.technical_skills) if sc and sc.technical_skills is not None else None,
                "communication_score": float(sc.communication) if sc and sc.communication is not None else None,
                "problem_solving_score": float(sc.problem_solving) if sc and sc.problem_solving is not None else None,
                "teamwork_score": float(sc.teamwork) if sc and sc.teamwork is not None else None,
                "leadership_score": float(sc.leadership) if sc and sc.leadership is not None else None,
                "recommendation": sc.recommendation if sc and sc.recommendation else "pending",
                "notes": sc.recruiter_notes if sc and sc.recruiter_notes else "",
                "strengths": strengths,
                "concerns": concerns,
                "has_scorecard": sc is not None and sc.overall_score is not None,
            })

        # Recruitment Insights
        insights = self._derive_insights(interviews, interview_records, category_perf, completion_rate)

        return {
            "total_interviews": total,
            "completed_interviews": len(completed),
            "pending_interviews": pending_interviews,
            "pending_evaluations": pending_evaluations,
            "completion_rate": round(completion_rate, 1),
            "average_score": round(avg_score, 1),
            "median_score": median_score,
            "score_distribution": score_dist,
            "category_averages": category_perf,
            "difficulty_distribution": difficulty_dist,
            "recommendation_breakdown": rec_breakdown,
            "status_breakdown": status_breakdown,
            "skill_performance": skill_perf,
            "hiring_prediction": {
                "likely_hire_pct": readiness_rate,
                "needs_review_pct": needs_review_pct,
                "unlikely_hire_pct": unlikely_hire_pct,
            },
            "outcome_readiness_summary": outcome_readiness,
            "recruitment_insights": insights,
            "interview_records": interview_records,
            "filter_options": filter_options,
            "trends": trends,
        }

    async def _build_filter_options(
        self, base_scope, owned_job_ids: list[uuid.UUID], recruiter_id: uuid.UUID | None
    ) -> dict:
        """Fetch real filter options for jobs and interviewers in scope."""
        jobs_list = []
        if owned_job_ids:
            job_stmt = select(Job.id, Job.title).where(Job.id.in_(owned_job_ids)).order_by(Job.title)
            job_rows = (await self.session.execute(job_stmt)).all()
            jobs_list = [{"id": str(r[0]), "title": r[1]} for r in job_rows]

        # Interviewers who appear in this recruiter's / tenant's interviews
        interviewer_stmt = (
            select(User.id, User.full_name)
            .join(Interview, Interview.recruiter_id == User.id)
            .where(base_scope)
            .distinct()
            .order_by(User.full_name)
        )
        interviewer_rows = (await self.session.execute(interviewer_stmt)).all()
        interviewers_list = [{"id": str(r[0]), "name": r[1]} for r in interviewer_rows]

        return {
            "jobs": jobs_list,
            "interviewers": interviewers_list,
            "statuses": ["all", "completed", "scheduled", "in_progress", "cancelled"],
            "date_ranges": [
                {"id": "7d", "label": "Last 7 Days"},
                {"id": "30d", "label": "Last 30 Days"},
                {"id": "90d", "label": "Last 90 Days"},
                {"id": "all", "label": "All Time"},
            ],
        }

    def _derive_insights(
        self,
        interviews: list[Interview],
        records: list[dict],
        category_perf: dict[str, float],
        completion_rate: float,
    ) -> list[dict]:
        """Derive actionable recruitment intelligence cards from actual data."""
        insights: list[dict] = []

        # 1. Highest volume position
        job_counts = Counter(r["job_title"] for r in records if r["job_title"])
        if job_counts:
            top_job, count = job_counts.most_common(1)[0]
            pct = round(count / len(records) * 100, 1)
            insights.append({
                "title": "Highest Volume Pipeline",
                "category": "Pipeline Velocity",
                "description": f"{top_job} represents {pct}% ({count} sessions) of your interview activity.",
                "metric": f"{count} Interviews",
                "impact": "positive",
            })

        # 2. Strongest evaluated competency
        if category_perf:
            sorted_cats = sorted(category_perf.items(), key=lambda x: x[1], reverse=True)
            best_cat, best_score = sorted_cats[0]
            insights.append({
                "title": f"Strong Competency: {best_cat.replace('_', ' ').title()}",
                "category": "Talent Quality",
                "description": f"Candidates demonstrate solid proficiency in {best_cat.replace('_', ' ')} with an average score of {best_score}/100.",
                "metric": f"{best_score} Avg Score",
                "impact": "positive",
            })

            if len(sorted_cats) > 1 and sorted_cats[-1][1] < 60:
                low_cat, low_score = sorted_cats[-1]
                insights.append({
                    "title": f"Growth Area: {low_cat.replace('_', ' ').title()}",
                    "category": "Evaluation Focus",
                    "description": f"{low_cat.replace('_', ' ').title()} averages {low_score}/100. Consider dedicated screening questions for this capability.",
                    "metric": f"{low_score} Avg",
                    "impact": "warning",
                })

        # 3. Completion Health
        if completion_rate >= 70:
            insights.append({
                "title": "Healthy Completion Rate",
                "category": "Operational Efficiency",
                "description": f"Interview completion velocity is strong at {round(completion_rate, 1)}%. Most scheduled sessions successfully complete evaluation.",
                "metric": f"{round(completion_rate, 1)}%",
                "impact": "positive",
            })
        elif completion_rate > 0:
            insights.append({
                "title": "Pending Sessions in Progress",
                "category": "Operational Follow-up",
                "description": f"{round(100 - completion_rate, 1)}% of scheduled interviews are awaiting final candidate completion or interviewer evaluation.",
                "metric": f"{round(completion_rate, 1)}% Completed",
                "impact": "neutral",
            })

        return insights

    def _empty_analytics_response(self, filter_options: dict | None = None) -> dict:
        return {
            "total_interviews": 0,
            "completed_interviews": 0,
            "pending_interviews": 0,
            "pending_evaluations": 0,
            "completion_rate": 0.0,
            "average_score": 0.0,
            "median_score": 0.0,
            "score_distribution": {"excellent": 0, "good": 0, "average": 0, "below_average": 0},
            "category_averages": {},
            "difficulty_distribution": {"easy": 0, "medium": 0, "hard": 0},
            "recommendation_breakdown": {
                "strongly_recommend": 0,
                "recommend": 0,
                "consider": 0,
                "not_recommended": 0,
            },
            "status_breakdown": {
                "completed": 0,
                "scheduled": 0,
                "in_progress": 0,
                "cancelled": 0,
                "rescheduled": 0,
                "missed": 0,
            },
            "skill_performance": {},
            "hiring_prediction": {
                "likely_hire_pct": 0.0,
                "needs_review_pct": 0.0,
                "unlikely_hire_pct": 0.0,
            },
            "outcome_readiness_summary": {
                "readiness_rate": 0.0,
                "qualified_candidates": 0,
                "total_evaluated": 0,
                "benchmark_score": 65,
                "sample_size_flag": True,
                "sample_size_notice": "No evaluation records recorded yet.",
                "compliance_disclaimer": "Interview evaluations reflect stage-level competency assessments.",
            },
            "recruitment_insights": [],
            "interview_records": [],
            "filter_options": filter_options or {},
            "trends": [],
        }

    async def _category_performance(self, completed: list[Interview]) -> dict:
        if not completed:
            return {}

        stmt = (
            select(InterviewQuestion.category, InterviewEvaluation.overall_score)
            .select_from(InterviewQuestion)
            .join(
                InterviewAnswer,
                InterviewAnswer.question_id == InterviewQuestion.id,
            )
            .join(
                InterviewEvaluation,
                InterviewEvaluation.answer_id == InterviewAnswer.id,
            )
            .where(
                InterviewQuestion.interview_id.in_([iv.id for iv in completed])
            )
        )
        result = await self.session.execute(stmt)

        category_scores: dict[str, list[int]] = {}
        for category, score in result.all():
            if category and score is not None:
                category_scores.setdefault(category, []).append(score)

        return {
            cat: round(sum(scores) / len(scores), 1)
            for cat, scores in category_scores.items()
            if scores
        }

    @staticmethod
    def _difficulty_distribution(interviews: list[Interview]) -> dict:
        dist = {"easy": 0, "medium": 0, "hard": 0}
        for iv in interviews:
            if iv.total_questions:
                dist["medium"] += iv.total_questions
        return dist

    async def _skill_performance(self, completed: list[Interview]) -> dict:
        all_scores: list[int] = []
        for iv in completed:
            sc = iv.scorecard or await self.scorecard_repo.get_by_interview(iv.id)
            if sc and sc.technical_skills is not None:
                all_scores.append(sc.technical_skills)

        if not all_scores:
            return {}

        return {
            "technical_skills_avg": round(sum(all_scores) / len(all_scores), 1) if all_scores else 0,
            "total_evaluated": len(all_scores),
        }

    async def _compute_trends(self, completed: list[Interview]) -> list[dict]:
        monthly: dict[str, list[int]] = {}
        for iv in completed:
            date_field = iv.completed_at or iv.scheduled_at or iv.created_at
            if date_field:
                month_key = date_field.strftime("%Y-%m")
                sc = iv.scorecard or await self.scorecard_repo.get_by_interview(iv.id)
                if sc and sc.overall_score is not None:
                    monthly.setdefault(month_key, []).append(int(sc.overall_score))

        trends = []
        for month in sorted(monthly.keys()):
            scores = monthly[month]
            trends.append({
                "month": month,
                "count": len(scores),
                "average_score": round(sum(scores) / len(scores), 1),
            })
        return trends

