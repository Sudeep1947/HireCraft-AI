"""Candidate Transparency and Human Review Request Service.

Requirements:
- Dedicated transparency details for candidate applications.
- Candidate human review request lifecycle (submitted, under_review, additional_info_required, resolved, rejected_with_explanation).
- Candidate correction workflow with match recalculation, audit logs, and notifications.
- Never claim AI was final decision when a human made the decision.
- Never expose internal confidential recruiter notes or identifying peer demographic statistics.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.models import (
    AuditLog,
    CandidateHumanReviewRequest,
    CandidateProfile,
    Job,
    JobApplication,
    Notification,
    ScreeningResult,
    User,
)

logger = logging.getLogger(__name__)


class HumanReviewService:
    """Manages candidate AI transparency, review disputes, and correction workflows."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_candidate_transparency(
        self, application_id: uuid.UUID, candidate_user: User
    ) -> dict[str, Any]:
        """Provides transparency on AI screening criteria without leaking internal notes."""
        stmt = (
            select(JobApplication, Job, ScreeningResult)
            .join(Job, JobApplication.job_id == Job.id)
            .outerjoin(ScreeningResult, ScreeningResult.application_id == JobApplication.id)
            .where(
                JobApplication.id == application_id,
                JobApplication.candidate_id == candidate_user.id,
            )
        )
        res = await self.db.execute(stmt)
        row = res.first()
        if not row:
            raise ValueError(f"Application {application_id} not found for this candidate")

        application, job, screening = row

        match_score = float(screening.overall_match_score) if screening else None
        weights = job.scoring_weights or {
            "skills": 0.45,
            "experience": 0.30,
            "education": 0.15,
            "location": 0.10,
        }

        criteria = [
            {
                "criterion": "Technical & Required Skills",
                "importance_weight": f"{int(weights.get('skills', 0.45) * 100)}%",
                "status": "Evaluated against job specifications",
                "verified": bool(screening and screening.matched_skills),
            },
            {
                "criterion": "Relevant Work Experience",
                "importance_weight": f"{int(weights.get('experience', 0.30) * 100)}%",
                "status": "Evaluated against role seniority requirements",
                "verified": bool(screening and screening.experience_match_score),
            },
            {
                "criterion": "Education & Accreditations",
                "importance_weight": f"{int(weights.get('education', 0.15) * 100)}%",
                "status": "Evaluated against degree/certification requirements",
                "verified": bool(screening and screening.education_match_score),
            },
        ]

        # Check for active human review request
        hr_stmt = select(CandidateHumanReviewRequest).where(
            CandidateHumanReviewRequest.application_id == application_id
        ).order_by(CandidateHumanReviewRequest.created_at.desc())
        hr_res = await self.db.execute(hr_stmt)
        review_req = hr_res.scalar_one_or_none()

        explanation = (
            "Your application was evaluated using job-related qualifications only. "
            "Designated non-job personal identifiers (such as age, gender, photo, and nationality) "
            "were excluded from the automated screening engine. "
        )
        if application.status in ["hired", "rejected", "offered"]:
            explanation += "A final decision was rendered by an authorized human hiring manager."
        else:
            explanation += "An authorized human recruiter is actively reviewing applications."

        return {
            "application_id": application.id,
            "job_id": job.id,
            "job_title": job.title,
            "company_name": job.company,
            "ai_screening_used": screening is not None,
            "ai_recommendation": str(screening.recommendation) if screening and screening.recommendation else None,
            "match_score": match_score,
            "influencing_criteria": criteria,
            "top_contributing_skills": screening.matched_skills if screening and screening.matched_skills else [],
            "missing_or_unparsed_qualifications": screening.missing_required_skills if screening and screening.missing_required_skills else [],
            "explanation": explanation,
            "human_review_status": review_req.status if review_req else None,
            "human_decision_recorded": application.status in ["hired", "rejected", "offered"],
            "final_human_status": str(application.status) if application.status in ["hired", "rejected", "offered"] else None,
            "protected_attributes_excluded": True,
        }

    async def submit_human_review_request(
        self,
        candidate_user: User,
        application_id: uuid.UUID,
        request_type: str,
        candidate_explanation: str,
        supporting_information: dict[str, Any] | None = None,
    ) -> CandidateHumanReviewRequest:
        """Allows a candidate to request human review of an AI recommendation or parse."""
        stmt = select(JobApplication).where(
            JobApplication.id == application_id,
            JobApplication.candidate_id == candidate_user.id,
        )
        res = await self.db.execute(stmt)
        application = res.scalar_one_or_none()
        if not application:
            raise ValueError(f"Application {application_id} not found")

        req = CandidateHumanReviewRequest(
            candidate_id=candidate_user.id,
            application_id=application_id,
            job_id=application.job_id,
            request_type=request_type,
            candidate_explanation=candidate_explanation,
            supporting_information=supporting_information,
            status="submitted",
        )
        self.db.add(req)

        # Notify recruiter
        job_stmt = select(Job).where(Job.id == application.job_id)
        job_res = await self.db.execute(job_stmt)
        job = job_res.scalar_one_or_none()
        if job and job.recruiter_id:
            notif = Notification(
                user_id=job.recruiter_id,
                title="Candidate Requested Human Review",
                message=f"Candidate {candidate_user.full_name} submitted a human review request for job '{job.title}'.",
                notification_type="fairness_review_request",
                
            )
            self.db.add(notif)

        # Audit log
        audit = AuditLog(
            user_id=candidate_user.id,
            organization_id=job.organization_id if job else None,
            event_type="FAIRNESS_REVIEW",
            action="CANDIDATE_HUMAN_REVIEW_SUBMITTED",
            resource_type="job_application",
            resource_id=str(application.id),
            details={"request_type": request_type, "explanation": candidate_explanation[:200]},
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(req)
        return req

    async def list_review_requests(
        self,
        organization_id: uuid.UUID | None = None,
        job_id: uuid.UUID | None = None,
        candidate_id: uuid.UUID | None = None,
    ) -> list[dict[str, Any]]:
        """Lists review requests with role-based scoping."""
        query = (
            select(CandidateHumanReviewRequest, Job, User)
            .join(Job, CandidateHumanReviewRequest.job_id == Job.id)
            .join(User, CandidateHumanReviewRequest.candidate_id == User.id)
            .order_by(CandidateHumanReviewRequest.created_at.desc())
        )

        if candidate_id:
            query = query.where(CandidateHumanReviewRequest.candidate_id == candidate_id)
        if organization_id:
            query = query.where(Job.organization_id == organization_id)
        if job_id:
            query = query.where(CandidateHumanReviewRequest.job_id == job_id)

        res = await self.db.execute(query)
        rows = res.all()

        results = []
        for req, job, cand in rows:
            results.append({
                "id": req.id,
                "candidate_id": req.candidate_id,
                "candidate_name": cand.full_name,
                "application_id": req.application_id,
                "job_id": req.job_id,
                "job_title": job.title,
                "request_type": req.request_type,
                "candidate_explanation": req.candidate_explanation,
                "supporting_information": req.supporting_information,
                "status": req.status,
                "reviewer_id": req.reviewer_id,
                "reviewer_response": req.reviewer_response,
                "recalculated_match_score": req.recalculated_match_score,
                "resolved_at": req.resolved_at,
                "created_at": req.created_at,
                "updated_at": req.updated_at,
            })
        return results

    async def resolve_review_request(
        self,
        request_id: uuid.UUID,
        reviewer: User,
        status: str,
        reviewer_response: str,
        recalculated_match_score: float | None = None,
    ) -> CandidateHumanReviewRequest:
        """Resolves a human review request, recalculating matching score if needed."""
        stmt = select(CandidateHumanReviewRequest).where(CandidateHumanReviewRequest.id == request_id)
        res = await self.db.execute(stmt)
        req = res.scalar_one_or_none()
        if not req:
            raise ValueError(f"Request {request_id} not found")

        req.status = status
        req.reviewer_id = reviewer.id
        req.reviewer_response = reviewer_response
        req.resolved_at = datetime.now(timezone.utc)

        if recalculated_match_score is not None:
            req.recalculated_match_score = recalculated_match_score
            # Update screening result
            screen_stmt = select(ScreeningResult).where(
                ScreeningResult.application_id == req.application_id
            )
            screen_res = await self.db.execute(screen_stmt)
            screening = screen_res.scalar_one_or_none()
            if screening:
                screening.overall_match_score = recalculated_match_score

        # Notify candidate
        notif = Notification(
            user_id=req.candidate_id,
            title="Human Review Decision Updated",
            message=f"Your review request has been marked as '{status}': {reviewer_response}",
            notification_type="fairness_review_resolved",
            
        )
        self.db.add(notif)

        # Audit
        audit = AuditLog(
            user_id=reviewer.id,
            event_type="FAIRNESS_REVIEW",
            action="CANDIDATE_HUMAN_REVIEW_RESOLVED",
            resource_type="candidate_human_review_request",
            resource_id=str(req.id),
            details={"status": status, "response": reviewer_response[:200]},
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(req)
        return req
