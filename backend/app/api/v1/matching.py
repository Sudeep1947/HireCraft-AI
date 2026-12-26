"""Canonical REST API endpoints for the Semantic Resume Matching & Explainability Engine.

Enforces strict RBAC and organization tenant isolation across:
- Candidate (transparency, recommendations, explanations)
- Recruiter (ranking, candidate comparison, what-if simulations)
- HR Manager (qualification audit, interview advancement context)
- Organization Admin (organization matching analytics, policy configuration)
- Platform Admin (cross-organization monitoring, model performance)
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_role
from app.db.session import get_db
from app.domain.matching_schemas import (
    CandidateJobRecommendationsResponse,
    JobRankedCandidatesResponse,
    MatchExplanationDetail,
    MatchingAnalyticsResponse,
    MatchingCompareRequest,
    MatchingCompareResponse,
    MatchingSimulationRequest,
    MatchingSimulationResponse,
)
from app.domain.models import Job, JobApplication, User
from app.services.matching.matching_service import MatchingService
from app.services.screening.access import (
    CandidateNotAccessibleError,
    JobAccessDeniedError,
    JobNotFoundError,
    authorize_candidate_access,
    authorize_job_access,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/matching", tags=["matching-engine"])


def _get_matching_service(db: AsyncSession = Depends(get_db)) -> MatchingService:
    return MatchingService(db)


def _user_has_role(user: User, role_name: str) -> bool:
    """Helper to check if user has a given role name."""
    for ur in getattr(user, "roles", []):
        r = getattr(ur, "role", None)
        name = getattr(r, "name", None) or getattr(ur, "name", None)
        if name == role_name:
            return True
    return False


# ─── 1. Evaluate candidate fit for a job ───────────────────────────────────

@router.post("/evaluate/{job_id}", response_model=MatchExplanationDetail)
async def evaluate_job_candidate(
    job_id: uuid.UUID,
    candidate_id: uuid.UUID = Query(..., description="Target candidate ID to evaluate"),
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("candidate", "recruiter", "hr", "organization_admin", "admin", "super_admin")),
):
    """Evaluate candidate compatibility against job requirements and return explainable breakdown."""
    # Candidates can only evaluate themselves; recruiters/admins can evaluate any candidate in their org
    if _user_has_role(current_user, "candidate"):
        if current_user.id != candidate_id:
            raise HTTPException(status_code=403, detail="Candidates may only request matching evaluation for their own profile.")
    elif not _user_has_role(current_user, "super_admin") and not _user_has_role(current_user, "admin"):
        try:
            await authorize_job_access(service.session, job_id, current_user)
        except (JobNotFoundError, JobAccessDeniedError) as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        try:
            await authorize_candidate_access(service.session, candidate_id, current_user)
        except CandidateNotAccessibleError:
            raise HTTPException(status_code=403, detail="Candidate has not applied to an accessible job in your organization.")

    job = await service.session.get(Job, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    res = await service.evaluate_candidate_for_job(job, candidate_id, store_audit_record=True)
    await service.session.commit()

    return MatchExplanationDetail(
        overall_score=res["overall_score"],
        recommendation=res["recommendation"],
        strength_level=res["strength_level"],
        dimension_contributions=res["contributions"],
        matched_required_skills=res["matched_required_skills"],
        missing_required_skills=res["missing_required_skills"],
        matched_preferred_skills=res["matched_preferred_skills"],
        missing_preferred_skills=res["missing_preferred_skills"],
        transferable_skills=res["transferable_skills"],
        strengths=[f"Strong match on {s}" for s in res["matched_required_skills"][:3]],
        weaknesses=[f"Missing required qualification: {s}" for s in res["missing_required_skills"][:3]],
        actionable_improvements=res["actionable_improvements"],
        evidence_snippets={
            "experience_years": f"{res['evidence']['total_experience_years']} years",
            "degrees": ", ".join(res["evidence"]["degrees"]) or "Not specified",
        },
    )


# ─── 2. Recruiter: get ranked candidates for a job ─────────────────────────

@router.get("/jobs/{job_id}/candidates", response_model=JobRankedCandidatesResponse)
async def get_job_ranked_candidates(
    job_id: uuid.UUID,
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("recruiter", "hr", "organization_admin", "admin", "super_admin")),
):
    """Retrieve ranked candidate list for a specific job."""
    try:
        await authorize_job_access(service.session, job_id, current_user)
    except (JobNotFoundError, JobAccessDeniedError) as exc:
        raise HTTPException(status_code=403, detail=str(exc))

    org_id = None
    from app.domain.models import OrganizationMembership
    mem = (
        await service.session.execute(
            select(OrganizationMembership.organization_id).where(OrganizationMembership.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    org_id = mem

    try:
        return await service.get_ranked_candidates_for_job(job_id, org_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


# ─── 3. Candidate: get recommended jobs based on skills & profile ───────────

@router.get("/candidates/{candidate_id}/jobs", response_model=CandidateJobRecommendationsResponse)
async def get_candidate_job_recommendations(
    candidate_id: uuid.UUID,
    limit: int = Query(10, ge=1, le=50),
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("candidate", "recruiter", "hr", "admin", "super_admin")),
):
    """Recommend jobs to a candidate based on semantic skill and experience compatibility."""
    if _user_has_role(current_user, "candidate"):
        if current_user.id != candidate_id:
            raise HTTPException(status_code=403, detail="Candidates may only view their own recommendations.")
    elif not _user_has_role(current_user, "super_admin") and not _user_has_role(current_user, "admin"):
        try:
            await authorize_candidate_access(service.session, candidate_id, current_user)
        except CandidateNotAccessibleError:
            raise HTTPException(status_code=403, detail="Candidate has not applied to an accessible job in your organization.")

    recs = await service.get_recommended_jobs_for_candidate(candidate_id, limit=limit)
    return CandidateJobRecommendationsResponse(
        candidate_id=str(candidate_id),
        total_recommendations=len(recs),
        recommendations=recs,
    )


# ─── 4. Application match explanations ─────────────────────────────────────

@router.get("/explanations/{application_id}", response_model=MatchExplanationDetail)
async def get_application_match_explanation(
    application_id: uuid.UUID,
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("candidate", "recruiter", "hr", "organization_admin", "admin", "super_admin")),
):
    """Provide detailed, traceable match explanations for an application."""
    app = await service.session.get(JobApplication, application_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    if _user_has_role(current_user, "candidate"):
        if current_user.id != app.candidate_id:
            raise HTTPException(status_code=403, detail="Candidates cannot view explanations for other applications.")
    elif not _user_has_role(current_user, "super_admin") and not _user_has_role(current_user, "admin"):
        try:
            await authorize_job_access(service.session, app.job_id, current_user)
        except (JobNotFoundError, JobAccessDeniedError) as exc:
            raise HTTPException(status_code=403, detail=str(exc))

    job = await service.session.get(Job, app.job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Associated job not found")

    res = await service.evaluate_candidate_for_job(job, app.candidate_id, store_audit_record=False)

    return MatchExplanationDetail(
        overall_score=res["overall_score"],
        recommendation=res["recommendation"],
        strength_level=res["strength_level"],
        dimension_contributions=res["contributions"],
        matched_required_skills=res["matched_required_skills"],
        missing_required_skills=res["missing_required_skills"],
        matched_preferred_skills=res["matched_preferred_skills"],
        missing_preferred_skills=res["missing_preferred_skills"],
        transferable_skills=res["transferable_skills"],
        strengths=[f"Demonstrated proficiency in {s}" for s in res["matched_required_skills"][:3]],
        weaknesses=[f"Missing required qualification: {s}" for s in res["missing_required_skills"][:3]],
        actionable_improvements=res["actionable_improvements"],
        evidence_snippets={
            "experience": f"{res['evidence']['total_experience_years']} years professional experience",
            "education": ", ".join(res["evidence"]["degrees"]) or "Not specified",
        },
    )


# ─── 5. Recruiter: compare candidates side-by-side ─────────────────────────

@router.post("/compare", response_model=MatchingCompareResponse)
async def compare_candidates(
    body: MatchingCompareRequest,
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("recruiter", "hr", "organization_admin", "admin", "super_admin")),
):
    """Compare multiple candidates side-by-side on identical job criteria."""
    if not body.candidate_ids:
        raise HTTPException(status_code=400, detail="At least one candidate ID is required for comparison.")

    try:
        job_uuid = uuid.UUID(body.job_id)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid job ID format.")

    try:
        await authorize_job_access(service.session, job_uuid, current_user)
    except (JobNotFoundError, JobAccessDeniedError) as exc:
        raise HTTPException(status_code=403, detail=str(exc))

    job = await service.session.get(Job, job_uuid)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # Deduplicate while preserving order
    seen_ids = set()
    unique_candidate_ids = []
    for cid_str in body.candidate_ids:
        if cid_str not in seen_ids:
            seen_ids.add(cid_str)
            unique_candidate_ids.append(cid_str)

    items = []
    for cid_str in unique_candidate_ids:
        try:
            cid = uuid.UUID(cid_str)
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail=f"Invalid candidate UUID: {cid_str}")

        # Verify candidate accessibility if caller is not platform admin
        if not _user_has_role(current_user, "super_admin") and not _user_has_role(current_user, "admin"):
            try:
                await authorize_candidate_access(service.session, cid, current_user)
            except CandidateNotAccessibleError:
                logger.warning(
                    "Unauthorized candidate comparison attempt: user_id=%s tried to compare inaccessible candidate_id=%s on job_id=%s",
                    current_user.id,
                    cid,
                    job_uuid,
                )
                raise HTTPException(
                    status_code=403,
                    detail="Access denied: One or more requested candidates are not accessible within your organization.",
                )

        user = await service.session.get(User, cid)
        if not user:
            raise HTTPException(status_code=404, detail=f"Candidate not found: {cid_str}")
        res = await service.evaluate_candidate_for_job(job, cid, store_audit_record=False)
        items.append({
            "candidate_id": str(cid),
            "candidate_name": user.full_name,
            "overall_score": res["overall_score"],
            "recommendation": res["recommendation"],
            "required_skills_matched": res["matched_required_skills"],
            "required_skills_missing": res["missing_required_skills"],
            "preferred_skills_matched": res["matched_preferred_skills"],
            "preferred_skills_missing": res["missing_preferred_skills"],
            "experience_years": res["evidence"]["total_experience_years"],
            "education_level": ", ".join(res["evidence"]["degrees"]) or "Not specified",
            "projects_count": res["evidence"]["project_count"],
            "certifications_count": len(res["evidence"]["certifications"]),
            "dimension_scores": res["dimension_scores"],
            "evidence": [f"{s} matched" for s in res["matched_required_skills"]],
        })

    return MatchingCompareResponse(
        job_id=str(job.id),
        job_title=job.title,
        candidates=items,
    )


# ─── 6. Recruiter: simulate changes (what-if matching) ──────────────────────

@router.post("/simulate", response_model=MatchingSimulationResponse)
async def simulate_matching(
    body: MatchingSimulationRequest,
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("recruiter", "hr", "organization_admin", "admin", "super_admin")),
):
    """Simulate changes to weights, required skills, and thresholds without updating DB."""
    job_uuid = uuid.UUID(body.job_id)
    try:
        await authorize_job_access(service.session, job_uuid, current_user)
    except (JobNotFoundError, JobAccessDeniedError) as exc:
        raise HTTPException(status_code=403, detail=str(exc))

    try:
        res = await service.run_what_if_simulation(
            job_id=job_uuid,
            recruiter_id=current_user.id,
            simulated_weights=body.simulated_weights,
            simulated_required_skills=body.simulated_required_skills,
            simulated_preferred_skills=body.simulated_preferred_skills,
            simulated_experience_required=body.simulated_experience_required,
            simulated_threshold=body.simulated_threshold or 60,
        )
        return res
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


# ─── 7. Organization & Platform Matching Analytics ─────────────────────────

@router.get("/analytics", response_model=MatchingAnalyticsResponse)
async def get_matching_analytics(
    service: MatchingService = Depends(_get_matching_service),
    current_user: User = Depends(require_role("recruiter", "hr", "organization_admin", "admin", "super_admin")),
):
    """Get aggregate matching score distributions, model health, and missing skills."""
    org_id = None
    if not _user_has_role(current_user, "super_admin"):
        from app.domain.models import OrganizationMembership
        mem = (
            await service.session.execute(
                select(OrganizationMembership.organization_id).where(OrganizationMembership.user_id == current_user.id)
            )
        ).scalar_one_or_none()
        org_id = mem
    return await service.get_matching_analytics(organization_id=org_id)
