"""Comprehensive tests for standardized deadline management across HireCraft AI."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.datetime_utils import (
    compute_assessment_deadline_status,
    compute_document_deadline_status,
    compute_interview_deadline_status,
    compute_job_deadline_status,
    compute_offer_deadline_status,
    compute_onboarding_task_status,
    ensure_utc,
    format_ist,
    today_ist,
)
from app.core.exceptions import ValidationError
from app.domain.application_assessment_schemas import ApplicationAssessmentAssignRequest
from app.domain.application_interview_schemas import (
    ApplicationInterviewRescheduleRequest,
    ApplicationInterviewScheduleRequest,
)
from app.domain.enums import (
    ApplicationStatus,
    AttemptStatus,
    DocumentType,
    DocumentVerificationStatus,
    InterviewStage,
    InterviewStatus,
    JobStatus,
    MembershipStatus,
    OfferStatus,
)
from app.domain.job_schemas import JobApplicationCreate, JobCreate, JobUpdate
from app.domain.models import (
    Assessment,
    AssessmentQuestion,
    CandidateAssessment,
    CandidateDocument,
    Employee,
    Interview,
    Job,
    JobApplication,
    JobOffer,
    Notification,
    OnboardingTask,
    Organization,
    OrganizationMembership,
    Role,
    User,
    UserRole,
)
from app.domain.post_hiring_schemas import (
    DocumentDeadlineUpdateRequest,
    EmployeeUpdateRequest,
    JobOfferCandidateResponseRequest,
    JobOfferCreateRequest,
    OnboardingTaskUpdateRequest,
)
from app.services.assessment.application_assessment_service import (
    ApplicationAssessmentIntegrationService,
)
from app.services.assessment.assessment_service import AssessmentService
from app.services.interview.application_interview_service import (
    ApplicationInterviewIntegrationService,
)
from app.services.jobs.candidate_job_service import CandidateJobService
from app.services.jobs.recruiter_job_service import RecruiterJobService
from app.services.notifications.deadline_notification_service import (
    DeadlineNotificationService,
)
from app.services.post_hiring.post_hiring_service import PostHiringService


async def _ensure_role(session: AsyncSession, name: str) -> Role:
    role = (await session.execute(select(Role).where(Role.name == name))).scalar_one_or_none()
    if not role:
        role = Role(name=name, description=f"{name} role")
        session.add(role)
        await session.flush()
    return role


async def _setup_org_and_users(session: AsyncSession):
    org = Organization(name="Deadline Test Org", slug=f"dl-org-{uuid.uuid4().hex[:8]}")
    session.add(org)
    await session.flush()

    recruiter_role = await _ensure_role(session, "recruiter")
    hr_role = await _ensure_role(session, "hr_manager")
    cand_role = await _ensure_role(session, "candidate")

    recruiter = User(
        id=uuid.uuid4(),
        email=f"rec_{uuid.uuid4().hex[:6]}@dl.test",
        full_name="Recruiter DL",
        password_hash="hash",
        is_active=True,
    )
    hr_user = User(
        id=uuid.uuid4(),
        email=f"hr_{uuid.uuid4().hex[:6]}@dl.test",
        full_name="HR DL",
        password_hash="hash",
        is_active=True,
    )
    candidate = User(
        id=uuid.uuid4(),
        email=f"cand_{uuid.uuid4().hex[:6]}@dl.test",
        full_name="Candidate DL",
        password_hash="hash",
        is_active=True,
    )
    session.add_all([recruiter, hr_user, candidate])
    await session.flush()

    session.add_all([
        UserRole(user_id=recruiter.id, role_id=recruiter_role.id),
        UserRole(user_id=hr_user.id, role_id=hr_role.id),
        UserRole(user_id=candidate.id, role_id=cand_role.id),
        OrganizationMembership(
            organization_id=org.id,
            user_id=recruiter.id,
            role="recruiter",
            status=MembershipStatus.ACTIVE.value,
        ),
        OrganizationMembership(
            organization_id=org.id,
            user_id=hr_user.id,
            role="hr_manager",
            status=MembershipStatus.ACTIVE.value,
        ),
    ])
    await session.flush()
    return org, recruiter, hr_user, candidate


def test_datetime_utils_ist_and_statuses():
    today = today_ist()
    now = datetime.now(timezone.utc)

    # Naive UTC -> aware UTC
    naive = datetime(2026, 12, 26, 18, 29, 0)
    aware = ensure_utc(naive)
    assert aware is not None and aware.tzinfo is not None
    formatted = format_ist(aware)
    assert formatted is not None and "26 Dec 2026" in formatted and "IST" in formatted

    # Job statuses
    assert compute_job_deadline_status("draft", None, ref_date=today) == "draft"
    assert compute_job_deadline_status("published", today + timedelta(days=10), ref_date=today) == "open"
    assert compute_job_deadline_status("published", today + timedelta(days=2), ref_date=today) == "closing_soon"
    assert compute_job_deadline_status("published", today, ref_date=today) == "closing_soon"
    assert compute_job_deadline_status("published", today - timedelta(days=1), ref_date=today) == "closed"

    # Interview statuses
    assert compute_interview_deadline_status(
        "scheduled", now + timedelta(hours=12), now + timedelta(hours=24), ref_dt=now
    ) == "upcoming"
    assert compute_interview_deadline_status(
        "scheduled", now - timedelta(hours=5), now - timedelta(hours=1), ref_dt=now
    ) == "overdue"
    assert compute_interview_deadline_status(
        "completed", now - timedelta(hours=5), now - timedelta(hours=1), ref_dt=now
    ) == "completed"

    # Assessment statuses
    assert compute_assessment_deadline_status("assigned", now + timedelta(days=2), ref_dt=now) == "pending"
    assert compute_assessment_deadline_status("assigned", now - timedelta(minutes=5), ref_dt=now) == "overdue"
    assert compute_assessment_deadline_status("completed", now - timedelta(days=1), ref_dt=now) == "submitted"
    assert compute_assessment_deadline_status("in_progress", now + timedelta(days=1), expires_at=now - timedelta(seconds=1), ref_dt=now) == "expired"

    # Offer statuses
    assert compute_offer_deadline_status("sent", now + timedelta(hours=12), ref_dt=now) == "expiring_soon"
    assert compute_offer_deadline_status("sent", now - timedelta(minutes=1), ref_dt=now) == "expired"
    assert compute_offer_deadline_status("accepted", now - timedelta(days=5), ref_dt=now) == "accepted"

    # Document statuses
    assert compute_document_deadline_status("not_submitted", now - timedelta(hours=1), ref_dt=now) == ("overdue", True)
    assert compute_document_deadline_status(
        "not_submitted", now - timedelta(hours=1), extension_granted_until=now + timedelta(days=3), ref_dt=now
    )[1] is False
    assert compute_document_deadline_status("verified", now - timedelta(days=5), ref_dt=now) == ("verified", False)

    # Onboarding tasks: completed NEVER marked overdue
    assert compute_onboarding_task_status(True, "completed", now - timedelta(days=5), ref_dt=now) == ("completed", False)
    assert compute_onboarding_task_status(False, "not_started", now - timedelta(hours=2), ref_dt=now) == ("overdue", True)


@pytest.mark.asyncio
async def test_application_deadline_publishing_and_enforcement(session: AsyncSession):
    org, recruiter, _, candidate = await _setup_org_and_users(session)
    rec_svc = RecruiterJobService(session)
    cand_svc = CandidateJobService(session)
    today = today_ist()

    # 1. Draft allowed without deadline
    draft = await rec_svc.create_job(
        recruiter.id,
        JobCreate(
            title="Draft Role",
            company="Test Co",
            employment_type="full_time",
            location="Remote",
            description="Draft description",
            status=JobStatus.DRAFT,
        ),
        organization_id=org.id,
    )
    assert draft.application_deadline is None

    # 2. Cannot publish draft with missing deadline
    with pytest.raises(ValidationError, match="deadline"):
        await rec_svc.change_job_status(draft.id, recruiter.id, "published")

    # 3. Cannot create published job without deadline
    with pytest.raises(ValidationError, match="deadline"):
        await rec_svc.create_job(
            recruiter.id,
            JobCreate(
                title="No Deadline Pub",
                company="Test Co",
                employment_type="full_time",
                location="Remote",
                description="Desc",
                status=JobStatus.PUBLISHED,
            ),
            organization_id=org.id,
        )

    # 4. Cannot set deadline in the past
    with pytest.raises(ValidationError, match="past"):
        await rec_svc.update_job(
            draft.id,
            recruiter.id,
            JobUpdate(application_deadline=today - timedelta(days=1)),
        )

    # 5. Valid future deadline allows publishing and applying
    pub = await rec_svc.create_job(
        recruiter.id,
        JobCreate(
            title="Open Role",
            company="Test Co",
            employment_type="full_time",
            location="Remote",
            description="Desc",
            status=JobStatus.PUBLISHED,
            application_deadline=today + timedelta(days=5),
        ),
        organization_id=org.id,
    )
    app = await cand_svc.apply(candidate.id, JobApplicationCreate(job_id=pub.id))
    assert app.id is not None

    # 6. After deadline expires, new candidate cannot apply
    cand2 = User(
        id=uuid.uuid4(),
        email=f"cand2_{uuid.uuid4().hex[:6]}@dl.test",
        full_name="Candidate Two",
        password_hash="hash",
        is_active=True,
    )
    session.add(cand2)
    await session.flush()
    pub.application_deadline = today - timedelta(days=1)
    await session.flush()

    with pytest.raises(ValueError, match="deadline"):
        await cand_svc.apply(cand2.id, JobApplicationCreate(job_id=pub.id))


@pytest.mark.asyncio
async def test_interview_completion_deadline_validation(session: AsyncSession):
    org, recruiter, _, candidate = await _setup_org_and_users(session)
    today = today_ist()
    job = Job(
        organization_id=org.id,
        recruiter_id=recruiter.id,
        title="Backend Engineer",
        company="Test Co",
        employment_type="full_time",
        location="Remote",
        description="Role",
        status=JobStatus.PUBLISHED.value,
        application_deadline=today + timedelta(days=10),
    )
    session.add(job)
    await session.flush()
    app = JobApplication(job_id=job.id, candidate_id=candidate.id, status=ApplicationStatus.SHORTLISTED.value)
    session.add(app)
    await session.flush()

    svc = ApplicationInterviewIntegrationService(session)
    now = datetime.now(timezone.utc)

    # Past schedule rejected
    with pytest.raises(ValidationError, match="past"):
        await svc.schedule(
            app.id,
            ApplicationInterviewScheduleRequest(
                scheduled_at=now - timedelta(hours=2),
                completion_deadline=now + timedelta(days=1),
                duration_minutes=45,
                stage=InterviewStage.RECRUITER,
            ),
            recruiter,
        )

    # Deadline earlier than scheduled_at rejected
    with pytest.raises(ValidationError, match="earlier"):
        await svc.schedule(
            app.id,
            ApplicationInterviewScheduleRequest(
                scheduled_at=now + timedelta(days=2),
                completion_deadline=now + timedelta(days=1),
                duration_minutes=45,
                stage=InterviewStage.RECRUITER,
            ),
            recruiter,
        )

    # Valid schedule with separate completion_deadline succeeds
    scheduled_at = now + timedelta(days=1)
    completion_dl = now + timedelta(days=3)
    res = await svc.schedule(
        app.id,
        ApplicationInterviewScheduleRequest(
            scheduled_at=scheduled_at,
            completion_deadline=completion_dl,
            duration_minutes=60,
            stage=InterviewStage.RECRUITER,
        ),
        recruiter,
    )
    iv = await session.get(Interview, res.interview_id)
    assert iv is not None
    assert iv.scheduled_at is not None and iv.completion_deadline is not None
    assert ensure_utc(iv.completion_deadline) > ensure_utc(iv.scheduled_at)

    # Reschedule past existing completion_deadline rejected unless deadline updated
    with pytest.raises(ValidationError, match="earlier"):
        await svc.reschedule(
            app.id,
            iv.id,
            ApplicationInterviewRescheduleRequest(scheduled_at=now + timedelta(days=5)),
            recruiter,
        )


@pytest.mark.asyncio
async def test_assessment_submission_deadline_preserves_attempt_timer(session: AsyncSession):
    org, recruiter, _, candidate = await _setup_org_and_users(session)
    today = today_ist()
    job = Job(
        organization_id=org.id,
        recruiter_id=recruiter.id,
        title="Fullstack Dev",
        company="Test Co",
        employment_type="full_time",
        location="Remote",
        description="Role",
        status=JobStatus.PUBLISHED.value,
        application_deadline=today + timedelta(days=10),
    )
    session.add(job)
    await session.flush()
    app = JobApplication(job_id=job.id, candidate_id=candidate.id, status=ApplicationStatus.SHORTLISTED.value)
    session.add(app)
    assessment = Assessment(
        title="Python Tech Test",
        job_id=job.id,
        created_by=recruiter.id,
        mode="technical",
        status="published",
        duration_minutes=60,
        passing_score=60,
        allowed_attempts=2,
    )
    session.add_all([app, assessment])
    await session.flush()
    session.add(
        AssessmentQuestion(
            assessment_id=assessment.id,
            question_type="mcq",
            skill="python",
            topic="basics",
            difficulty="easy",
            question_text="What is len([1,2])?",
            content={"options": ["1", "2", "3"]},
            correct_answer={"option_index": 1},
            points=1.0,
            order_index=0,
        )
    )
    await session.flush()

    assign_svc = ApplicationAssessmentIntegrationService(session)
    take_svc = AssessmentService(session)
    now = datetime.now(timezone.utc)

    # Reject past submission deadline on assign
    with pytest.raises(ValidationError, match="past"):
        await assign_svc.assign(
            app.id,
            ApplicationAssessmentAssignRequest(
                assessment_id=assessment.id,
                submission_deadline=now - timedelta(hours=1),
            ),
            recruiter,
        )

    # Assign with future submission deadline (3 days from now)
    sub_dl = now + timedelta(days=3)
    assigned = await assign_svc.assign(
        app.id,
        ApplicationAssessmentAssignRequest(
            assessment_id=assessment.id,
            submission_deadline=sub_dl,
        ),
        recruiter,
    )
    assert assigned.submission_deadline is not None

    # Starting before deadline preserves duration-based expires_at (60 min), distinct from submission_deadline
    started = await take_svc.start_attempt(assessment.id, candidate.id)
    attempt = await session.get(CandidateAssessment, started["attempt_id"])
    assert attempt is not None
    dur_seconds = (ensure_utc(attempt.expires_at) - ensure_utc(attempt.started_at)).total_seconds()
    assert 3590 <= dur_seconds <= 3610
    assert ensure_utc(attempt.submission_deadline) > ensure_utc(attempt.expires_at)

    # Cannot start an assigned attempt whose submission deadline has already passed
    expired_attempt = CandidateAssessment(
        assessment_id=assessment.id,
        candidate_id=candidate.id,
        application_id=app.id,
        attempt_number=2,
        status=AttemptStatus.ASSIGNED.value,
        submission_deadline=now - timedelta(minutes=10),
    )
    session.add(expired_attempt)
    await session.flush()
    with pytest.raises(ValueError, match="SUBMISSION_DEADLINE_PASSED"):
        await take_svc.start_attempt(assessment.id, candidate.id)


@pytest.mark.asyncio
async def test_offer_document_onboarding_and_notifications(session: AsyncSession):
    org, recruiter, hr_user, candidate = await _setup_org_and_users(session)
    today = today_ist()
    now = datetime.now(timezone.utc)
    job = Job(
        organization_id=org.id,
        recruiter_id=recruiter.id,
        title="Platform Engineer",
        company="Test Co",
        employment_type="full_time",
        location="Bengaluru",
        description="Role",
        status=JobStatus.PUBLISHED.value,
        application_deadline=today + timedelta(days=2),  # closing soon
    )
    session.add(job)
    await session.flush()
    app = JobApplication(job_id=job.id, candidate_id=candidate.id, status=ApplicationStatus.SELECTED.value)
    session.add(app)
    await session.flush()

    ph_svc = PostHiringService(session)

    # Offer expiry in past rejected
    with pytest.raises(ValidationError, match="past"):
        await ph_svc.create_offer(
            hr_user,
            JobOfferCreateRequest(
                application_id=app.id,
                designation="Platform Engineer",
                department="Engineering",
                offered_salary=100000,
                work_location="Bengaluru",
                joining_date=now + timedelta(days=20),
                offer_expiry_date=now - timedelta(days=1),
            ),
        )

    # Valid offer created & sent, then expires -> candidate cannot accept
    offer = await ph_svc.create_offer(
        hr_user,
        JobOfferCreateRequest(
            application_id=app.id,
            designation="Platform Engineer",
            department="Engineering",
            offered_salary=100000,
            work_location="Bengaluru",
            joining_date=now + timedelta(days=20),
            offer_expiry_date=now + timedelta(hours=24),
            send_immediately=True,
        ),
    )
    assert offer.deadline_status == "expiring_soon"

    offer_row = await session.get(JobOffer, offer.id)
    offer_row.offer_expiry_date = now - timedelta(minutes=5)
    await session.commit()
    with pytest.raises(ValidationError, match="expired"):
        await ph_svc.candidate_respond_offer(
            candidate, offer.id, JobOfferCandidateResponseRequest(action="accept")
        )

    # Document deadline enforcement + HR extension
    doc = CandidateDocument(
        application_id=app.id,
        candidate_id=candidate.id,
        organization_id=org.id,
        document_type=DocumentType.GOV_ID.value,
        document_title="Passport",
        status=DocumentVerificationStatus.NOT_SUBMITTED.value,
        submission_deadline=now - timedelta(hours=2),
    )
    session.add(doc)
    await session.commit()

    with pytest.raises(ValidationError, match="deadline"):
        await ph_svc.candidate_upload_document(
            candidate_user=candidate,
            application_id=app.id,
            document_type=DocumentType.GOV_ID.value,
            document_title="Passport",
            file_bytes=b"%PDF-1.4 test",
            file_name="passport.pdf",
            mime_type="application/pdf",
        )

    # HR grants extension -> upload allowed again
    ext_res = await ph_svc.update_document_deadline(
        hr_user,
        doc.id,
        DocumentDeadlineUpdateRequest(extension_granted_until=now + timedelta(days=3)),
    )
    assert ext_res.is_overdue is False

    # Onboarding task deadline validation & completed never overdue
    emp = Employee(
        employee_id=f"EMP-{uuid.uuid4().hex[:6]}",
        user_id=candidate.id,
        application_id=app.id,
        organization_id=org.id,
        designation="Platform Engineer",
        department="Engineering",
        work_location="Bengaluru",
        joining_date=now + timedelta(days=10),
        onboarding_deadline=now + timedelta(days=15),
    )
    session.add(emp)
    await session.flush()
    t_done = OnboardingTask(
        employee_id=emp.id,
        organization_id=org.id,
        title="Sign NDA",
        is_completed=True,
        deadline=now - timedelta(days=2),
    )
    t_overdue = OnboardingTask(
        employee_id=emp.id,
        organization_id=org.id,
        title="Laptop Setup",
        is_completed=False,
        deadline=now - timedelta(hours=5),
    )
    session.add_all([t_done, t_overdue])
    await session.commit()

    emp_res = await ph_svc.update_employee(
        hr_user, emp.id, EmployeeUpdateRequest(onboarding_deadline=now + timedelta(days=20))
    )
    assert emp_res.onboarding_progress_percent == 50
    assert emp_res.overdue_tasks == 1
    by_title = {t.title: t for t in emp_res.tasks}
    assert by_title["Sign NDA"].is_overdue is False
    assert by_title["Laptop Setup"].is_overdue is True

    # Past task deadline update rejected
    with pytest.raises(ValidationError, match="past"):
        await ph_svc.update_onboarding_task(
            hr_user, t_overdue.id, OnboardingTaskUpdateRequest(deadline=now - timedelta(days=1))
        )

    # Deduplicated deadline notifications
    notif_svc = DeadlineNotificationService(session)
    first_run = await notif_svc.scan_and_notify(ref_dt=now, ref_date=today)
    assert first_run["application_upcoming"] >= 1
    assert first_run["onboarding_overdue"] >= 1
    second_run = await notif_svc.scan_and_notify(ref_dt=now, ref_date=today)
    assert sum(second_run.values()) == 0
