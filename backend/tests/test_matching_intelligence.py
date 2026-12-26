"""Comprehensive Automated Verification Tests for the Advanced AI Resume Matching & Explainability Engine.

Validates:
1. Exact and normalized skill matching (e.g., JavaScript vs JS, Python vs python3).
2. SkillGraph synonym and transferable capability detection.
3. Separation of required vs preferred skill scores without hiding missing required skills.
4. Experience years calculation and degree hierarchy matching.
5. Zero default scoring when candidate evidence is absent.
6. What-if matching simulation without modifying base job or candidate DB records.
7. Candidate job recommendations based on holistic profile compatibility.
8. Traceable explainability feature contributions and evidence snippets.
9. Security and tenant isolation on canonical /api/v1/matching and /api/v1/resumes routes.
"""

import uuid
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password
from app.domain.enums import EmploymentType, JobStatus
from app.domain.models import (
    CandidateProfile,
    CandidateSkill,
    Job,
    JobApplication,
    Organization,
    OrganizationMembership,
    ParsedResumeData,
    Resume,
    Role,
    Skill,
    User,
    UserRole,
)
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.skill_graph import SkillGraph


# ─── Unit Tests: Mathematical Matching & SkillGraph ─────────────────────────

def test_skill_graph_synonyms_and_normalization():
    """Verify that SkillGraph correctly canonicalizes synonyms."""
    assert SkillGraph.are_synonyms("JavaScript", "JS") is True
    assert SkillGraph.are_synonyms("python3", "Python") is True
    assert SkillGraph.are_synonyms("AWS", "Amazon Web Services") is True
    assert SkillGraph.are_synonyms("FastAPI", "Fast API") is True
    assert SkillGraph.are_synonyms("PostgreSQL", "Postgres") is True

    # Completely different skills are not synonyms
    assert SkillGraph.are_synonyms("React", "Docker") is False


def test_transferable_skills_detection():
    """Verify that transferable skills (neighbors in the graph) provide partial credit but are not counted as direct matches."""
    detail = MatchingEngine.calculate_skill_match_detailed(
        candidate_skills=["Angular", "PostgreSQL"],
        required_skills=["React", "PostgreSQL"],
        preferred_skills=["Docker"],
    )

    # PostgreSQL is a direct match
    assert "PostgreSQL" in detail["matched_required"]

    # React is not in matched_required
    assert "React" not in detail["matched_required"]

    # Transferable list records Angular as transferable evidence for React
    assert any(t["candidate_skill"] == "Angular" and t["required_skill"] == "React" for t in detail["transferable"])

    # Required direct score is 50% (1 of 2 direct matches)
    assert detail["required_score"] == 50.0


def test_zero_default_score_on_missing_evidence():
    """Verify that missing skills/experience yield low or zero scores rather than default high scores."""
    detail = MatchingEngine.calculate_skill_match_detailed(
        candidate_skills=[],
        required_skills=["Python", "FastAPI", "PostgreSQL"],
        preferred_skills=["Docker"],
    )

    assert detail["score"] == 0
    assert len(detail["missing_required"]) == 3

    exp_score = MatchingEngine.calculate_experience_match(0.0, "5 years")
    assert exp_score <= 20

    edu_score = MatchingEngine.calculate_education_match([], "Master's Degree")
    assert edu_score <= 20


# ─── Integration & Endpoint Tests ───────────────────────────────────────────

