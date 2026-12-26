"""Idempotent deadline notification scanner using the existing Notification model.

Uses deterministic ``Notification.dedupe_key`` values (unique column already
present on ``notifications``) so repeated runs across Celery beats or manual
triggers never create duplicate alerts.
"""

from __future__ import annotations

import logging
import uuid
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.datetime_utils import (
    CLOSING_SOON_DAYS,
    DOCUMENT_DUE_SOON_HOURS,
    OFFER_EXPIRING_SOON_HOURS,
    TASK_DUE_SOON_HOURS,
    UPCOMING_WARNING_HOURS,
    ensure_utc,
    format_ist,
    now_utc,
    today_ist,
)
from app.domain.enums import (
    AttemptStatus,
    DocumentVerificationStatus,
    InterviewStatus,
    JobStatus,
    NotificationType,
    OfferStatus,
)
from app.domain.models import (
    Assessment,
    CandidateAssessment,
    CandidateDocument,
    Employee,
    Interview,
    Job,
    JobOffer,
    Notification,
    OnboardingTask,
)

logger = logging.getLogger(__name__)


class DeadlineNotificationService:
    """Scans recruitment deadlines and emits deduplicated Notification rows."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _emit(
        self,
        *,
        user_id: uuid.UUID | None,
        title: str,
        message: str,
        notification_type: NotificationType,
        dedupe_key: str,
        action_link: str | None = None,
    ) -> bool:
        if not user_id:
            return False
        existing = (
            await self.session.execute(
                select(Notification.id).where(Notification.dedupe_key == dedupe_key)
            )
        ).scalar_one_or_none()
        if existing is not None:
            return False
        self.session.add(
            Notification(
                user_id=user_id,
                title=title,
                message=message,
                notification_type=notification_type.value,
                dedupe_key=dedupe_key,
                action_link=action_link,
                is_read=False,
            )
        )
        return True

    async def scan_and_notify(
        self,
        *,
        ref_dt: datetime | None = None,
        ref_date: date | None = None,
    ) -> dict[str, int]:
        """Run all 6 deadline checks and return counts of newly emitted alerts."""
        now = ensure_utc(ref_dt) or now_utc()
        today = ref_date or today_ist()

        counts = {
            "application_upcoming": 0,
            "application_closed": 0,
            "interview_upcoming": 0,
            "interview_overdue": 0,
            "assessment_upcoming": 0,
            "assessment_overdue": 0,
            "offer_expiring": 0,
            "offer_expired": 0,
            "document_upcoming": 0,
            "document_overdue": 0,
            "onboarding_upcoming": 0,
            "onboarding_overdue": 0,
        }

        await self._check_job_deadlines(today, counts)
        await self._check_interview_deadlines(now, counts)
        await self._check_assessment_deadlines(now, counts)
        await self._check_offer_deadlines(now, counts)
        await self._check_document_deadlines(now, counts)
        await self._check_onboarding_deadlines(now, counts)

        await self.session.flush()
        return counts

    async def _check_job_deadlines(self, today: date, counts: dict[str, int]) -> None:
        jobs = (
            await self.session.execute(
                select(Job).where(
                    Job.status == JobStatus.PUBLISHED.value,
                    Job.is_archived.is_(False),
                    Job.application_deadline.is_not(None),
                )
            )
        ).scalars().all()

        for job in jobs:
            dl = job.application_deadline
            if dl is None:
                continue
            days_left = (dl - today).days
            if days_left < 0:
                if await self._emit(
                    user_id=job.recruiter_id,
                    title="Application Deadline Closed",
                    message=(
                        f"Applications for '{job.title}' closed after the deadline "
                        f"({format_ist(dl, include_time=False)})."
                    ),
                    notification_type=NotificationType.APPLICATION_DEADLINE,
                    dedupe_key=f"job_dl_closed:{job.id}:{dl.isoformat()}",
                    action_link=f"/recruiter/jobs/{job.id}",
                ):
                    counts["application_closed"] += 1
            elif days_left <= CLOSING_SOON_DAYS:
                if await self._emit(
                    user_id=job.recruiter_id,
                    title="Application Deadline Approaching",
                    message=(
                        f"Applications for '{job.title}' close on "
                        f"{format_ist(dl, include_time=False)} IST."
                    ),
                    notification_type=NotificationType.APPLICATION_DEADLINE,
                    dedupe_key=f"job_dl_soon:{job.id}:{dl.isoformat()}",
                    action_link=f"/recruiter/jobs/{job.id}",
                ):
                    counts["application_upcoming"] += 1

    async def _check_interview_deadlines(self, now: datetime, counts: dict[str, int]) -> None:
        interviews = (
            await self.session.execute(
                select(Interview).where(
                    Interview.status.in_(
                        [InterviewStatus.SCHEDULED.value, InterviewStatus.IN_PROGRESS.value]
                    ),
                    Interview.completion_deadline.is_not(None),
                )
            )
        ).scalars().all()

        warning_window = timedelta(hours=UPCOMING_WARNING_HOURS)
        for iv in interviews:
            dl = ensure_utc(iv.completion_deadline)
            if dl is None:
                continue
            dl_key = dl.strftime("%Y%m%d%H%M")
            if now > dl:
                for uid, role in ((iv.candidate_id, "cand"), (iv.recruiter_id, "staff")):
                    if await self._emit(
                        user_id=uid,
                        title="Interview Completion Deadline Exceeded",
                        message=(
                            f"The completion deadline for the interview "
                            f"({format_ist(dl)}) has passed."
                        ),
                        notification_type=NotificationType.INTERVIEW_DEADLINE,
                        dedupe_key=f"iv_dl_overdue:{iv.id}:{dl_key}:{role}",
                        action_link=f"/interviews/{iv.id}",
                    ):
                        counts["interview_overdue"] += 1
            elif (dl - now) <= warning_window:
                for uid, role in ((iv.candidate_id, "cand"), (iv.recruiter_id, "staff")):
                    if await self._emit(
                        user_id=uid,
                        title="Upcoming Interview Deadline",
                        message=(
                            f"Your interview must be completed by {format_ist(dl)}."
                        ),
                        notification_type=NotificationType.INTERVIEW_DEADLINE,
                        dedupe_key=f"iv_dl_soon:{iv.id}:{dl_key}:{role}",
                        action_link=f"/interviews/{iv.id}",
                    ):
                        counts["interview_upcoming"] += 1

    async def _check_assessment_deadlines(self, now: datetime, counts: dict[str, int]) -> None:
        attempts = (
            await self.session.execute(
                select(CandidateAssessment).where(
                    CandidateAssessment.status.in_(
                        [AttemptStatus.ASSIGNED.value, AttemptStatus.IN_PROGRESS.value]
                    ),
                    CandidateAssessment.submission_deadline.is_not(None),
                )
            )
        ).scalars().all()

        if not attempts:
            return
        assessment_ids = {a.assessment_id for a in attempts}
        titles = {
            a.id: a.title
            for a in (
                await self.session.execute(
                    select(Assessment).where(Assessment.id.in_(assessment_ids))
                )
            ).scalars().all()
        }

        warning_window = timedelta(hours=UPCOMING_WARNING_HOURS)
        for at in attempts:
            dl = ensure_utc(at.submission_deadline)
            if dl is None:
                continue
            title = titles.get(at.assessment_id, "Technical Assessment")
            dl_key = dl.strftime("%Y%m%d%H%M")
            if now > dl:
                if await self._emit(
                    user_id=at.candidate_id,
                    title="Assessment Submission Deadline Passed",
                    message=(
                        f"The submission deadline for '{title}' ({format_ist(dl)}) has passed."
                    ),
                    notification_type=NotificationType.ASSESSMENT_DEADLINE,
                    dedupe_key=f"assess_dl_overdue:{at.id}:{dl_key}:cand",
                    action_link="/candidate/assessments",
                ):
                    counts["assessment_overdue"] += 1
                if at.assigned_by:
                    await self._emit(
                        user_id=at.assigned_by,
                        title="Candidate Assessment Overdue",
                        message=(
                            f"Assigned assessment '{title}' passed its deadline ({format_ist(dl)})."
                        ),
                        notification_type=NotificationType.ASSESSMENT_DEADLINE,
                        dedupe_key=f"assess_dl_overdue:{at.id}:{dl_key}:staff",
                        action_link="/recruiter/jobs",
                    )
            elif (dl - now) <= warning_window:
                if await self._emit(
                    user_id=at.candidate_id,
                    title="Assessment Deadline Approaching",
                    message=(
                        f"Please submit '{title}' before {format_ist(dl)}."
                    ),
                    notification_type=NotificationType.ASSESSMENT_DEADLINE,
                    dedupe_key=f"assess_dl_soon:{at.id}:{dl_key}:cand",
                    action_link=at.assessment_link or "/candidate/assessments",
                ):
                    counts["assessment_upcoming"] += 1

    async def _check_offer_deadlines(self, now: datetime, counts: dict[str, int]) -> None:
        offers = (
            await self.session.execute(
                select(JobOffer).where(
                    JobOffer.status.in_(
                        [
                            OfferStatus.SENT.value,
                            OfferStatus.VIEWED.value,
                            OfferStatus.PENDING_APPROVAL.value,
                        ]
                    ),
                    JobOffer.offer_expiry_date.is_not(None),
                )
            )
        ).scalars().all()

        warning_window = timedelta(hours=OFFER_EXPIRING_SOON_HOURS)
        for offer in offers:
            exp = ensure_utc(offer.offer_expiry_date)
            if exp is None:
                continue
            exp_key = exp.strftime("%Y%m%d%H%M")
            if exp < now:
                offer.status = OfferStatus.EXPIRED.value
                if await self._emit(
                    user_id=offer.candidate_id,
                    title="Job Offer Expired",
                    message=(
                        f"Your offer for '{offer.designation}' expired on {format_ist(exp)}."
                    ),
                    notification_type=NotificationType.OFFER_EXPIRED,
                    dedupe_key=f"offer_expired:{offer.id}:candidate",
                    action_link="/candidate/offers?tab=offers",
                ):
                    counts["offer_expired"] += 1
                if offer.created_by_id:
                    await self._emit(
                        user_id=offer.created_by_id,
                        title="Issued Job Offer Expired",
                        message=(
                            f"The offer for '{offer.designation}' expired on {format_ist(exp)} "
                            "without a response."
                        ),
                        notification_type=NotificationType.OFFER_EXPIRED,
                        dedupe_key=f"offer_expired:{offer.id}:hr",
                        action_link="/hr/offers",
                    )
            elif (exp - now) <= warning_window:
                if await self._emit(
                    user_id=offer.candidate_id,
                    title="Job Offer Expiring Soon",
                    message=(
                        f"Your offer for '{offer.designation}' expires on {format_ist(exp)}. "
                        "Please accept or decline before expiry."
                    ),
                    notification_type=NotificationType.OFFER_EXPIRING,
                    dedupe_key=f"offer_expiring:{offer.id}:{exp_key}:cand",
                    action_link="/candidate/offers?tab=offers",
                ):
                    counts["offer_expiring"] += 1

    async def _check_document_deadlines(self, now: datetime, counts: dict[str, int]) -> None:
        docs = (
            await self.session.execute(
                select(CandidateDocument).where(
                    CandidateDocument.status.in_(
                        [
                            DocumentVerificationStatus.NOT_SUBMITTED.value,
                            DocumentVerificationStatus.RESUBMISSION_REQUIRED.value,
                            DocumentVerificationStatus.REJECTED.value,
                        ]
                    )
                )
            )
        ).scalars().all()

        warning_window = timedelta(hours=DOCUMENT_DUE_SOON_HOURS)
        for doc in docs:
            dl = ensure_utc(doc.extension_granted_until) or ensure_utc(doc.submission_deadline)
            if dl is None:
                continue
            dl_key = dl.strftime("%Y%m%d%H%M")
            if now > dl:
                if await self._emit(
                    user_id=doc.candidate_id,
                    title="Document Submission Deadline Exceeded",
                    message=(
                        f"The deadline to submit '{doc.document_title}' passed on "
                        f"{format_ist(dl)}. Please contact HR for an extension."
                    ),
                    notification_type=NotificationType.DOCUMENT_DEADLINE,
                    dedupe_key=f"doc_dl_overdue:{doc.id}:{dl_key}",
                    action_link="/candidate/offers?tab=documents",
                ):
                    counts["document_overdue"] += 1
            elif (dl - now) <= warning_window:
                if await self._emit(
                    user_id=doc.candidate_id,
                    title="Document Submission Deadline Approaching",
                    message=(
                        f"Please upload '{doc.document_title}' before {format_ist(dl)}."
                    ),
                    notification_type=NotificationType.DOCUMENT_DEADLINE,
                    dedupe_key=f"doc_dl_soon:{doc.id}:{dl_key}",
                    action_link="/candidate/offers?tab=documents",
                ):
                    counts["document_upcoming"] += 1

    async def _check_onboarding_deadlines(self, now: datetime, counts: dict[str, int]) -> None:
        tasks = (
            await self.session.execute(
                select(OnboardingTask).where(
                    OnboardingTask.is_completed.is_(False),
                    OnboardingTask.deadline.is_not(None),
                )
            )
        ).scalars().all()

        if not tasks:
            return
        emp_ids = {t.employee_id for t in tasks}
        emp_users = {
            e.id: e.user_id
            for e in (
                await self.session.execute(select(Employee).where(Employee.id.in_(emp_ids)))
            ).scalars().all()
        }

        warning_window = timedelta(hours=TASK_DUE_SOON_HOURS)
        for task in tasks:
            dl = ensure_utc(task.deadline)
            uid = emp_users.get(task.employee_id)
            if dl is None or not uid:
                continue
            dl_key = dl.strftime("%Y%m%d%H%M")
            if now > dl:
                if await self._emit(
                    user_id=uid,
                    title="Onboarding Task Overdue",
                    message=(
                        f"Your onboarding task '{task.title}' was due on {format_ist(dl)}."
                    ),
                    notification_type=NotificationType.ONBOARDING_DEADLINE,
                    dedupe_key=f"task_overdue:{task.id}:{dl_key}",
                    action_link="/candidate/offers?tab=onboarding",
                ):
                    counts["onboarding_overdue"] += 1
            elif (dl - now) <= warning_window:
                if await self._emit(
                    user_id=uid,
                    title="Upcoming Onboarding Task Deadline",
                    message=(
                        f"Reminder: '{task.title}' is due by {format_ist(dl)}."
                    ),
                    notification_type=NotificationType.ONBOARDING_DEADLINE,
                    dedupe_key=f"task_soon:{task.id}:{dl_key}",
                    action_link="/candidate/offers?tab=onboarding",
                ):
                    counts["onboarding_upcoming"] += 1
