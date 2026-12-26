"""Tests for Advanced AI Intelligence endpoints & services:
1. Job description quality analyzer (missing skills, duplicates, contradictions, bias).
2. Smart candidate rediscovery (excludes applied & cross-org staff; real MatchingEngine).
3. Recruitment decision intelligence report (source attribution, missing evidence, RBAC/tenant isolation).
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.domain.enums import ApplicationStatus, MembershipStatus, ScreeningStatus
from app.domain.models import (
    CandidateProfile,
    CandidateSkill,
    Interview,
    InterviewScorecard,
    Job,
    JobApplication,
    Organization,
    OrganizationMembership,
    Role,
    ScreeningResult,
    Skill,
    UserRole,
)
from app.repositories.user import UserRepository
from app.services.screening.advanced_intelligence import analyze_job_description


def test_jd_analyzer_flags_missing_duplicates_contradictions_and_bias() -> None:
    report = analyze_job_description(
        title="Junior Backend Developer",
        description="Looking for a rockstar ninja with 8+ years experience, etc.",
        required_skills=["Python", "python", "FastAPI"],
        preferred_skills=["FastAPI"],
        experience_required="8 years",
    )
    categories = {i["category"] for i in report["issues"]}
    assert "duplicate_skills" in categories
    assert "contradictory_requirements" in categories
    assert "exclusionary_language" in categories
    assert "ambiguous_wording" in categories
    assert report["quality_score"] < 80
    assert report["human_review_required"] is True


def test_jd_analyzer_scores_clean_jd_high() -> None:
    report = analyze_job_description(
        title="Backend Software Engineer",
        description=(
            "Responsibilities:\n"
            "You will design, build, and maintain scalable Python microservices powering our "
            "recruitment workflow platform. You will collaborate with product managers, review pull "
            "requests, write automated tests, monitor production latency, and mentor peers on "
            "clean API design and PostgreSQL query optimization."
        ),
        required_skills=["Python", "FastAPI", "PostgreSQL"],
        preferred_skills=["Docker"],
        experience_required="2-4 years",
    )
    assert report["quality_score"] >= 90
    assert report["duplicate_skills"] == []


async def _register_login(client: AsyncClient, session, email: str, role_name: str, org_id=None, org_role=None):
    reg = await client.post(
        "/api/v1/auth/register",
        json={"full_name": email.split("@")[0].title(), "email": email, "password": "SecureP@ss123"},
    )
    assert reg.status_code == 201
    user_id = uuid.UUID(reg.json()["id"])

    repo = UserRepository(session)
    role = await repo.find_role_by_name(role_name)
    if not role:
        role = Role(name=role_name, description=role_name)
        session.add(role)
        await session.flush()
    existing = (await session.execute(
        select(UserRole).where(UserRole.user_id == user_id, UserRole.role_id == role.id)
    )).scalar_one_or_none()
    if not existing:
        await repo.assign_role(user_id, role.id)
    if org_id and org_role:
        session.add(OrganizationMembership(
            user_id=user_id,
            organization_id=org_id,
            role=org_role,
            status=MembershipStatus.ACTIVE.value,
        ))
    await session.commit()

    login = await client.post("/api/v1/auth/login", json={"email": email, "password": "SecureP@ss123"})
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, user_id


@pytest.mark.asyncio
async def test_advanced_intelligence_endpoints_enforce_rbac_and_isolation(
    client: AsyncClient, session
) -> None:
    org_a = Organization(name="Intel Org A", slug=f"intel-a-{uuid.uuid4().hex[:6]}", status="active")
    org_b = Organization(name="Intel Org B", slug=f"intel-b-{uuid.uuid4().hex[:6]}", status="active")
    session.add_all([org_a, org_b])
    await session.flush()

    rec_a_hdr, rec_a_id = await _register_login(client, session, f"reca_{uuid.uuid4().hex[:5]}@intel-a.example.com", "recruiter", org_a.id, "recruiter")
    rec_b_hdr, _ = await _register_login(client, session, f"recb_{uuid.uuid4().hex[:5]}@intel-b.example.com", "recruiter", org_b.id, "recruiter")
    cand1_hdr, cand1_id = await _register_login(client, session, f"c1_{uuid.uuid4().hex[:5]}@candidates.example.com", "candidate")
    _, cand2_id = await _register_login(client, session, f"c2_{uuid.uuid4().hex[:5]}@candidates.example.com", "candidate")

    # Skills for rediscovery (cand2 has Python & FastAPI and has NOT applied)
    py_skill = Skill(name="Python", category="technical")
    fa_skill = Skill(name="FastAPI", category="technical")
    session.add_all([py_skill, fa_skill])
    await session.flush()

    prof2 = CandidateProfile(user_id=cand2_id, current_role="Python Developer", location="Bengaluru")
    session.add(prof2)
    await session.flush()
    session.add_all([
        CandidateSkill(profile_id=prof2.id, skill_id=py_skill.id),
        CandidateSkill(profile_id=prof2.id, skill_id=fa_skill.id),
    ])

    job = Job(
        recruiter_id=rec_a_id,
        organization_id=org_a.id,
        title="Python API Engineer",
        company="Intel Org A",
        employment_type="full_time",
        location="Remote",
        description="Build APIs with Python and FastAPI.",
        required_skills=["Python", "FastAPI"],
        preferred_skills=["Docker"],
        status="published",
        application_deadline=(datetime.now(timezone.utc) + timedelta(days=30)).date(),
    )
    session.add(job)
    await session.flush()

    app = JobApplication(job_id=job.id, candidate_id=cand1_id, status=ApplicationStatus.INTERVIEWED.value)
    session.add(app)
    await session.flush()

    screening = ScreeningResult(
        job_id=job.id,
        candidate_id=cand1_id,
        application_id=app.id,
        overall_match_score=84,
        skill_match_score=90,
        experience_match_score=80,
        education_match_score=75,
        matched_skills=["Python", "FastAPI"],
        missing_required_skills=[],
        recommendation="shortlist",
    )
    iv = Interview(
        job_id=job.id,
        candidate_id=cand1_id,
        application_id=app.id,
        recruiter_id=rec_a_id,
        interview_type="technical",
        stage="recruiter",
        status="completed",
    )
    session.add_all([screening, iv])
    await session.flush()
    session.add(InterviewScorecard(
        interview_id=iv.id,
        technical_skills=85,
        communication=80,
        problem_solving=88,
        overall_score=84,
        recommendation="strong_hire",
        recruiter_notes="Strong API fundamentals.",
    ))
    await session.commit()

    # 1. JD analyzer works for recruiter, forbidden for candidate
    jd_ok = await client.post(
        "/api/v1/ai/analyze-job-description",
        json={"title": "Senior Engineer", "description": "You will build APIs.", "required_skills": ["Python"]},
        headers=rec_a_hdr,
    )
    assert jd_ok.status_code == 200
    assert "quality_score" in jd_ok.json()

    jd_forbid = await client.post(
        "/api/v1/ai/analyze-job-description",
        json={"title": "Senior Engineer", "description": "Test", "required_skills": ["Python"]},
        headers=cand1_hdr,
    )
    assert jd_forbid.status_code == 403

    # 2. Candidate rediscovery finds cand2, excludes already-applied cand1, blocks org B
    redisc = await client.get(f"/api/v1/ai/rediscover/{job.id}", headers=rec_a_hdr)
    assert redisc.status_code == 200
    found_ids = {c["candidate_id"] for c in redisc.json()["candidates"]}
    assert str(cand2_id) in found_ids
    assert str(cand1_id) not in found_ids

    redisc_cross = await client.get(f"/api/v1/ai/rediscover/{job.id}", headers=rec_b_hdr)
    assert redisc_cross.status_code == 403

    # 3. Decision report aggregates real sources & flags missing assessment + HR feedback; blocks org B
    rep = await client.get(f"/api/v1/ai/decision-report/{app.id}", headers=rec_a_hdr)
    assert rep.status_code == 200
    body = rep.json()
    assert body["screening"]["overall_match_score"] == 84
    assert len(body["recruiter_interviews"]) == 1
    assert body["hr_interviews"] == []
    assert any("assessment" in m.lower() for m in body["missing_evidence"])
    assert any("hr interview" in m.lower() for m in body["missing_evidence"])
    assert body["human_decision_required"] is True

    rep_cross = await client.get(f"/api/v1/ai/decision-report/{app.id}", headers=rec_b_hdr)
    assert rep_cross.status_code == 403
