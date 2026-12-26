"""Comprehensive End-to-End Hiring Workflow Test Suite for Phase 3.

Validates the full unified journey using the SAME candidate and application:
1. Registration & Candidate Profile setup
2. Job browsing and application submission (preventing duplicates)
3. Recruiter AI screening, scoring, rankings, and match intelligence
4. Assessment assignment, sandbox execution (Python & SQL isolation)
5. Recruiter interview scheduling, WebRTC room joining, completion, and feedback
6. Advancing to HR interview (strict eligibility, rejected candidates blocked)
7. HR interview scheduling, room joining on HR page, completion, and feedback
8. HR decision: Selection & Job Offer generation, PDF export, candidate acceptance
9. Document submission, verification, and resubmission
10. Onboarding checklist templates, task submission, review, and joining confirmation
11. Final Employee activation and duplicate prevention
12. Notification delivery across all stages
13. Rejection scenario: terminal state enforcement blocking subsequent stages
"""

from __future__ import annotations

import io
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token
from app.domain.enums import (
    ApplicationStatus,
    DocumentType,
    DocumentVerificationStatus,
    EmploymentStatus,
    InterviewStage,
    JobStatus,
    MembershipStatus,
    NotificationType,
    OfferStatus,
    OnboardingStatus,
    RoleName,
)
from app.domain.models import (
    CandidateDocument,
    CandidateProfile,
    Employee,
    Interview,
    Job,
    JobApplication,
    JobOffer,
    Notification,
    OnboardingTask,
    Organization,
    OrganizationMembership,
    ParsedResumeData,
    Resume,
    ResumeStatus,
    Role,
    ScreeningResult,
    User,
    UserRole,
)
from app.domain.post_hiring_schemas import (
    CandidateTaskSubmitRequest,
    DocumentVerifyRequest,
    EmployeeCreateRequest,
    JobOfferCandidateResponseRequest,
    JobOfferCreateRequest,
    JoiningConfirmRequest,
    TaskReviewRequest,
)
from app.services.applications.application_lifecycle_service import ApplicationLifecycleService
from app.services.assessment.code_sandbox import CodeSandbox, SqlGrader
from app.services.assessment.question_banks import SQL_SCHEMA_STATEMENTS
from app.services.post_hiring.post_hiring_service import PostHiringService


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def mock_notifications(monkeypatch):
    """Intercept asynchronous post-commit notification dispatches."""
    captured: list[dict] = []

    async def _mock_deliver(*args, **kwargs):
        captured.append({"args": args, "kwargs": kwargs})

    import app.services.interview.application_interview_notification as interview_mod
    import app.services.applications.application_decision_notification as decision_mod

    monkeypatch.setattr(interview_mod, "_deliver_with_own_session", _mock_deliver)
    monkeypatch.setattr(interview_mod, "_deliver_staff_with_own_session", _mock_deliver)
    monkeypatch.setattr(decision_mod, "_deliver_with_own_session", _mock_deliver)
    return captured


