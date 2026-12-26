"""Canonical REST API endpoints for Resume Parsing, Intelligence, and Candidate Verification.

Enforces strict RBAC and security:
- POST /resumes/parse: Upload and parse resume into canonical structured schema.
- GET /resumes/{resume_id}/analysis: Actionable resume quality suggestions and section completeness.
- GET /resumes/{resume_id}/versions: List candidate's resume versions and upload history.
- POST /resumes/{resume_id}/accept-parsed-data: Accept/correct parsed details and synchronize to profile.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_role
from app.db.session import get_db
from app.domain.resume_schemas import UpdateParsedResumeDataRequest
from app.domain.models import CandidateProfile, JobApplication, ParsedResumeData, Resume, User, UserRole
from app.services.candidate.intelligence import CandidateIntelligenceService
from app.services.candidate.resume import ResumeService
from app.services.screening.access import (
    CandidateNotAccessibleError,
    authorize_candidate_access,
)
from app.services.storage.file_retrieval_service import create_file_response, resolve_existing_file

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/resumes", tags=["resumes-canonical"])


def _get_resume_service(db: AsyncSession = Depends(get_db)) -> ResumeService:
    return ResumeService(db)


def _get_intel_service(db: AsyncSession = Depends(get_db)) -> CandidateIntelligenceService:
    return CandidateIntelligenceService(db)


# ─── 1. POST /resumes/parse ────────────────────────────────────────────────

@router.post("/parse")
async def parse_resume_upload(
    file: UploadFile = File(...),
    service: ResumeService = Depends(_get_resume_service),
    current_user: User = Depends(require_role("candidate", "recruiter", "admin", "super_admin")),
):
    """Upload and extract structured information from PDF or DOCX resume."""
    profile = (
        await service.session.execute(
            __import__("sqlalchemy").select(CandidateProfile).where(CandidateProfile.user_id == current_user.id)
        )
    ).scalar_one_or_none()

    if not profile:
        profile = CandidateProfile(user_id=current_user.id)
        service.session.add(profile)
        await service.session.flush()

    try:
        content = await file.read()
        resume = await service.upload_resume(
            user_id=current_user.id,
            profile_id=profile.id,
            file_content=content,
            original_filename=file.filename or "resume.pdf",
        )
        await service.process_resume(resume.id)
        await service.session.commit()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    parsed = await service.get_parsed_data(resume.id, current_user.id)
    return {
        "resume_id": str(resume.id),
        "filename": resume.original_filename,
        "version": resume.version,
        "status": resume.status.value,
        "parsed_data": parsed,
    }


# ─── 2. GET /resumes/{resume_id}/analysis ──────────────────────────────────

@router.get("/{resume_id}/analysis")
async def get_resume_analysis(
    resume_id: uuid.UUID,
    service: ResumeService = Depends(_get_resume_service),
    current_user: User = Depends(require_role("candidate", "recruiter", "hr", "admin", "super_admin")),
):
    """Get actionable resume quality analysis, missing sections, and ATS alignment."""
    resume = await service.resume_repo.get(resume_id)
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    user_role_names = [r.name for r in current_user.roles] if hasattr(current_user, "roles") else []
    if "admin" not in user_role_names and "super_admin" not in user_role_names:
        if "candidate" in user_role_names:
            if resume.user_id != current_user.id:
                raise HTTPException(status_code=404, detail="Resume not found")
        else:
            # Recruiter / HR: must have application from this candidate to their accessible job
            try:
                await authorize_candidate_access(service.session, resume.user_id, current_user)
            except CandidateNotAccessibleError:
                raise HTTPException(status_code=403, detail="You do not have access to this candidate's resume")

    analysis = await service.get_analysis(resume_id, resume.user_id)
    if not analysis:
        # Generate on demand if missing
        parsed = await service.parsed_data_repo.get_by_resume(resume_id)
        if not parsed:
            raise HTTPException(status_code=404, detail="Parsed data not found for resume")
        from app.services.candidate.resume_analysis import ResumeAnalysisEngine
        analysis = ResumeAnalysisEngine.analyze(parsed.parsed_json or {})

    return analysis


# ─── 3. GET /resumes/{resume_id}/versions ──────────────────────────────────

@router.get("/{resume_id}/versions")
async def get_resume_versions(
    resume_id: uuid.UUID,
    service: ResumeService = Depends(_get_resume_service),
    intel_service: CandidateIntelligenceService = Depends(_get_intel_service),
    current_user: User = Depends(require_role("candidate", "recruiter", "admin", "super_admin")),
):
    """List resume upload history and comparison against previous version."""
    resume = await service.resume_repo.get(resume_id)
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    user_role_names = [r.name for r in current_user.roles] if hasattr(current_user, "roles") else []
    target_user_id = current_user.id
    if "admin" not in user_role_names and "super_admin" not in user_role_names:
        if "candidate" in user_role_names:
            if resume.user_id != current_user.id:
                raise HTTPException(status_code=404, detail="Resume not found")
        else:
            try:
                await authorize_candidate_access(service.session, resume.user_id, current_user)
            except CandidateNotAccessibleError:
                raise HTTPException(status_code=403, detail="You do not have access to this candidate's resume")
            target_user_id = resume.user_id
    elif resume:
        target_user_id = resume.user_id

    resumes = await service.resume_repo.list_by_user(target_user_id)
    version_items = [
        {
            "id": str(r.id),
            "filename": r.original_filename,
            "version": r.version,
            "is_primary": r.is_primary,
            "status": r.status.value,
            "created_at": r.created_at,
        }
        for r in resumes
    ]

    compare_report = None
    try:
        compare_report = await intel_service.compare_versions(resume_id, target_user_id)
    except Exception:
        pass

    return {
        "current_resume_id": str(resume_id),
        "versions": version_items,
        "comparison": compare_report,
    }


# ─── 4. POST /resumes/{resume_id}/accept-parsed-data ───────────────────────

@router.post("/{resume_id}/accept-parsed-data")
async def accept_and_sync_parsed_data(
    resume_id: uuid.UUID,
    update_data: UpdateParsedResumeDataRequest | None = None,
    service: ResumeService = Depends(_get_resume_service),
    intel_service: CandidateIntelligenceService = Depends(_get_intel_service),
    current_user: User = Depends(require_role("candidate", "admin", "super_admin")),
):
    """Candidate reviews, corrects, and confirms extracted resume details with profile sync."""
    resume = await service.resume_repo.get_by_user(resume_id, current_user.id)
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    if update_data:
        await service.update_parsed_data(
            resume_id=resume_id,
            user_id=current_user.id,
            update_data=update_data.model_dump(exclude_unset=True, exclude_none=True),
        )

    # Perform full profile synchronization across sections
    sync_diff = await intel_service.get_sync_diff(resume_id, current_user.id)
    if sync_diff and sync_diff.diffs:
        for d in sync_diff.diffs:
            try:
                from app.domain.candidate_schemas import SyncActionRequest
                req = SyncActionRequest(resume_id=resume_id, section=d.section)
                await intel_service.accept_sync(req, current_user.id)
            except Exception as e:
                logger.warning("Auto sync section %s warning: %s", d.section, e)

    await service.session.commit()
    updated_parsed = await service.get_parsed_data(resume_id, current_user.id)

    return {
        "message": "Parsed resume data accepted and candidate profile synchronized successfully.",
        "resume_id": str(resume_id),
        "synchronized_data": updated_parsed,
    }


# ─── 5. GET /resumes/{resume_id}/download & /resumes/{resume_id}/file ────────

@router.get("/{resume_id}/download")
@router.get("/{resume_id}/file")
async def download_resume_file(
    resume_id: uuid.UUID,
    inline: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("candidate", "recruiter", "hr", "admin", "super_admin")),
):
    """Secure endpoint for downloading or previewing candidate resume by resume_id."""
    result = await db.execute(select(Resume).where(Resume.id == resume_id))
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    # Access control
    user_roles = {ur.role.name for ur in current_user.roles}
    if "candidate" in user_roles and not any(r in user_roles for r in ("recruiter", "hr", "admin", "super_admin")):
        if resume.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Access denied to this resume")

    resolved_path = resolve_existing_file(
        stored_path_str=resume.storage_path,
        category="resumes",
        fallback_filename=f"{resume.id}.{resume.file_type}",
    )
    if not resolved_path:
        raise HTTPException(status_code=404, detail="Resume binary file not found on disk")

    return create_file_response(
        file_path=resolved_path,
        download_filename=resume.original_filename or f"resume_{resume.id}.pdf",
        media_type=resume.mime_type or "application/pdf",
        inline=inline,
    )

