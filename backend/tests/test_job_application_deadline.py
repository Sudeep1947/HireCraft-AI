import uuid
from datetime import date, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.enums import ApplicationStatus, JobStatus
from app.domain.models import Job, JobApplication, User
from app.services.jobs.job_eligibility_service import (
    BUSINESS_TIMEZONE,
    JobEligibilityService,
    get_current_business_date,
    is_deadline_expired,
)


@pytest.mark.asyncio
async def test_deadline_inclusive_asia_kolkata():
    """Verify inclusive date-only deadline handling in Asia/Kolkata timezone."""
    today_ist = get_current_business_date()

    # Case 1: Deadline is tomorrow -> Not expired
    tomorrow = today_ist + timedelta(days=1)
    assert not is_deadline_expired(tomorrow, today_ist)

    # Case 2: Deadline is TODAY -> MUST BE INCLUSIVE (Not expired!)
    assert not is_deadline_expired(today_ist, today_ist)

    # Case 3: Deadline was yesterday -> Expired!
    yesterday = today_ist - timedelta(days=1)
    assert is_deadline_expired(yesterday, today_ist)

    # Case 4: Missing deadline -> Expired / not open
    assert is_deadline_expired(None, today_ist)


@pytest.mark.asyncio
async def test_job_eligibility_all_cases(session: AsyncSession):
    """Verify centralized eligibility service across all 7 prompt cases."""
    service = JobEligibilityService(session)
    today = get_current_business_date()

    # Recruiter & Candidate setup
    recruiter = User(
        id=uuid.uuid4(),
        email="recruiter_test@hirecraft.ai",
        full_name="Recruiter Tester",
        password_hash="fake",
    )
    candidate = User(
        id=uuid.uuid4(),
        email="candidate_test@hirecraft.ai",
        full_name="Candidate Tester",
        password_hash="fake",
    )
    session.add_all([recruiter, candidate])
    await session.flush()

    # Case 1: Valid Published Job, Deadline Future -> Eligible
    job_open = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Open Software Engineer",
        company="HireCraft Tech",
        status=JobStatus.PUBLISHED.value,
        application_deadline=today + timedelta(days=5),
        description="Great engineering role",
        employment_type="full_time",
        location="Bengaluru, India",
        salary_currency="INR",
        required_skills=["Python", "FastAPI"],
    )
    session.add(job_open)

    # Case 2: Published Job, Deadline Passed -> Ineligible with exact message
    job_expired = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Expired Backend Engineer",
        company="HireCraft Tech",
        status=JobStatus.PUBLISHED.value,
        application_deadline=today - timedelta(days=1),
        description="Expired role",
        employment_type="full_time",
        location="Bengaluru, India",
        salary_currency="INR",
        required_skills=["Python"],
    )
    session.add(job_expired)

    # Case 3: Paused Job -> Ineligible with exact message
    job_paused = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Paused Tech Lead",
        company="HireCraft Tech",
        status="paused",
        application_deadline=today + timedelta(days=5),
        description="Paused role",
        employment_type="full_time",
        location="Bengaluru, India",
        salary_currency="INR",
        required_skills=["Architecture"],
    )
    session.add(job_paused)

    # Case 4: Manually Closed Job -> Ineligible with exact message
    job_closed = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Closed Staff Engineer",
        company="HireCraft Tech",
        status=JobStatus.CLOSED.value,
        application_deadline=today + timedelta(days=5),
        description="Closed role",
        employment_type="full_time",
        location="Bengaluru, India",
        salary_currency="INR",
        required_skills=["Leadership"],
    )
    session.add(job_closed)

    # Case 5: Draft / Unpublished Job -> Ineligible with exact message
    job_draft = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Draft Job",
        company="HireCraft Tech",
        status=JobStatus.DRAFT.value,
        application_deadline=today + timedelta(days=5),
        description="Draft role",
        employment_type="full_time",
        location="Bengaluru, India",
        salary_currency="INR",
        required_skills=["Go"],
    )
    session.add(job_draft)

    # Case 6: Missing Deadline -> Ineligible with exact message
    job_no_deadline = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Job Without Deadline",
        company="HireCraft Tech",
        status=JobStatus.PUBLISHED.value,
        application_deadline=None,
        description="No deadline configured",
        employment_type="full_time",
        location="Bengaluru, India",
        salary_currency="INR",
        required_skills=["Python"],
    )
    session.add(job_no_deadline)

    await session.flush()

    # --- Test Case 1: Valid job ---
    res1 = await service.evaluate_eligibility(job_open.id, candidate_id=candidate.id)
    assert res1.is_eligible is True
    assert res1.can_apply is True
    assert res1.reason_code == "ELIGIBLE"
    assert res1.application_availability == "open"

    # --- Test Case 2: Deadline Passed ---
    res2 = await service.evaluate_eligibility(job_expired.id, candidate_id=candidate.id)
    assert res2.is_eligible is False
    assert res2.can_apply is False
    assert res2.reason_code == "DEADLINE_PASSED"
    assert "The application deadline for this position has passed" in res2.message
    assert res2.application_availability == "closed"

    # --- Test Case 3: Paused Job ---
    res3 = await service.evaluate_eligibility(job_paused.id, candidate_id=candidate.id)
    assert res3.is_eligible is False
    assert res3.can_apply is False
    assert res3.reason_code == "JOB_PAUSED"
    assert "Applications for this position are temporarily paused" in res3.message
    assert res3.application_availability == "paused"

    # --- Test Case 4: Manually Closed Job ---
    res4 = await service.evaluate_eligibility(job_closed.id, candidate_id=candidate.id)
    assert res4.is_eligible is False
    assert res4.can_apply is False
    assert res4.reason_code == "JOB_CLOSED"
    assert "This position is no longer accepting applications" in res4.message
    assert res4.application_availability == "closed"

    # --- Test Case 5: Draft / Unpublished ---
    res5 = await service.evaluate_eligibility(job_draft.id, candidate_id=candidate.id)
    assert res5.is_eligible is False
    assert res5.can_apply is False
    assert res5.reason_code == "JOB_UNAVAILABLE"
    assert "This position is currently unavailable" in res5.message
    assert res5.application_availability == "unavailable"

    # --- Test Case 6: Missing Deadline ---
    res6 = await service.evaluate_eligibility(job_no_deadline.id, candidate_id=candidate.id)
    assert res6.is_eligible is False
    assert res6.can_apply is False
    assert res6.reason_code == "DEADLINE_MISSING"
    assert "The application deadline is currently unavailable" in res6.message

    # --- Test Case 7: Candidate Already Applied ---
    # Apply to job_open
    app = JobApplication(
        id=uuid.uuid4(),
        job_id=job_open.id,
        candidate_id=candidate.id,
        status=ApplicationStatus.APPLIED.value,
    )
    session.add(app)
    await session.flush()

    res7 = await service.evaluate_eligibility(job_open.id, candidate_id=candidate.id)
    assert res7.is_eligible is False
    assert res7.has_applied is True
    assert res7.reason_code == "ALREADY_APPLIED"
    assert "already applied" in res7.message.lower()