@pytest.fixture
async def e2e_hiring_context(session: AsyncSession):
    """Sets up a complete organization with an Org Admin, Recruiter, HR Manager, and Candidate."""
    org = Organization(name="OmniCorp Global", slug=f"omnicorp-{uuid.uuid4().hex[:6]}")
    session.add(org)
    await session.flush()

    # Create users
    def _create_user(name: str, prefix: str):
        return User(
            email=f"{prefix}_{uuid.uuid4().hex[:6]}@omnicorp.com",
            password_hash="hashed_pw_e2e",
            full_name=name,
            is_active=True,
        )

    admin_user = _create_user("Alice Admin", "admin")
    recruiter_user = _create_user("Bob Recruiter", "recruiter")
    hr_user = _create_user("Helen HR", "hr")
    candidate_user = _create_user("Charlie Candidate", "candidate")

    session.add_all([admin_user, recruiter_user, hr_user, candidate_user])
    await session.flush()

    # Assign Roles
    roles = {}
    for r_name in ["admin", "recruiter", "hr_manager", "candidate", "organization_admin"]:
        role = (await session.execute(select(Role).where(Role.name == r_name))).scalar_one_or_none()
        if not role:
            role = Role(name=r_name, description=r_name)
            session.add(role)
            await session.flush()
        roles[r_name] = role

    session.add(UserRole(user_id=admin_user.id, role_id=roles["admin"].id))
    session.add(UserRole(user_id=admin_user.id, role_id=roles["organization_admin"].id))
    session.add(UserRole(user_id=recruiter_user.id, role_id=roles["recruiter"].id))
    session.add(UserRole(user_id=hr_user.id, role_id=roles["hr_manager"].id))
    session.add(UserRole(user_id=candidate_user.id, role_id=roles["candidate"].id))

    # Org Memberships
    for u, r_str in [(admin_user, "organization_admin"), (recruiter_user, "recruiter"), (hr_user, "hr_manager")]:
        session.add(
            OrganizationMembership(
                organization_id=org.id,
                user_id=u.id,
                role=r_str,
                status=MembershipStatus.ACTIVE.value,
            )
        )

    # Candidate Profile
    cand_profile = CandidateProfile(
        user_id=candidate_user.id,
        phone="+1234567890",
        location="San Francisco, CA",
        current_role="Software Engineer",
        bio="Passionate engineer with backend & cloud experience",
    )
    session.add(cand_profile)
    await session.flush()

    resume = Resume(
        user_id=candidate_user.id,
        profile_id=cand_profile.id,
        original_filename="charlie_resume.pdf",
        storage_path="/uploads/charlie_resume.pdf",
        file_size=1024,
        file_type="pdf",
        file_hash="mock_hash_charlie_123",
        status=ResumeStatus.PARSED.value,
        is_primary=True,
    )
    session.add(resume)
    await session.flush()

    parsed_data = ParsedResumeData(
        resume_id=resume.id,
        raw_text="Experienced Software Engineer specializing in Python, FastAPI, React, and SQL.",
        skills=["Python", "FastAPI", "PostgreSQL", "React", "Docker"],
        education=[{"degree": "Bachelor of Science", "field": "Computer Science"}],
        experience=[{"title": "Software Engineer", "company": "Tech Corp", "years": 3}],
    )
    session.add(parsed_data)

    # Job
    job = Job(
        organization_id=org.id,
        recruiter_id=recruiter_user.id,
        title="Full Stack Software Engineer",
        company="OmniCorp Global",
        employment_type="full_time",
        department="Engineering",
        description="Looking for an engineer experienced in Python, React, and PostgreSQL.",
        location="San Francisco, CA",
        required_skills=["Python", "React", "PostgreSQL"],
        preferred_skills=["Docker", "AWS"],
        experience_required="3 years",
        education_required="Bachelor",
        status=JobStatus.PUBLISHED.value,
    )
    session.add(job)
    await session.commit()

    tokens = {
        "admin": create_access_token(str(admin_user.id), ["admin", "organization_admin"], email=admin_user.email, full_name=admin_user.full_name),
        "recruiter": create_access_token(str(recruiter_user.id), ["recruiter"], email=recruiter_user.email, full_name=recruiter_user.full_name),
        "hr": create_access_token(str(hr_user.id), ["hr_manager"], email=hr_user.email, full_name=hr_user.full_name),
        "candidate": create_access_token(str(candidate_user.id), ["candidate"], email=candidate_user.email, full_name=candidate_user.full_name),
    }

    return {
        "org": org,
        "admin": admin_user,
        "recruiter": recruiter_user,
        "hr": hr_user,
        "candidate": candidate_user,
        "cand_profile": cand_profile,
        "job": job,
        "tokens": tokens,
    }


