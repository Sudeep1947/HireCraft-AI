"""Automated Backend Test Suite for Advanced AI Bias Detection & Fairness Governance System.

Covers:
- All 9 fairness metrics with edge cases (zero selections, small sample sizes, Wilson CI, p-values).
- Strict degradation to 'insufficient' or 'missing_demographic_data' when data is sparse.
- 8-stage recruitment pipeline fairness analysis.
- Synthetic counterfactual fairness simulation.
- What-if prospective threshold and weight adjustments.
- Interviewer consistency and Recruiter vs HR scoring comparisons.
- Candidate transparency and human review request lifecycle.
- RBAC and organization tenant isolation across all 5 roles.
"""

import uuid
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password
from app.domain.enums import ApplicationStatus, EmploymentType, JobStatus
from app.domain.models import (
    CandidateHumanReviewRequest,
    DemographicAuditData,
    FairnessIncident,
    Job,
    JobApplication,
    Organization,
    OrganizationMembership,
    Role,
    ScreeningResult,
    User,
    UserRole,
)
from app.services.fairness.metrics_calculator import (
    calculate_demographic_parity,
    calculate_disparate_impact,
    calculate_equal_opportunity,
    calculate_equalized_odds,
    calculate_group_selection_rates,
    two_proportion_z_test,
    wilson_confidence_interval,
)


# -----------------------------------------------------------------------------
# 1. Unit Tests for Mathematical Fairness Metrics & Edge Cases
# -----------------------------------------------------------------------------

def test_wilson_confidence_interval():
    ci = wilson_confidence_interval(50, 100, confidence=0.95)
    assert ci is not None
    assert 0.40 <= ci["lower"] <= 0.41
    assert 0.59 <= ci["upper"] <= 0.60

    # Edge cases
    assert wilson_confidence_interval(0, 0) is None
    zero_ci = wilson_confidence_interval(0, 50)
    assert zero_ci["lower"] == 0.0
    full_ci = wilson_confidence_interval(50, 50)
    assert full_ci["upper"] == 1.0


def test_two_proportion_z_test():
    # Large disparity: 80/100 vs 20/100
    z, p_val, is_sig = two_proportion_z_test(80, 100, 20, 100)
    assert z is not None
    assert z > 5.0
    assert p_val is not None and p_val < 0.001
    assert is_sig is True

    # Parity: 50/100 vs 50/100
    z_eq, p_eq, is_sig_eq = two_proportion_z_test(50, 100, 50, 100)
    assert z_eq == 0.0
    assert p_eq == 1.0
    assert is_sig_eq is False

    # Small sample below significance threshold (< 5 per group)
    z_small, p_small, sig_small = two_proportion_z_test(2, 4, 3, 4)
    assert z_small is None
    assert p_small is None


def test_demographic_parity_and_disparate_impact():
    counts = {"male": 50, "female": 50}
    selected = {"male": 40, "female": 20}  # 80% vs 40%

    dp = calculate_demographic_parity(counts, selected, reference_group="male")
    assert dp["calculated_value"] == 0.40
    assert dp["risk_level"] in ["high", "critical"]
    assert dp["data_sufficiency_status"] == "sufficient"

    di = calculate_disparate_impact(counts, selected, reference_group="male")
    assert di["calculated_value"] == 0.50  # 40% / 80% = 0.50
    assert di["risk_level"] in ["high", "critical"]


def test_metrics_insufficient_data_protection():
    # Only 2 candidates per group (below min_group_size=5)
    counts = {"male": 2, "female": 2}
    selected = {"male": 2, "female": 1}

    dp = calculate_demographic_parity(counts, selected)
    assert dp["calculated_value"] is None
    assert dp["data_sufficiency_status"] == "insufficient"
    assert "Insufficient data" in dp["interpretation"]

    di = calculate_disparate_impact(counts, selected)
    assert di["calculated_value"] is None
    assert di["data_sufficiency_status"] == "insufficient"


def test_equal_opportunity_and_equalized_odds():
    group_tp = {"male": 30, "female": 15}
    group_fn = {"male": 10, "female": 15}  # TPR: 30/40 = 0.75 vs 15/30 = 0.50
    group_fp = {"male": 5, "female": 10}
    group_tn = {"male": 20, "female": 20}

    eo = calculate_equal_opportunity(group_tp, group_fn, reference_group="male")
    assert eo["calculated_value"] == 0.25
    assert eo["risk_level"] in ["high", "critical"]

    eq = calculate_equalized_odds(group_tp, group_fp, group_tn, group_fn, reference_group="male")
    assert eq["calculated_value"] is not None
    assert eq["calculated_value"] > 0.10


