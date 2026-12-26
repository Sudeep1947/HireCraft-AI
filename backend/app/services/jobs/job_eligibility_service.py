import logging
import uuid
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.datetime_utils import (
    IST,
    compute_job_deadline_status,
    today_ist,
)
from app.domain.enums import ApplicationStatus, JobStatus
from app.domain.models import Job, JobApplication

logger = logging.getLogger(__name__)

BUSINESS_TIMEZONE = IST


@dataclass
class JobEligibilityResult:
    is_eligible: bool
    can_apply: bool
    reason_code: str
    message: str
    deadline: date | None
    deadline_passed: bool
    application_availability: str  # "open", "closed", "paused", "unavailable"
    job_status: str
    has_applied: bool = False
    existing_application_id: uuid.UUID | None = None
    existing_application_status: str | None = None
    deadline_status: str = "open"  # "open", "closing_soon", "closed", "paused", "draft"

    def to_dict(self) -> dict:
        return {
            "is_eligible": self.is_eligible,
            "can_apply": self.can_apply,
            "reason_code": self.reason_code,
            "message": self.message,
            "deadline": self.deadline.isoformat() if self.deadline else None,
            "deadline_passed": self.deadline_passed,
            "application_availability": self.application_availability,
            "deadline_status": self.deadline_status,
            "job_status": self.job_status,
            "has_applied": self.has_applied,
            "existing_application_id": str(self.existing_application_id) if self.existing_application_id else None,
            "existing_application_status": self.existing_application_status,
        }


def get_current_business_date() -> date:
    """Returns today's date in the business timezone (Asia/Kolkata)."""
    return today_ist()


def is_deadline_expired(deadline: date | None, current_date: date | None = None) -> bool:
    """
    Checks if an application deadline has expired.
    
    Business Rule:
    The deadline date is INCLUSIVE in Asia/Kolkata timezone.
    If the deadline is 14 November 2026, candidates can apply throughout 14 November
    (up until 11:59:59 PM IST). It expires automatically at 12:00 AM IST on 15 November.
    
    Therefore, expired if current_date > deadline.
    """
    if deadline is None:
        return True  # Missing deadline is treated as closed/unavailable by default
    if current_date is None:
        current_date = get_current_business_date()
    return current_date > deadline