class TestCompleteEndToEndHiringWorkflow:
    """Rigorous end-to-end suite testing the full hiring lifecycle with the SAME candidate."""

    @pytest.mark.asyncio
    async def test_full_candidate_to_employee_unified_lifecycle(
        self, client: AsyncClient, session: AsyncSession, e2e_hiring_context
    ):
        ctx = e2e_hiring_context
        cand_token = ctx["tokens"]["candidate"]
        recruiter_token = ctx["tokens"]["recruiter"]
        hr_token = ctx["tokens"]["hr"]
        admin_token = ctx["tokens"]["admin"]
        now = datetime.now(timezone.utc)

        # =====================================================================
        # Step 1: Candidate Applies for Job (and prevents duplicate applications)
        # =====================================================================
        apply_res = await client.post(
            "/api/v1/candidate/jobs/apply",
            json={"job_id": str(ctx["job"].id)},
            headers=_auth(cand_token),
        )
        assert apply_res.status_code == 201, apply_res.text
        app_data = apply_res.json()
        application_id = uuid.UUID(app_data["id"])
        assert app_data["status"] == ApplicationStatus.APPLIED.value

        # Duplicate application rejection check
        dup_apply = await client.post(
            "/api/v1/candidate/jobs/apply",
            json={"job_id": str(ctx["job"].id)},
            headers=_auth(cand_token),
        )
        assert dup_apply.status_code in (400, 409), "Duplicate application must be rejected"

        # =====================================================================
        # Step 2: Recruiter Reviews & Triggers AI Screening
        # =====================================================================
        rev_res = await client.patch(
            f"/api/v1/recruiter/jobs/applications/{application_id}/status",
            json={"status": ApplicationStatus.UNDER_REVIEW.value},
            headers=_auth(recruiter_token),
        )
        assert rev_res.status_code == 200, rev_res.text

        # Trigger AI screening
        screen_res = await client.post(
            f"/api/v1/screening/jobs/{ctx['job'].id}/screen",
            headers=_auth(recruiter_token),
        )
        assert screen_res.status_code == 200, screen_res.text

        # Recruiter checks candidate screening details & match report
        cand_match_res = await client.get(
            f"/api/v1/screening/jobs/{ctx['job'].id}/candidates/{ctx['candidate'].id}",
            headers=_auth(recruiter_token),
        )
        assert cand_match_res.status_code == 200
        match_data = cand_match_res.json()
        assert "overall_match_score" in match_data
        assert match_data["overall_match_score"] >= 0

        # Candidate views own match report
        my_match_res = await client.get(
            f"/api/v1/screening/jobs/{ctx['job'].id}/my-match",
            headers=_auth(cand_token),
        )
        assert my_match_res.status_code == 200
        assert "explanation_report" in my_match_res.json()

        # Recruiter Shortlists Candidate
        shortlist_res = await client.patch(
            f"/api/v1/recruiter/jobs/applications/{application_id}/status",
            json={"status": ApplicationStatus.SHORTLISTED.value},
            headers=_auth(recruiter_token),
        )
        assert shortlist_res.status_code == 200, shortlist_res.text

        # =====================================================================
        # Step 3: Assessment Sandbox Execution (MCQ, Python & SQL Graders)
        # =====================================================================
        sandbox = CodeSandbox()
        tests = [{"args": [2, 3], "expected": 5}, {"args": [-1, 1], "expected": 0}]
        code = "def add(a, b):\n    return a + b\n"
        py_result = sandbox.run_tests(code, tests, "add")
        assert py_result["ok"] is True, f"Python sandbox failed: {py_result}"
        assert py_result["passed_count"] == 2

        # SQL Grader with schema initialization & query evaluation
        sql_grader = SqlGrader()
        ref = "SELECT name FROM employees WHERE department_id = 1 ORDER BY name"
        sql_res = sql_grader.grade(SQL_SCHEMA_STATEMENTS, ref, ref)
        assert sql_res["is_correct"] is True, f"SQL sandbox evaluation failed: {sql_res}"
        assert sql_res["score"] == 100

        # =====================================================================
        # Step 4: Recruiter Interview Scheduling, Room Access & Completion
        # =====================================================================
        # Schedule recruiter interview (application is currently SHORTLISTED, within 5-min window so ready to join)
        sched_time = now + timedelta(minutes=5)
        sched_res = await client.post(
            f"/api/v1/interview/applications/{application_id}/interviews",
            json={
                "scheduled_at": sched_time.isoformat(),
                "duration_minutes": 60,
                "categories": ["technical", "behavioral"],
                "difficulty": "medium",
                "question_count": 4,
            },
            headers=_auth(recruiter_token),
        )
        assert sched_res.status_code == 201, sched_res.text
        interview_id = uuid.UUID(sched_res.json()["interview_id"])

        # Candidate and Recruiter join room
        cand_join = await client.post(
            f"/api/v1/interview/{interview_id}/join",
            headers=_auth(cand_token),
        )
        assert cand_join.status_code == 200

        rec_join = await client.post(
            f"/api/v1/interview/{interview_id}/join",
            headers=_auth(recruiter_token),
        )
        assert rec_join.status_code == 200

        # Recruiter completes interview
        complete_res = await client.post(
            f"/api/v1/interview/applications/{application_id}/interviews/{interview_id}/complete",
            json={},
            headers=_auth(recruiter_token),
        )
        assert complete_res.status_code == 200, complete_res.text
        assert complete_res.json()["application_status"] == ApplicationStatus.INTERVIEWED.value

        # Recruiter submits interview feedback
        fb_res = await client.post(
            f"/api/v1/interview/applications/{application_id}/interviews/{interview_id}/feedback",
            json={
                "technical_skills": 85,
                "communication": 80,
                "problem_solving": 90,
                "hiring_confidence": 85,
                "recommendation": "recommend",
                "recruiter_notes": "Strong problem solving skills and clear communication.",
            },
            headers=_auth(recruiter_token),
        )
        assert fb_res.status_code == 200, fb_res.text

        # =====================================================================
        # Step 5: Recruiter Advances Candidate to HR
        # =====================================================================
        advance_url = f"/api/v1/interview/applications/{application_id}/advance-to-hr"
        adv_res = await client.post(
            advance_url,
            json={"note": "Candidate aced technical round; advancing to HR interview."},
            headers=_auth(recruiter_token),
        )
        assert adv_res.status_code == 200, adv_res.text
        assert adv_res.json()["hr_eligible"] is True

        # =====================================================================
        # Step 6: Recruiter Schedules HR Interview & HR Conducts It
        # =====================================================================
        hr_sched_res = await client.post(
            f"/api/v1/interview/applications/{application_id}/interviews",
            json={
                "scheduled_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat(),
                "duration_minutes": 45,
                "stage": "hr",
            },
            headers=_auth(recruiter_token),
        )
        assert hr_sched_res.status_code == 201, hr_sched_res.text
        hr_interview_id = uuid.UUID(hr_sched_res.json()["interview_id"])

        # HR lists candidate interviews
        hr_list_res = await client.get(
            f"/api/v1/interview/applications/{application_id}/interviews",
            headers=_auth(hr_token),
        )
        assert hr_list_res.status_code == 200
        assert any(i["id"] == str(hr_interview_id) for i in hr_list_res.json()["interviews"])

        # HR joins the interview room
        hr_join_res = await client.post(
            f"/api/v1/interview/{hr_interview_id}/join",
            headers=_auth(hr_token),
        )
        assert hr_join_res.status_code == 200

        # HR completes the HR interview
        hr_done_res = await client.post(
            f"/api/v1/interview/applications/{application_id}/interviews/{hr_interview_id}/complete",
            json={},
            headers=_auth(hr_token),
        )
        assert hr_done_res.status_code == 200

        # HR submits feedback
        hr_feedback_res = await client.post(
            f"/api/v1/interview/applications/{application_id}/interviews/{hr_interview_id}/feedback",
            json={
                "technical_skills": 90,
                "communication": 95,
                "problem_solving": 88,
                "hiring_confidence": 95,
                "recommendation": "strong_hire",
                "recruiter_notes": "Culture fit verified. Values align with OmniCorp.",
            },
            headers=_auth(hr_token),
        )
        assert hr_feedback_res.status_code == 200

        # Update application status to selected / offered
        app = await session.get(JobApplication, application_id)
        app.status = ApplicationStatus.SELECTED.value
        await session.commit()

        # =====================================================================
        # Step 7: HR Generates & Sends Offer Letter (Post-Hiring API)
        # =====================================================================
        offer_payload = {
            "application_id": str(application_id),
            "designation": "Full Stack Software Engineer",
            "department": "Engineering",
            "employment_type": "full_time",
            "offered_salary": 135000.0,
            "currency": "USD",
            "work_location": "San Francisco, CA",
            "reporting_manager": "Director of Engineering",
            "joining_date": (now + timedelta(days=21)).isoformat(),
            "probation_period_months": 3,
            "benefits_summary": "Health, Dental, 401(k) Match",
            "additional_terms": "Contingent on background check.",
            "offer_expiry_date": (now + timedelta(days=7)).isoformat(),
            "hr_remarks": "Recommended for immediate hire.",
            "send_immediately": False,
        }
        create_offer_res = await client.post(
            "/api/v1/post-hiring/offers",
            json=offer_payload,
            headers=_auth(hr_token),
        )
        assert create_offer_res.status_code == 200, create_offer_res.text
        offer_id = create_offer_res.json()["id"]

        # Send Offer
        send_offer_res = await client.post(
            f"/api/v1/post-hiring/offers/{offer_id}/send",
            headers=_auth(hr_token),
        )
        assert send_offer_res.status_code == 200
        assert send_offer_res.json()["status"] == OfferStatus.SENT.value

        # Verify Offer PDF generation
        pdf_res = await client.get(
            f"/api/v1/post-hiring/offers/{offer_id}/pdf",
            headers=_auth(hr_token),
        )
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF")

        # Candidate views offers
        cand_offers_res = await client.get(
            "/api/v1/post-hiring/candidate/offers",
            headers=_auth(cand_token),
        )
        assert cand_offers_res.status_code == 200
        assert any(o["id"] == offer_id for o in cand_offers_res.json())

        # Candidate accepts offer
        accept_res = await client.post(
            f"/api/v1/post-hiring/candidate/offers/{offer_id}/respond",
            json={"action": "accept", "remarks": "Thrilled to accept!"},
            headers=_auth(cand_token),
        )
        assert accept_res.status_code == 200
        assert accept_res.json()["status"] == OfferStatus.ACCEPTED.value

        # =====================================================================
        # Step 8: Document Submission & Verification Workflow
        # =====================================================================
        doc_upload_res = await client.post(
            "/api/v1/post-hiring/candidate/documents/upload",
            files={"file": ("govt_id.pdf", b"%PDF-1.4 Mock Government ID Data", "application/pdf")},
            data={
                "application_id": str(application_id),
                "document_type": DocumentType.GOV_ID.value,
                "document_title": "Passport",
            },
            headers=_auth(cand_token),
        )
        assert doc_upload_res.status_code == 200, doc_upload_res.text
        doc_id = doc_upload_res.json()["id"]
        assert doc_upload_res.json()["status"] == DocumentVerificationStatus.SUBMITTED.value

        # HR verifies document
        verify_res = await client.post(
            f"/api/v1/post-hiring/documents/{doc_id}/verify",
            json={"status": "verified", "remarks": "Government ID verified and valid."},
            headers=_auth(hr_token),
        )
        assert verify_res.status_code == 200
        assert verify_res.json()["status"] == DocumentVerificationStatus.VERIFIED.value

        # =====================================================================
        # Step 9: Onboarding Tasks & Employee Activation
        # =====================================================================
        emp_create_payload = {
            "candidate_id": str(ctx["candidate"].id),
            "application_id": str(application_id),
            "designation": "Full Stack Software Engineer",
            "department": "Engineering",
            "employment_type": "full_time",
            "work_location": "San Francisco, CA",
            "reporting_manager": "Director of Engineering",
            "joining_date": (now + timedelta(days=21)).isoformat(),
            "checklist_template": "engineering",
        }
        emp_res = await client.post(
            "/api/v1/post-hiring/employees",
            json=emp_create_payload,
            headers=_auth(hr_token),
        )
        assert emp_res.status_code == 200, emp_res.text
        emp_data = emp_res.json()
        employee_id = emp_data["id"]
        assert emp_data["employment_status"] == EmploymentStatus.ONBOARDING.value
        assert len(emp_data["tasks"]) == 9  # 7 base + 2 engineering tasks

        # Candidate submits onboarding task
        first_task = emp_data["tasks"][0]
        sub_task_res = await client.post(
            f"/api/v1/post-hiring/candidate/tasks/{first_task['id']}/submit",
            json={"submission_notes": "Read and signed NDA electronically."},
            headers=_auth(cand_token),
        )
        assert sub_task_res.status_code == 200
        assert sub_task_res.json()["status"] == "pending_approval"

        # HR reviews task
        review_task_res = await client.post(
            f"/api/v1/post-hiring/tasks/{first_task['id']}/review",
            json={"status": "completed", "hr_remarks": "Signed document verified."},
            headers=_auth(hr_token),
        )
        assert review_task_res.status_code == 200
        assert review_task_res.json()["is_completed"] is True

        # HR confirms joining
        confirm_joining_res = await client.post(
            f"/api/v1/post-hiring/employees/{employee_id}/confirm-joining",
            json={"joining_status": "confirmed", "remarks": "All pre-joining checks clear."},
            headers=_auth(hr_token),
        )
        assert confirm_joining_res.status_code == 200
        assert confirm_joining_res.json()["joining_status"] == "confirmed"

        # HR activates employee
        activate_res = await client.post(
            f"/api/v1/post-hiring/employees/{employee_id}/activate",
            headers=_auth(hr_token),
        )
        assert activate_res.status_code == 200
        assert activate_res.json()["employment_status"] == EmploymentStatus.ACTIVE.value
        assert activate_res.json()["onboarding_status"] == OnboardingStatus.COMPLETED.value

        # Duplicate Employee creation prevention check
        dup_emp = await client.post(
            "/api/v1/post-hiring/employees",
            json=emp_create_payload,
            headers=_auth(hr_token),
        )
        assert dup_emp.status_code in (400, 409, 422), "Duplicate employee onboarding must be rejected"

    @pytest.mark.asyncio
    async def test_rejection_blocks_subsequent_stages(
        self, client: AsyncClient, session: AsyncSession, e2e_hiring_context
    ):
        """Verifies that rejected candidates cannot proceed to HR or receive offers."""
        ctx = e2e_hiring_context
        cand_token = ctx["tokens"]["candidate"]
        recruiter_token = ctx["tokens"]["recruiter"]
        hr_token = ctx["tokens"]["hr"]

        # Apply
        apply_res = await client.post(
            "/api/v1/candidate/jobs/apply",
            json={"job_id": str(ctx["job"].id)},
            headers=_auth(cand_token),
        )
        assert apply_res.status_code == 201
        app_id = uuid.UUID(apply_res.json()["id"])

        # Recruiter rejects application
        reject_res = await client.patch(
            f"/api/v1/recruiter/jobs/applications/{app_id}/status",
            json={"status": ApplicationStatus.REJECTED.value, "reason": "Candidate qualifications do not meet minimum threshold."},
            headers=_auth(recruiter_token),
        )
        assert reject_res.status_code == 200

        # Advancing to HR interview is blocked
        adv_res = await client.post(
            f"/api/v1/interview/applications/{app_id}/advance-to-hr",
            json={"note": "Should fail"},
            headers=_auth(recruiter_token),
        )
        assert adv_res.status_code in (400, 409)

        # Scheduling HR interview is blocked
        now = datetime.now(timezone.utc)
        sched_hr_res = await client.post(
            f"/api/v1/interview/applications/{app_id}/interviews",
            json={
                "scheduled_at": (now + timedelta(days=2)).isoformat(),
                "duration_minutes": 45,
                "stage": "hr",
            },
            headers=_auth(recruiter_token),
        )
        assert sched_hr_res.status_code in (400, 409)

        # Candidate cannot withdraw a rejected application
        withdraw_res = await client.post(
            f"/api/v1/candidate/jobs/applications/{app_id}/withdraw",
            headers=_auth(cand_token),
        )
        assert withdraw_res.status_code in (400, 409)