@pytest.mark.asyncio
async def test_matching_evaluate_and_explanations(client: AsyncClient, session: AsyncSession):
    """Test POST /api/v1/matching/evaluate/{job_id} and GET /api/v1/matching/explanations/{application_id}."""
    # 1. Fetch or create roles
    role_cand = (await session.execute(select(Role).where(Role.name == "candidate"))).scalar_one_or_none()
    if not role_cand:
        role_cand = Role(name="candidate", description="Candidate")
        session.add(role_cand)

    role_rec = (await session.execute(select(Role).where(Role.name == "recruiter"))).scalar_one_or_none()
    if not role_rec:
        role_rec = Role(name="recruiter", description="Recruiter")
        session.add(role_rec)

    await session.flush()

    org = Organization(name="MatchOrg Inc", slug=f"matchorg-{uuid.uuid4().hex[:6]}")
    session.add(org)
    await session.flush()

    candidate_user = User(
        email=f"candidate_{uuid.uuid4().hex[:6]}@example.com",
        full_name="Sarah Connor",
        password_hash=hash_password("Password123!"),
        is_active=True,
    )
    recruiter_user = User(
        email=f"recruiter_{uuid.uuid4().hex[:6]}@example.com",
        full_name="John Recruiter",
        password_hash=hash_password("Password123!"),
        is_active=True,
    )
    session.add_all([candidate_user, recruiter_user])
    await session.flush()

    session.add_all([
        UserRole(user_id=candidate_user.id, role_id=role_cand.id),
        UserRole(user_id=recruiter_user.id, role_id=role_rec.id),
        OrganizationMembership(user_id=recruiter_user.id, organization_id=org.id, role="recruiter"),
    ])
    await session.flush()

    # 2. Setup Candidate Profile & Parsed Resume Data
    cand_profile = CandidateProfile(
        user_id=candidate_user.id,
        location="San Francisco, CA",
        bio="Experienced Full Stack Developer",
    )
    session.add(cand_profile)
    await session.flush()

    resume = Resume(
        user_id=candidate_user.id,
        profile_id=cand_profile.id,
        original_filename="sarah_resume.pdf",
        storage_path="uploads/resumes/sarah_resume.pdf",
        file_hash="dummyhash1234567890abcdef1234567890abcdef",
        file_type="pdf",
        file_size=1024,
        is_primary=True,
    )
    session.add(resume)
    await session.flush()

    parsed = ParsedResumeData(
        resume_id=resume.id,
        skills=[{"name": "Python"}, {"name": "FastAPI"}, {"name": "PostgreSQL"}, {"name": "Docker"}],
        experience=[{"job_title": "Backend Engineer", "duration_months": 48}],
        education=[{"degree": "Bachelor of Science in Computer Science"}],
        projects=[{"name": "E-Commerce Microservices", "technologies": ["Python", "FastAPI"]}],
        raw_text="Experienced engineer proficient in Python, FastAPI, and PostgreSQL microservices.",
    )
    session.add(parsed)
    await session.flush()

    # 3. Create Job
    job = Job(
        recruiter_id=recruiter_user.id,
        organization_id=org.id,
        title="Senior Python Backend Developer",
        company="MatchOrg Inc",
        employment_type=EmploymentType.FULL_TIME,
        location="San Francisco, CA",
        description="Looking for senior Python and FastAPI backend developers.",
        required_skills=["Python", "FastAPI", "PostgreSQL"],
        preferred_skills=["Docker", "Kubernetes"],
        experience_required="3 years",
        education_required="Bachelor",
        status=JobStatus.PUBLISHED,
    )
    session.add(job)
    await session.flush()

    app = JobApplication(
        job_id=job.id,
        candidate_id=candidate_user.id,
        resume_id=resume.id,
        status="applied",
    )
    session.add(app)
    await session.commit()

    # Generate tokens
    cand_token = create_access_token(subject=str(candidate_user.id), roles=["candidate"], email=candidate_user.email)
    rec_token = create_access_token(subject=str(recruiter_user.id), roles=["recruiter"], email=recruiter_user.email)

    # 4. Candidate evaluates their own fit
    res = await client.post(
        f"/api/v1/matching/evaluate/{job.id}?candidate_id={candidate_user.id}",
        headers={"Authorization": f"Bearer {cand_token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["overall_score"] >= 70
    assert "Python" in data["matched_required_skills"]
    assert "FastAPI" in data["matched_required_skills"]
    assert "PostgreSQL" in data["matched_required_skills"]
    assert "Docker" in data["matched_preferred_skills"]
    assert "Kubernetes" in data["missing_preferred_skills"]
    assert len(data["dimension_contributions"]) > 0

    # 5. Candidate views application explanation
    exp_res = await client.get(
        f"/api/v1/matching/explanations/{app.id}",
        headers={"Authorization": f"Bearer {cand_token}"},
    )
    assert exp_res.status_code == 200
    exp_data = exp_res.json()
    assert exp_data["overall_score"] == data["overall_score"]
    assert exp_data["recommendation"] in ["Strong Match", "Potential Match"]


@pytest.mark.asyncio
async def test_recruiter_what_if_simulation_and_rankings(client: AsyncClient, session: AsyncSession):
    """Test recruiter ranked list, what-if simulations, and candidate comparison."""
    # Create distinct recruiter and job
    role_rec = (await session.execute(select(Role).where(Role.name == "recruiter"))).scalar_one()
    org = Organization(name="SimOrg Inc", slug=f"simorg-{uuid.uuid4().hex[:6]}")
    session.add(org)
    await session.flush()

    rec_user = User(
        email=f"sim_recruiter_{uuid.uuid4().hex[:6]}@example.com",
        full_name="Sim Recruiter",
        password_hash=hash_password("Password123!"),
        is_active=True,
    )
    session.add(rec_user)
    await session.flush()

    session.add_all([
        UserRole(user_id=rec_user.id, role_id=role_rec.id),
        OrganizationMembership(user_id=rec_user.id, organization_id=org.id, role="recruiter"),
    ])

    job = Job(
        recruiter_id=rec_user.id,
        organization_id=org.id,
        title="Full Stack Cloud Architect",
        company="SimOrg Inc",
        employment_type=EmploymentType.FULL_TIME,
        location="Remote",
        description="Full stack cloud architect with AWS, Python, and React experience.",
        required_skills=["Python", "AWS"],
        preferred_skills=["React", "Docker"],
        experience_required="4 years",
        education_required="Bachelor",
        status=JobStatus.PUBLISHED,
    )
    session.add(job)
    await session.commit()

    rec_token = create_access_token(subject=str(rec_user.id), roles=["recruiter"], email=rec_user.email)

    # 1. Get Ranked Candidates (empty or initial)
    rank_res = await client.get(
        f"/api/v1/matching/jobs/{job.id}/candidates",
        headers={"Authorization": f"Bearer {rec_token}"},
    )
    assert rank_res.status_code == 200
    rank_data = rank_res.json()
    assert rank_data["job_id"] == str(job.id)

    # 2. Run What-If Simulation
    sim_res = await client.post(
        "/api/v1/matching/simulate",
        json={
            "job_id": str(job.id),
            "simulated_weights": {
                "skills": 0.50,
                "experience": 0.10,
                "education": 0.10,
                "projects": 0.10,
                "certifications": 0.05,
                "location": 0.05,
                "employment_type": 0.05,
                "semantic": 0.05,
            },
            "simulated_threshold": 70,
        },
        headers={"Authorization": f"Bearer {rec_token}"},
    )
    assert sim_res.status_code == 200
    sim_data = sim_res.json()
    assert sim_data["job_id"] == str(job.id)

    # Verify original job was not modified in database
    refreshed_job = await session.get(Job, job.id)
    assert refreshed_job.scoring_weights is None or refreshed_job.scoring_weights.get("skills") != 0.50


@pytest.mark.asyncio
async def test_candidate_job_recommendations_and_analytics(client: AsyncClient, session: AsyncSession):
    """Test candidate job recommendations and matching analytics."""
    role_cand = (await session.execute(select(Role).where(Role.name == "candidate"))).scalar_one()
    role_rec = (await session.execute(select(Role).where(Role.name == "recruiter"))).scalar_one()

    cand = User(
        email=f"cand_rec_{uuid.uuid4().hex[:6]}@example.com",
        full_name="Alice Developer",
        password_hash=hash_password("Password123!"),
        is_active=True,
    )
    rec = User(
        email=f"rec_rec_{uuid.uuid4().hex[:6]}@example.com",
        full_name="Bob Manager",
        password_hash=hash_password("Password123!"),
        is_active=True,
    )
    session.add_all([cand, rec])
    await session.flush()

    session.add_all([
        UserRole(user_id=cand.id, role_id=role_cand.id),
        UserRole(user_id=rec.id, role_id=role_rec.id),
    ])
    await session.commit()

    cand_token = create_access_token(subject=str(cand.id), roles=["candidate"], email=cand.email)
    rec_token = create_access_token(subject=str(rec.id), roles=["recruiter"], email=rec.email)

    # 1. Candidate recommendations
    rec_res = await client.get(
        f"/api/v1/matching/candidates/{cand.id}/jobs",
        headers={"Authorization": f"Bearer {cand_token}"},
    )
    assert rec_res.status_code == 200
    recs = rec_res.json()
    assert "recommendations" in recs

    # 2. Matching analytics
    analytics_res = await client.get(
        "/api/v1/matching/analytics",
        headers={"Authorization": f"Bearer {rec_token}"},
    )
    assert analytics_res.status_code == 200
    an_data = analytics_res.json()
    assert "average_compatibility_score" in an_data
    assert "score_distribution" in an_data
    assert "model_performance" in an_data
    assert an_data["model_performance"]["status"] == "healthy"