class JobEligibilityService:
    """Centralized service for job application eligibility validation and enforcement."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def evaluate_eligibility(
        self,
        job_or_id: Job | uuid.UUID,
        candidate_id: uuid.UUID | None = None,
        for_update: bool = False,
    ) -> JobEligibilityResult:
        """
        Centrally determines whether a candidate can apply for a given job.
        
        Evaluates:
        1. Job existence
        2. Job publication status (must not be draft, archived, or unpublished)
        3. Manual closure status
        4. Paused status
        5. Application deadline configuration
        6. Inclusive deadline expiration in Asia/Kolkata
        7. Existing candidate applications (duplicate prevention)
        """
        # 1. Resolve Job
        if isinstance(job_or_id, Job):
            job = job_or_id
        else:
            stmt = select(Job).where(Job.id == job_or_id)
            if for_update:
                try:
                    bind = self.session.get_bind()
                    dialect_name = getattr(getattr(bind, "dialect", None), "name", None)
                except Exception:
                    dialect_name = None
                if dialect_name and dialect_name != "sqlite":
                    stmt = stmt.with_for_update()
            res = await self.session.execute(stmt)
            job = res.scalar_one_or_none()

        if not job:
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="NOT_FOUND",
                message="Job position was not found.",
                deadline=None,
                deadline_passed=False,
                application_availability="unavailable",
                job_status="not_found",
            )

        status_str = str(job.status.value if hasattr(job.status, "value") else job.status).lower()
        today = get_current_business_date()
        deadline = job.application_deadline
        deadline_passed = is_deadline_expired(deadline, today) if deadline else True

        # Check existing application if candidate_id provided
        has_applied = False
        existing_app_id = None
        existing_app_status = None
        if candidate_id:
            app_stmt = (
                select(JobApplication)
                .where(
                    JobApplication.job_id == job.id,
                    JobApplication.candidate_id == candidate_id,
                )
            )
            app_res = await self.session.execute(app_stmt)
            existing_app = app_res.scalar_one_or_none()
            if existing_app and existing_app.status != ApplicationStatus.WITHDRAWN.value:
                has_applied = True
                existing_app_id = existing_app.id
                existing_app_status = existing_app.status

        # Case 5: Job Unpublished / Draft / Archived
        if job.is_archived or status_str in ("draft", "archived", "unpublished"):
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="JOB_UNAVAILABLE",
                message="This position is currently unavailable.",
                deadline=deadline,
                deadline_passed=deadline_passed,
                application_availability="unavailable",
                job_status=status_str,
                has_applied=has_applied,
                existing_application_id=existing_app_id,
                existing_application_status=existing_app_status,
                deadline_status="draft" if status_str in ("draft", "unpublished") else "closed",
            )

        # Case 3: Job Paused
        if status_str == "paused":
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="JOB_PAUSED",
                message="Applications for this position are temporarily paused.",
                deadline=deadline,
                deadline_passed=deadline_passed,
                application_availability="paused",
                job_status=status_str,
                has_applied=has_applied,
                existing_application_id=existing_app_id,
                existing_application_status=existing_app_status,
                deadline_status="paused",
            )

        # Case 4: Job Manually Closed
        if status_str == "closed":
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="JOB_CLOSED",
                message="This position is no longer accepting applications.",
                deadline=deadline,
                deadline_passed=deadline_passed,
                application_availability="closed",
                job_status=status_str,
                has_applied=has_applied,
                existing_application_id=existing_app_id,
                existing_application_status=existing_app_status,
                deadline_status="closed",
            )

        # Case 6: Deadline Missing
        if deadline is None:
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="DEADLINE_MISSING",
                message="The application deadline is currently unavailable. Please contact the recruiter.",
                deadline=None,
                deadline_passed=True,
                application_availability="closed",
                job_status=status_str,
                has_applied=has_applied,
                existing_application_id=existing_app_id,
                existing_application_status=existing_app_status,
                deadline_status="closed",
            )

        # Case 2: Deadline Passed (Inclusive Asia/Kolkata check)
        if deadline_passed:
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="DEADLINE_PASSED",
                message="The application deadline for this position has passed. New applications are no longer accepted.",
                deadline=deadline,
                deadline_passed=True,
                application_availability="closed",
                job_status=status_str,
                has_applied=has_applied,
                existing_application_id=existing_app_id,
                existing_application_status=existing_app_status,
                deadline_status="closed",
            )

        # Case 7: Candidate Already Applied
        dl_status = compute_job_deadline_status(
            status_str, deadline, is_archived=job.is_archived, ref_date=today
        )
        if has_applied:
            return JobEligibilityResult(
                is_eligible=False,
                can_apply=False,
                reason_code="ALREADY_APPLIED",
                message="You have already applied for this job.",
                deadline=deadline,
                deadline_passed=False,
                application_availability="open",
                job_status=status_str,
                has_applied=True,
                existing_application_id=existing_app_id,
                existing_application_status=existing_app_status,
                deadline_status=dl_status,
            )

        # Case 1: Valid Job, Published, Active, Deadline Not Passed
        return JobEligibilityResult(
            is_eligible=True,
            can_apply=True,
            reason_code="ELIGIBLE",
            message=(
                "Applications are closing soon for this position."
                if dl_status == "closing_soon"
                else "Applications are currently open for this position."
            ),
            deadline=deadline,
            deadline_passed=False,
            application_availability="open",
            job_status=status_str,
            has_applied=False,
            deadline_status=dl_status,
        )