@pytest.mark.asyncio
async def test_deadline_extension_allows_application(session: AsyncSession):
    """Verify extending deadline date re-enables eligibility immediately."""
    service = JobEligibilityService(session)
    today = get_current_business_date()

    recruiter = User(
        id=uuid.uuid4(),
        email="recruiter_ext@hirecraft.ai",
        full_name="Recruiter Extender",
        password_hash="fake",
    )
    candidate = User(
        id=uuid.uuid4(),
        email="candidate_ext@hirecraft.ai",
        full_name="Candidate Extender",
        password_hash="fake",
    )
    session.add_all([recruiter, candidate])
    await session.flush()

    # Job starts expired
    job = Job(
        id=uuid.uuid4(),
        recruiter_id=recruiter.id,
        title="Software Engineer - Extension Test",
        company="HireCraft Tech",
        status=JobStatus.PUBLISHED.value,
        application_deadline=today - timedelta(days=2),
        description="Deadline extension test",
        employment_type="full_time",
        location="Remote",
        salary_currency="INR",
        required_skills=["Python"],
    )
    session.add(job)
    await session.flush()

    # Before extension -> Ineligible
    res_before = await service.evaluate_eligibility(job.id, candidate_id=candidate.id)
    assert res_before.is_eligible is False
    assert res_before.reason_code == "DEADLINE_PASSED"

    # Recruiter extends deadline to next week
    job.application_deadline = today + timedelta(days=7)
    await session.flush()

    # After extension -> Immediately eligible!
    res_after = await service.evaluate_eligibility(job.id, candidate_id=candidate.id)
    assert res_after.is_eligible is True
    assert res_after.can_apply is True
    assert res_after.reason_code == "ELIGIBLE"
    assert res_after.application_availability == "open"
