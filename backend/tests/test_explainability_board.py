"""Tests for the upgraded Explainability Board using multiple real resume/job combinations."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.enums import JobStatus, MembershipStatus, RoleName
from app.domain.models import (
    CandidateProfile,
    CandidateSkill,
    Education,
    Experience,
    Job,
    Organization,
    OrganizationMembership,
    ParsedResumeData,
    Resume,
    ScreeningResult,
    Skill,
    User,
)
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.xai_engine import XAIEngine


@pytest.mark.asyncio
async def test_explainability_multiple_resumes_and_exact_backend_alignment(
    session: AsyncSession,
    _create_user_with_role,
):
    org = Organization(id=uuid.uuid4(), name="XAI Org", slug=f"xai-{uuid.uuid4().hex[:6]}", status="active")
    session.add(org)
    await session.flush()

    rec, _ = await _create_user_with_role("Rec XAI", f"rec_{uuid.uuid4().hex[:6]}@xai.test", "Pass@123", "recruiter")
    cand1, _ = await _create_user_with_role("Alice Strong", f"alice_{uuid.uuid4().hex[:6]}@xai.test", "Pass@123", "candidate")
    cand2, _ = await _create_user_with_role("Ben Partial", f"ben_{uuid.uuid4().hex[:6]}@xai.test", "Pass@123", "candidate")
    session.add(OrganizationMembership(user_id=rec.id, organization_id=org.id, role=RoleName.RECRUITER.value, status=MembershipStatus.ACTIVE.value))
    await session.flush()

    custom_weights = {
        "skills": 0.40,
        "experience": 0.20,
        "education": 0.15,
        "projects": 0.05,
        "certifications": 0.05,
        "location": 0.05,
        "employment_type": 0.05,
        "semantic": 0.05,
    }
    job = Job(
        id=uuid.uuid4(),
        organization_id=org.id,
        recruiter_id=rec.id,
        title="Full-Stack Python Engineer",
        company="XAI Corp",
        description="Build FastAPI backends and React frontends with PostgreSQL and Docker.",
        location="Remote",
        employment_type="full_time",
        experience_required="3 years",
        education_required="B.Tech",
        required_skills=["Python", "FastAPI", "React", "PostgreSQL"],
        preferred_skills=["Docker", "Redis"],
        scoring_weights=custom_weights,
        status=JobStatus.PUBLISHED.value,
        application_deadline=datetime.now(timezone.utc) + timedelta(days=10),
    )
    session.add(job)
    await session.flush()

    # Create skills catalog entries
    skill_objs = {}
    for s_name in ["Python", "FastAPI", "React", "PostgreSQL", "Docker", "GraphQL", "Java"]:
        sk = Skill(name=s_name, category="technical")
        session.add(sk)
        await session.flush()
        skill_objs[s_name] = sk

    # ── Candidate 1: Strong match WITH parsed resume, experience, education ──
    p1 = CandidateProfile(user_id=cand1.id, location="Remote")
    session.add(p1)
    await session.flush()
    for s_name in ["Python", "FastAPI", "React", "PostgreSQL", "Docker", "GraphQL"]:
        session.add(CandidateSkill(profile_id=p1.id, skill_id=skill_objs[s_name].id))
    session.add(Experience(
        profile_id=p1.id,
        job_title="Senior Engineer",
        company="CloudCo",
        start_date=date(2021, 1, 1),
        end_date=date(2026, 1, 1),
    ))
    session.add(Education(
        profile_id=p1.id,
        institution="VTU",
        degree="B.Tech in Computer Science",
    ))
    r1 = Resume(
        user_id=cand1.id,
        profile_id=p1.id,
        original_filename="alice.pdf",
        storage_path="/uploads/alice.pdf",
        file_size=2048,
        file_type="pdf",
        file_hash="abc123",
        status="parsed",
        is_primary=True,
    )
    session.add(r1)
    await session.flush()
    session.add(ParsedResumeData(
        resume_id=r1.id,
        raw_text=(
            "Built scalable Python and FastAPI APIs backed by PostgreSQL.\n"
            "Created React UIs and deployed containers with Docker.\n"
            "Extra skill: GraphQL federation."
        ),
        skills=["Python", "FastAPI", "React", "PostgreSQL", "Docker", "GraphQL"],
        experience=[{"title": "Senior Engineer", "company": "CloudCo", "description": "Python FastAPI PostgreSQL"}],
    ))

    # Real MatchingEngine score calculation for Candidate 1
    s1_skill = MatchingEngine.calculate_skill_match_enhanced(
        ["Python", "FastAPI", "React", "PostgreSQL", "Docker", "GraphQL"],
        job.required_skills,
        job.preferred_skills,
    )
    s1_exp = MatchingEngine.calculate_experience_match(5.0, job.experience_required)
    s1_edu = MatchingEngine.calculate_education_match(["B.Tech in Computer Science"], job.education_required)
    s1_sem = MatchingEngine.calculate_semantic_similarity("Python FastAPI React PostgreSQL Docker", job.description)
    s1_overall = MatchingEngine.calculate_overall_score(
        s1_skill[0], s1_exp, s1_edu, 70, 50, 100, 100, s1_sem, weights=custom_weights,
    )
    sr1 = ScreeningResult(
        job_id=job.id,
        candidate_id=cand1.id,
        resume_id=r1.id,
        overall_match_score=s1_overall,
        skill_match_score=s1_skill[0],
        experience_match_score=s1_exp,
        education_match_score=s1_edu,
        project_match_score=70,
        certification_match_score=50,
        location_match_score=100,
        employment_type_match_score=100,
        semantic_match_score=s1_sem,
        matched_skills=s1_skill[1],
        missing_required_skills=s1_skill[2],
        missing_preferred_skills=s1_skill[3],
        scoring_weights=custom_weights,
    )
    session.add(sr1)

    # ── Candidate 2: Partial match, NO resume, NO education, identical dummy fallback check ──
    p2 = CandidateProfile(user_id=cand2.id, location="Remote")
    session.add(p2)
    await session.flush()
    session.add(CandidateSkill(profile_id=p2.id, skill_id=skill_objs["Python"].id))
    session.add(CandidateSkill(profile_id=p2.id, skill_id=skill_objs["Java"].id))
    s2_skill = MatchingEngine.calculate_skill_match_enhanced(["Python", "Java"], job.required_skills, job.preferred_skills)
    s2_overall = MatchingEngine.calculate_overall_score(
        s2_skill[0], 20, 20, 20, 20, 20, 20, 20, weights=custom_weights,
    )
    sr2 = ScreeningResult(
        job_id=job.id,
        candidate_id=cand2.id,
        overall_match_score=s2_overall,
        skill_match_score=s2_skill[0],
        experience_match_score=20,
        education_match_score=20,
        project_match_score=20,
        certification_match_score=20,
        location_match_score=20,
        employment_type_match_score=20,
        semantic_match_score=20,
        matched_skills=["Python", "GhostSkillNotInResume"],  # verify no fake snippet invented!
        missing_required_skills=s2_skill[2],
        scoring_weights=custom_weights,
    )
    session.add(sr2)
    await session.commit()

    xai = XAIEngine(session)
    exp1 = await xai.explain_candidate(cand1.id, job.id)
    exp2 = await xai.explain_candidate(cand2.id, job.id)

    # 1. Exact agreement with backend scoring engine & custom weights
    weighted_sum_1 = sum(f["score"] * f["weight"] for f in exp1["feature_importance"])
    assert abs(weighted_sum_1 - s1_overall) <= 1.5
    assert exp1["scoring_weights_source"] == "stored_screening_weights"
    assert exp1["overall_score"] == s1_overall

    # 2. Separate required, preferred, missing, and additional skills
    assert set(exp1["matched_required_skills"]) == {"Python", "FastAPI", "React", "PostgreSQL"}
    assert "Docker" in exp1["matched_preferred_skills"]
    assert "GraphQL" in exp1["additional_skills"]
    assert "FastAPI" in exp2["missing_skills"]
    assert "Java" in exp2["additional_skills"]

    # 3. Real verbatim resume evidence (never fabricated!)
    ev1_map = {e["skill"]: e for e in exp1["skill_evidence"]}
    assert ev1_map["Python"]["evidence_found"] is True
    assert "Python" in (ev1_map["Python"]["snippet"] or "")

    ev2_map = {e["skill"]: e for e in exp2["skill_evidence"]}
    assert ev2_map["GhostSkillNotInResume"]["evidence_found"] is False
    assert ev2_map["GhostSkillNotInResume"]["snippet"] is None

    # 4. Experience & education relevance
    assert exp1["experience_relevance"]["status"] == "meets"
    assert exp1["education_relevance"]["status"] == "meets"
    assert exp2["education_relevance"]["status"] == "not_provided"

    # 5. Ranking explanation matches real DB positions
    assert exp1["ranking_explanation"]["rank"] == 1
    assert exp1["ranking_explanation"]["total_screened"] == 2
    assert exp1["ranking_explanation"]["gap_to_next"] == s1_overall - s2_overall
    assert exp2["ranking_explanation"]["rank"] == 2
    assert exp2["ranking_explanation"]["gap_to_top"] == s1_overall - s2_overall

    # 6. Honest limitations & semantic similarity disclaimer
    joined_lims = " ".join(exp2["limitations"]).lower()
    assert "semantic similarity" in joined_lims
    assert "not hiring prediction accuracy" in joined_lims
    assert "no parsed resume" in joined_lims
    assert "ghostskillnotinresume" in joined_lims


@pytest.mark.asyncio
async def test_explainability_does_not_fabricate_identical_dimension_scores(
    session: AsyncSession,
    _create_user_with_role,
):
    org = Organization(id=uuid.uuid4(), name="NoFake Org", slug=f"nf-{uuid.uuid4().hex[:6]}", status="active")
    session.add(org)
    await session.flush()

    rec, _ = await _create_user_with_role("Rec NF", f"rnf_{uuid.uuid4().hex[:6]}@nf.test", "Pass@123", "recruiter")
    cand, _ = await _create_user_with_role("Cand NF", f"cnf_{uuid.uuid4().hex[:6]}@nf.test", "Pass@123", "candidate")
    job = Job(
        id=uuid.uuid4(),
        organization_id=org.id,
        recruiter_id=rec.id,
        title="QA Engineer",
        company="NoFake Inc",
        description="Testing",
        location="Remote",
        employment_type="full_time",
        status=JobStatus.PUBLISHED.value,
        application_deadline=datetime.now(timezone.utc) + timedelta(days=5),
    )
    session.add(job)
    await session.flush()

    sr = ScreeningResult(
        job_id=job.id,
        candidate_id=cand.id,
        overall_match_score=60,
        skill_match_score=60,
        experience_match_score=60,
        education_match_score=60,
        project_match_score=60,
        certification_match_score=60,
        location_match_score=60,
        employment_type_match_score=60,
        semantic_match_score=60,
    )
    session.add(sr)
    await session.commit()

    res = await XAIEngine(session).explain_candidate(cand.id, job.id)
    # Every dimension MUST remain exactly 60 (old bug returned 64, 66, 68, 59!)
    for feat in res["feature_importance"]:
        assert feat["score"] == 60