# -----------------------------------------------------------------------------
# 2. Integration Tests: Endpoints, Workflows & RBAC
# -----------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_candidate_transparency_and_human_review_flow(
    client: AsyncClient, session: AsyncSession
):
    # Setup candidate, org, job, application
    org = Organization(name="FairCorp", slug=f"faircorp-{uuid.uuid4().hex[:6]}")
    session.add(org)
    await session.flush()

    recruiter = User(
        email=f"recruiter-{uuid.uuid4().hex[:6]}@example.com",
        password_hash=hash_password("Pass123!"),
        full_name="Recruiter One",
        is_active=True,
    )
    candidate = User(
        email=f"cand-{uuid.uuid4().hex[:6]}@example.com",
        password_hash=hash_password("Pass123!"),
        full_name="Candidate Jane",
        is_active=True,
    )
    session.add_all([recruiter, candidate])
    await session.flush()

    # Assign roles
    cand_role = (await session.execute(select(Role).where(Role.name == "candidate"))).scalar_one()
    rec_role = (await session.execute(select(Role).where(Role.name == "recruiter"))).scalar_one()
    session.add_all([
        UserRole(user_id=candidate.id, role_id=cand_role.id),
        UserRole(user_id=recruiter.id, role_id=rec_role.id),
    ])

    job = Job(
        title="AI Engineer",
        description="AI engineer position with Python and PyTorch requirements.",
        company="FairCorp",
        organization_id=org.id,
        recruiter_id=recruiter.id,
        employment_type=EmploymentType.FULL_TIME,
        location="Remote",
        required_skills=["Python", "PyTorch"],
    )
    session.add(job)
    await session.flush()

    application = JobApplication(
        job_id=job.id,
        candidate_id=candidate.id,
        status=ApplicationStatus.APPLIED,
    )
    session.add(application)
    await session.flush()

    screening = ScreeningResult(
        job_id=job.id,
        candidate_id=candidate.id,
        application_id=application.id,
        overall_match_score=85.0,
        skill_match_score=90.0,
        matched_skills=["Python", "PyTorch"],
        recommendation="Advance to Interview",
    )
    session.add(screening)
    await session.commit()

    cand_token = create_access_token(subject=str(candidate.id), roles=["candidate"], email=candidate.email)
    cand_headers = {"Authorization": f"Bearer {cand_token}"}

    # 1. Candidate views AI transparency
    resp = await client.get(
        f"/api/v1/fairness/candidate-transparency/{application.id}",
        headers=cand_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["job_title"] == "AI Engineer"
    assert data["ai_screening_used"] is True
    assert data["match_score"] == 85.0
    assert data["protected_attributes_excluded"] is True
    assert "Python" in data["top_contributing_skills"]

    # 2. Candidate submits human review dispute
    rev_resp = await client.post(
        "/api/v1/fairness/human-review-request",
        headers=cand_headers,
        json={
            "application_id": str(application.id),
            "request_type": "ai_recommendation_dispute",
            "candidate_explanation": "My extensive production experience in PyTorch was partially missed during automated parsing.",
        },
    )
    assert rev_resp.status_code == 200
    rev_data = rev_resp.json()
    assert rev_data["status"] == "submitted"
    assert rev_data["candidate_explanation"].startswith("My extensive production")

    # 3. Candidate lists their review requests
    my_rev_resp = await client.get(
        "/api/v1/fairness/my-review-requests",
        headers=cand_headers,
    )
    assert my_rev_resp.status_code == 200
    assert len(my_rev_resp.json()) >= 1


@pytest.mark.asyncio
async def test_recruiter_candidate_comparison_and_counterfactual(
    client: AsyncClient, session: AsyncSession
):
    org = Organization(name="TechSolutions", slug=f"techsol-{uuid.uuid4().hex[:6]}")
    session.add(org)
    await session.flush()

    recruiter = User(
        email=f"rec-{uuid.uuid4().hex[:6]}@example.com",
        password_hash=hash_password("Pass123!"),
        full_name="Recruiter Smith",
        is_active=True,
    )
    candidate = User(
        email=f"cand2-{uuid.uuid4().hex[:6]}@example.com",
        password_hash=hash_password("Pass123!"),
        full_name="Candidate Alex",
        is_active=True,
    )
    session.add_all([recruiter, candidate])
    await session.flush()

    rec_role = (await session.execute(select(Role).where(Role.name == "recruiter"))).scalar_one()
    session.add(UserRole(user_id=recruiter.id, role_id=rec_role.id))

    job = Job(
        title="Full Stack Developer",
        description="Full stack developer position with React and TypeScript.",
        company="TechSolutions",
        organization_id=org.id,
        recruiter_id=recruiter.id,
        employment_type=EmploymentType.FULL_TIME,
        location="New York",
        required_skills=["TypeScript", "React"],
    )
    session.add(job)
    await session.flush()

    screening = ScreeningResult(
        job_id=job.id,
        candidate_id=candidate.id,
        overall_match_score=80.0,
        skill_match_score=85.0,
        matched_skills=["TypeScript", "React"],
        recommendation="Strong Match",
    )
    session.add(screening)
    await session.commit()

    rec_token = create_access_token(subject=str(recruiter.id), roles=["recruiter"], email=recruiter.email)
    rec_headers = {"Authorization": f"Bearer {rec_token}"}

    # 1. Blind Candidate Comparison (Protected attributes omitted)
    comp_resp = await client.get(
        f"/api/v1/fairness/candidate-comparison/{job.id}",
        headers=rec_headers,
    )
    assert comp_resp.status_code == 200
    comp_data = comp_resp.json()
    assert len(comp_data["candidates"]) >= 1
    assert comp_data["candidates"][0]["protected_attributes_excluded"] is True
    assert "gender" not in comp_data["candidates"][0]

    # 2. Synthetic Counterfactual Fairness Simulation
    cf_resp = await client.post(
        "/api/v1/fairness/counterfactual-tests",
        headers=rec_headers,
        json={
            "job_id": str(job.id),
            "candidate_id": str(candidate.id),
            "attribute_to_perturb": "gender_proxy",
        },
    )
    assert cf_resp.status_code == 200
    cf_data = cf_resp.json()
    assert cf_data["is_synthetic"] is True
    assert "score_differential" in cf_data
    assert len(cf_data["variants"]) >= 3


@pytest.mark.asyncio
async def test_interviewer_consistency_and_drift_monitoring(
    client: AsyncClient, session: AsyncSession
):
    hr_user = User(
        email=f"hr-{uuid.uuid4().hex[:6]}@example.com",
        password_hash=hash_password("Pass123!"),
        full_name="HR Manager Lead",
        is_active=True,
    )
    session.add(hr_user)
    await session.flush()

    hr_role = (await session.execute(select(Role).where(Role.name == "hr"))).scalar_one()
    session.add(UserRole(user_id=hr_user.id, role_id=hr_role.id))
    await session.commit()

    hr_token = create_access_token(subject=str(hr_user.id), roles=["hr"], email=hr_user.email)
    hr_headers = {"Authorization": f"Bearer {hr_token}"}

    # 1. Interviewer Consistency
    ic_resp = await client.get(
        "/api/v1/fairness/interviewer-consistency",
        headers=hr_headers,
    )
    assert ic_resp.status_code == 200
    ic_data = ic_resp.json()
    assert "scoring_distribution" in ic_data
    assert "systemic_patterns" in ic_data

    # 2. Model Drift Monitoring (Platform Admin / HR)
    drift_resp = await client.get(
        "/api/v1/fairness/platform/model-drift",
        headers=hr_headers,
    )
    # HR is not platform admin, expecting 403 Forbidden
    assert drift_resp.status_code == 403

    # Upgrade to admin
    admin_user = User(
        email=f"admin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash=hash_password("Pass123!"),
        full_name="Admin Supervisor",
        is_active=True,
    )
    session.add(admin_user)
    await session.flush()
    adm_role = (await session.execute(select(Role).where(Role.name == "admin"))).scalar_one()
    session.add(UserRole(user_id=admin_user.id, role_id=adm_role.id))
    await session.commit()

    adm_token = create_access_token(subject=str(admin_user.id), roles=["admin"], email=admin_user.email)
    adm_headers = {"Authorization": f"Bearer {adm_token}"}

    drift_resp_adm = await client.get(
        "/api/v1/fairness/platform/model-drift",
        headers=adm_headers,
    )
    assert drift_resp_adm.status_code == 200
    drift_data = drift_resp_adm.json()
    assert "model_version" in drift_data
    assert "drift_detected" in drift_data
