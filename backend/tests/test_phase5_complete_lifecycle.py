"""Phase 5 Comprehensive Integration Test Suite: Complete Hiring Lifecycle, Offer Management, Document Verification & Onboarding."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, ValidationError
from app.domain.enums import (
    ApplicationStatus,
    DocumentType,
    DocumentVerificationStatus,
    EmploymentStatus,
    MembershipStatus,
    OfferStatus,
    OnboardingStatus,
    RoleName,
)
from app.domain.models import (
    CandidateDocument,
    Employee,
    Job,
    JobApplication,
    JobOffer,
    OnboardingTask,
    Organization,
    OrganizationMembership,
    Role,
    User,
    UserRole,
)
from app.domain.post_hiring_schemas import (
    CandidateTaskSubmitRequest,
    DocumentVerifyRequest,
    EmployeeCreateRequest,
    JobOfferCandidateResponseRequest,
    JobOfferCreateRequest,
    JobOfferUpdateRequest,
    JoiningConfirmRequest,
    TaskReviewRequest,
)
from app.services.post_hiring.post_hiring_service import PostHiringService


@pytest.fixture
async def phase5_context(session: AsyncSession):
    """Setup an organization, HR user, recruiter user, candidate user, and job with an application."""
    org = Organization(name="Phase 5 Global Corp", slug=f"corp-{uuid.uuid4().hex[:6]}")
    session.add(org)
    await session.flush()

    # Roles (get existing or create)
    async def get_or_create_role(role_name: str) -> Role:
        res = await session.execute(select(Role).where(Role.name == role_name))
        existing = res.scalar_one_or_none()
        if existing:
            return existing
        r = Role(name=role_name)
        session.add(r)
        await session.flush()
        return r

    recruiter_role = await get_or_create_role(RoleName.RECRUITER.value)
    hr_role = await get_or_create_role(RoleName.HR_MANAGER.value)
    candidate_role = await get_or_create_role(RoleName.CANDIDATE.value)

    recruiter_user = User(
        email=f"recruiter_{uuid.uuid4().hex[:6]}@corp.com",
        password_hash="pw",
        full_name="Rita Recruiter",
        is_active=True,
    )
    hr_user = User(
        email=f"hr_{uuid.uuid4().hex[:6]}@corp.com",
        password_hash="pw",
        full_name="Howard HR",
        is_active=True,
    )
    cand_user = User(
        email=f"candidate_{uuid.uuid4().hex[:6]}@corp.com",
        password_hash="pw",
        full_name="Carlos Candidate",
        is_active=True,
    )
    session.add_all([recruiter_user, hr_user, cand_user])
    await session.flush()

    # Assign roles & memberships
    session.add_all([
        UserRole(user_id=recruiter_user.id, role_id=recruiter_role.id),
        UserRole(user_id=hr_user.id, role_id=hr_role.id),
        UserRole(user_id=cand_user.id, role_id=candidate_role.id),
        OrganizationMembership(
            organization_id=org.id,
            user_id=recruiter_user.id,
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

    job = Job(
        title="Lead Cloud Engineer",
        description="Responsible for scalable distributed systems.",
        department="Platform Engineering",
        organization_id=org.id,
        recruiter_id=recruiter_user.id,
        company="Phase 5 Global Corp",
        location="San Francisco, CA",
        employment_type="full_time",
        status="published",
    )
    session.add(job)
    await session.flush()

    app = JobApplication(
        job_id=job.id,
        candidate_id=cand_user.id,
        status=ApplicationStatus.SELECTED.value,
        decided_by=hr_user.id,
        decided_at=datetime.now(timezone.utc),
        decision_comment="Exemplary technical architecture and systems design performance.",
    )
    session.add(app)
    await session.commit()

    return {
        "org": org,
        "hr_user": hr_user,
        "recruiter_user": recruiter_user,
        "cand_user": cand_user,
        "job": job,
        "app": app,
    }


@pytest.mark.asyncio
async def test_offer_generation_and_pdf_export(session: AsyncSession, phase5_context):
    ctx = phase5_context
    service = PostHiringService(session)

    offer_in = JobOfferCreateRequest(
        application_id=ctx["app"].id,
        designation="Lead Cloud Engineer",
        department="Platform Engineering",
        employment_type="full_time",
        offered_salary=145000.0,
        currency="USD",
        work_location="San Francisco, CA (Hybrid)",
        reporting_manager="VP of Infrastructure",
        joining_date=datetime.now(timezone.utc) + timedelta(days=30),
        probation_period_months=3,
        benefits_summary="Comprehensive medical, 401(k) matching, and annual learning stipend.",
        additional_terms="Confidentiality agreement and IP assignment required.",
        offer_expiry_date=datetime.now(timezone.utc) + timedelta(days=7),
        hr_remarks="Unanimous recommendation by executive panel",
        send_immediately=False,
    )

    # 1. Generate Draft Offer
    created_offer = await service.create_offer(ctx["hr_user"], offer_in)
    assert created_offer.status == OfferStatus.DRAFT.value
    assert created_offer.offered_salary == 145000.0
    assert created_offer.designation == "Lead Cloud Engineer"

    # 2. Send Offer
    sent_offer = await service.send_offer(ctx["hr_user"], created_offer.id)
    assert sent_offer.status == OfferStatus.SENT.value
    assert sent_offer.sent_at is not None

    # 3. Generate Downloadable PDF
    pdf_bytes = await service.generate_offer_pdf(sent_offer.id)
    assert len(pdf_bytes) > 500
    assert pdf_bytes.startswith(b"%PDF")


@pytest.mark.asyncio
async def test_candidate_offer_acceptance_and_document_seeding(session: AsyncSession, phase5_context):
    ctx = phase5_context
    service = PostHiringService(session)

    # 1. Create and send offer
    offer_in = JobOfferCreateRequest(
        application_id=ctx["app"].id,
        designation="Lead Cloud Engineer",
        department="Platform Engineering",
        employment_type="full_time",
        offered_salary=150000.0,
        currency="USD",
        work_location="San Francisco, CA",
        joining_date=datetime.now(timezone.utc) + timedelta(days=21),
        offer_expiry_date=datetime.now(timezone.utc) + timedelta(days=5),
        send_immediately=True,
    )
    created_offer = await service.create_offer(ctx["hr_user"], offer_in)
    assert created_offer.status == OfferStatus.SENT.value

    # 2. Candidate views offers
    cand_offers = await service.candidate_get_offers(ctx["cand_user"])
    assert any(o.id == created_offer.id for o in cand_offers)

    # 3. Candidate accepts the offer
    response_in = JobOfferCandidateResponseRequest(
        action="accept",
        candidate_notes="Thrilled to join the platform team!",
    )
    accepted_offer = await service.candidate_respond_offer(
        ctx["cand_user"],
        created_offer.id,
        response_in,
    )
    assert accepted_offer.status == OfferStatus.ACCEPTED.value
    assert accepted_offer.responded_at is not None

    # 4. Verify standard required documents were automatically seeded
    seeded_docs = await service.get_candidate_documents(ctx["cand_user"])
    assert len(seeded_docs) == 4
    doc_types = {d.document_type for d in seeded_docs}
    assert DocumentType.GOV_ID.value in doc_types
    assert DocumentType.EDUCATION.value in doc_types
    assert DocumentType.PREVIOUS_EMPLOYMENT.value in doc_types
    assert all(d.status == DocumentVerificationStatus.NOT_SUBMITTED.value for d in seeded_docs)


@pytest.mark.asyncio
async def test_document_verification_and_resubmission_flow(session: AsyncSession, phase5_context):
    ctx = phase5_context
    service = PostHiringService(session)

    # Seed required documents via accepted offer
    offer_in = JobOfferCreateRequest(
        application_id=ctx["app"].id,
        designation="Lead Cloud Engineer",
        department="Platform Engineering",
        employment_type="full_time",
        offered_salary=150000.0,
        currency="USD",
        work_location="San Francisco, CA",
        joining_date=datetime.now(timezone.utc) + timedelta(days=21),
        offer_expiry_date=datetime.now(timezone.utc) + timedelta(days=5),
        send_immediately=True,
    )
    offer = await service.create_offer(ctx["hr_user"], offer_in)
    await service.candidate_respond_offer(
        ctx["cand_user"],
        offer.id,
        JobOfferCandidateResponseRequest(action="accept"),
    )

    # 1. Candidate uploads document
    upload_res = await service.candidate_upload_document(
        candidate_user=ctx["cand_user"],
        application_id=ctx["app"].id,
        document_type=DocumentType.GOV_ID.value,
        document_title="Passport Scan Copy",
        file_bytes=b"%PDF-1.4 mock passport image bytes",
        file_name="passport_scan.pdf",
        mime_type="application/pdf",
    )
    assert upload_res.status == DocumentVerificationStatus.SUBMITTED.value

    # 2. HR reviews and requests resubmission
    resubmit_req = DocumentVerifyRequest(
        status="resubmission_required",
        hr_remarks="Scan is blurry. Please upload high-resolution clear color copy.",
    )
    resub_doc = await service.verify_document(ctx["hr_user"], upload_res.id, resubmit_req)
    assert resub_doc.status == DocumentVerificationStatus.RESUBMISSION_REQUIRED.value
    assert "blurry" in resub_doc.hr_remarks

    # 3. Candidate re-uploads document
    reupload_res = await service.candidate_upload_document(
        candidate_user=ctx["cand_user"],
        application_id=ctx["app"].id,
        document_type=DocumentType.GOV_ID.value,
        document_title="High-Res Passport Scan",
        file_bytes=b"%PDF-1.4 mock high-res passport bytes",
        file_name="passport_clean.pdf",
        mime_type="application/pdf",
    )
    assert reupload_res.status == DocumentVerificationStatus.SUBMITTED.value

    # 4. HR approves document
    approve_req = DocumentVerifyRequest(
        status="verified",
        hr_remarks="Passport photo and expiration date verified against official record.",
    )
    verified_doc = await service.verify_document(ctx["hr_user"], upload_res.id, approve_req)
    assert verified_doc.status == DocumentVerificationStatus.VERIFIED.value
    assert verified_doc.verified_at is not None
    assert verified_doc.verified_by_id == ctx["hr_user"].id


@pytest.mark.asyncio
async def test_onboarding_and_employee_activation(session: AsyncSession, phase5_context):
    ctx = phase5_context
    service = PostHiringService(session)

    # 0. Ensure accepted offer exists for application
    offer_stmt = select(JobOffer).where(
        JobOffer.application_id == ctx["app"].id,
        JobOffer.status.in_([OfferStatus.ACCEPTED.value, "accepted"]),
    )
    accepted_offer = (await session.execute(offer_stmt)).scalar_one_or_none()
    if not accepted_offer:
        now = datetime.now(timezone.utc)
        offer = JobOffer(
            organization_id=ctx["org"].id,
            application_id=ctx["app"].id,
            candidate_id=ctx["cand_user"].id,
            job_id=ctx["job"].id,
            created_by_id=ctx["hr_user"].id,
            designation="Lead Cloud Engineer",
            department="Platform Engineering",
            employment_type="full_time",
            offered_salary=145000.0,
            currency="USD",
            work_location="San Francisco, CA",
            reporting_manager="VP of Infrastructure",
            joining_date=now + timedelta(days=14),
            offer_expiry_date=now + timedelta(days=24),
            status=OfferStatus.ACCEPTED.value,
            responded_at=now,
        )
        session.add(offer)
        await session.commit()

    # 1. Create employee record with auto EMP-XXXX generation
    emp_in = EmployeeCreateRequest(
        candidate_id=ctx["cand_user"].id,
        application_id=ctx["app"].id,
        designation="Lead Cloud Engineer",
        department="Platform Engineering",
        employment_type="full_time",
        work_location="San Francisco, CA",
        reporting_manager="VP of Infrastructure",
        joining_date=datetime.now(timezone.utc) + timedelta(days=14),
    )
    emp = await service.create_employee(ctx["hr_user"], emp_in)
    assert emp.employee_id.startswith("EMP-")
    assert emp.employment_status == EmploymentStatus.ONBOARDING.value
    assert emp.onboarding_status == OnboardingStatus.IN_PROGRESS.value
    assert len(emp.tasks) >= 5

    # 2. Candidate toggles checklist task
    first_task = emp.tasks[0]
    updated_task = await service.candidate_toggle_task(ctx["cand_user"], first_task.id)
    assert updated_task.is_completed is True

    # 3. Complete onboarding & activate employee
    activated_emp = await service.complete_onboarding(ctx["hr_user"], emp.id)
    assert activated_emp.employment_status == EmploymentStatus.ACTIVE.value
    assert activated_emp.onboarding_status == OnboardingStatus.COMPLETED.value
    assert activated_emp.onboarding_completed_at is not None


@pytest.mark.asyncio
async def test_recruiter_post_hiring_tracker_rbac(session: AsyncSession, phase5_context):
    ctx = phase5_context
    service = PostHiringService(session)

    # Recruiter calls tracker
    tracker_items = await service.get_recruiter_post_hiring_tracker(ctx["recruiter_user"])
    assert len(tracker_items) >= 1
    item = next((i for i in tracker_items if str(i.application_id) == str(ctx["app"].id)), None)
    assert item is not None
    assert item.candidate_name == "Carlos Candidate"
    assert item.job_title == "Lead Cloud Engineer"
    assert item.hr_hiring_decision.upper() == "HIRED"
    # Ensure confidential document payload paths are not exposed in the tracker item
    assert not hasattr(item, "file_path")
    assert not hasattr(item, "document_payload")
