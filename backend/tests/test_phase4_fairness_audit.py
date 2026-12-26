"""Tests for Phase 4: Fairness, Bias Auditing, and Responsible AI.

Verifies:
1. Privacy-preserving PII Redaction (PIIRedactor).
2. The 6 Core Measurable Fairness Metrics Suite (DPD, SRR, EOD, TPR, FPR, Group Rates).
3. Controlled Counterfactual Bias Testing (ControlledBiasTester).
4. Mitigation Simulation Sandbox (MitigationSimulationEngine).
5. Audit & Accountability Persistence (FairnessAuditRecord).
6. Admin Diagnostics Real Telemetry.
"""

import pytest
import uuid
from sqlalchemy import select

from app.domain.models import Role, User, UserRole
from app.core.security import hash_password
from app.services.fairness.anonymizer import PIIRedactor
from app.services.fairness.bias_testing import ControlledBiasTester
from app.services.fairness.mitigation_engine import MitigationSimulationEngine
from app.services.fairness.fairness_engine import FairnessEngine

PASSWORD = "TestPassword@123"


async def _mkuser(session, email: str, role_name: str) -> User:
    user = User(
        id=uuid.uuid4(),
        full_name=f"User {email[:5]}",
        email=email,
        password_hash=hash_password(PASSWORD),
    )
    session.add(user)
    await session.flush()
    role_row = (await session.execute(select(Role).where(Role.name == role_name))).scalar_one()
    session.add(UserRole(user_id=user.id, role_id=role_row.id))
    await session.flush()
    return user


async def _auth_token(client, email: str) -> str:
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


# ─── 1. PII Redaction Tests ──────────────────────────────────────────────────

def test_pii_redactor_scrubs_direct_identifiers():
    raw_text = (
        "John Doe (he/him). Contact: john.doe@email.com, Phone: +1-555-123-4567. "
        "Address: 123 Elm St, New York, NY 10001. LinkedIn: linkedin.com/in/johndoe. "
        "Expertise in Python, FastAPI, Docker, and PostgreSQL with 5 years experience."
    )
    redacted, events = PIIRedactor.redact_text(raw_text, candidate_name="John Doe")

    assert "john.doe@email.com" not in redacted
    assert "555-123-4567" not in redacted
    assert "linkedin.com/in/johndoe" not in redacted
    assert "he/him" not in redacted
    assert "10001" not in redacted

    # Invariant: essential qualifications and skills are preserved
    assert "Python" in redacted
    assert "FastAPI" in redacted
    assert "Docker" in redacted
    assert "PostgreSQL" in redacted
    assert len(events) >= 4


def test_pii_redactor_anonymize_profile():
    profile = {
        "full_name": "Jane Smith",
        "email": "jane@techcorp.io",
        "phone": "+91-9876543210",
        "location": "Bangalore, India",
        "bio": "She/her is a Senior Cloud Architect with 8 years in AWS and Kubernetes.",
        "skills": ["AWS", "Kubernetes", "Terraform", "Go"],
    }
    anonymized = PIIRedactor.anonymize_profile(profile)

    assert anonymized["full_name"] == "[ANONYMIZED CANDIDATE]"
    assert anonymized["email"] == "[REDACTED]"
    assert anonymized["phone"] == "[REDACTED]"
    assert "she/her" not in anonymized["bio"].lower()
    assert anonymized["skills"] == ["AWS", "Kubernetes", "Terraform", "Go"]
    assert anonymized["is_anonymized"] is True


# ─── 2. Controlled Bias Testing Tests ────────────────────────────────────────

def test_controlled_bias_testing_framework():
    """Runs counterfactual perturbation tests on synthetic candidates with identical qualifications."""
    result = ControlledBiasTester.run_controlled_experiment(
        target_job_title="Senior Backend Engineer",
        target_skills=["Python", "FastAPI", "PostgreSQL", "Docker", "Microservices"],
        required_exp=5.0,
        archetype_id="senior_backend",
        seed=101,
    )

    assert "raw_evaluation" in result
    assert "redacted_evaluation" in result
    assert "improvement" in result
    assert len(result["cohort_comparisons"]) == 12

    # Under PII redaction, stability score should be high (>= 90%)
    assert result["redacted_evaluation"]["stability_score"] >= 90.0
    # Redacted disparity should be less than or equal to raw disparity
    assert result["redacted_evaluation"]["score_disparity"] <= result["raw_evaluation"]["score_disparity"]
    assert len(result["disparities_detected"]) > 0


# ─── 3. Mitigation Engine Sandbox Tests ──────────────────────────────────────

@pytest.mark.asyncio
async def test_mitigation_simulation_sandbox(session):
    mitig_engine = MitigationSimulationEngine(session)
    result = await mitig_engine.run_mitigation_experiment(
        job_id=None,  # Tests synthetic balanced cohort
        custom_weights={"skills": 0.40, "projects": 0.20, "experience": 0.20, "location": 0.0},
        qualification_threshold=70,
        strip_location_proxy=True,
        strip_institution_proxy=True,
    )

    assert result["is_simulation"] is True
    assert result["production_affected"] is False
    assert "baseline" in result
    assert "mitigated" in result
    assert "impact_summary" in result

    # Check 6 metrics exist in simulated report
    metrics = result["mitigated"]["metrics"]
    assert "selection_rate_by_group" in metrics
    assert "demographic_parity_difference" in metrics
    assert "selection_rate_ratio" in metrics
    assert "equal_opportunity_difference" in metrics
    assert "true_positive_rate" in metrics
    assert "false_positive_rate" in metrics


# ─── 4. FairnessEngine 6-Metric Suite & Audit Tests ─────────────────────────

@pytest.mark.asyncio
async def test_fairness_engine_detailed_suite(session):
    engine = FairnessEngine(session)
    suite = await engine.get_detailed_fairness_suite()

    assert "audit_metadata" in suite
    assert "core_metrics" in suite
    assert "group_rates" in suite
    assert "compliance_status" in suite

    core = suite["core_metrics"]
    assert core["demographic_parity_difference"]["benchmark"] == "|DPD| <= 0.10"
    assert core["selection_rate_ratio"]["benchmark"] == ">= 0.80"
    assert core["equal_opportunity_difference"]["benchmark"] == "|EOD| <= 0.10"


@pytest.mark.asyncio
async def test_fairness_audit_persistence(session):
    admin = await _mkuser(session, f"admin_{uuid.uuid4().hex[:6]}@test.com", "admin")
    engine = FairnessEngine(session)

    # 1. Record audit
    record = await engine.record_audit_run(
        audited_by=admin,
        audit_type="metric_audit",
        dataset_reference="Test Verification Cohort",
        sample_size=25,
        metrics_summary={"dpd": 0.04, "srr": 0.95},
        status="compliant",
        reviewer_notes="Automated test verification of Phase 4 compliance ledger.",
        human_approved=True,
    )
    assert record.id is not None
    assert record.auditor_email == admin.email
    assert record.human_approved is True

    # 2. Retrieve history
    history = await engine.get_audit_history(limit=10)
    assert len(history) >= 1
    found = next((h for h in history if h["id"] == str(record.id)), None)
    assert found is not None
    assert found["reviewer_notes"] == "Automated test verification of Phase 4 compliance ledger."


@pytest.mark.asyncio
async def test_admin_diagnostics_telemetry(session):
    engine = FairnessEngine(session)
    diag = await engine.get_admin_diagnostics()

    assert diag["status"] in ("healthy", "degraded")
    assert "services" in diag
    assert diag["services"]["database"]["status"] == "operational"
    assert diag["services"]["database"]["latency_ms"] >= 0
    assert "ai_matching_pipeline" in diag["services"]
    assert "statistics" in diag
    assert diag["statistics"]["total_audit_runs"] >= 0


# ─── 5. FastAPI REST Endpoints Tests ─────────────────────────────────────────

@pytest.mark.asyncio
async def test_api_detailed_fairness_and_controlled_test(client, session):
    admin = await _mkuser(session, f"admin_{uuid.uuid4().hex[:6]}@test.com", "admin")
    token = await _auth_token(client, admin.email)
    auth_headers = {"Authorization": f"Bearer {token}"}

    # 1. Detailed 6-metric suite
    resp = await client.get("/api/v1/fairness/metrics/detailed", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "core_metrics" in data
    assert "audit_metadata" in data

    # 2. Controlled Counterfactual Bias Test
    test_req = {
        "target_role": "Senior Backend Engineer",
        "archetype_id": "senior_backend",
        "seed": 42,
    }
    resp_test = await client.post("/api/v1/fairness/bias-test/controlled", json=test_req, headers=auth_headers)
    assert resp_test.status_code == 200
    test_data = resp_test.json()
    assert "raw_evaluation" in test_data
    assert "redacted_evaluation" in test_data
    assert len(test_data["cohort_comparisons"]) == 12

    # 3. Mitigation Experiment Sandbox
    mitig_req = {
        "custom_weights": {"skills": 0.35, "projects": 0.15, "location": 0.0},
        "qualification_threshold": 70,
        "strip_location_proxy": True,
    }
    resp_mitig = await client.post("/api/v1/fairness/mitigation-experiment", json=mitig_req, headers=auth_headers)
    assert resp_mitig.status_code == 200
    mitig_data = resp_mitig.json()
    assert mitig_data["is_simulation"] is True

    # 4. Preview PII Redaction
    redact_req = {"text": "Alice Johnson (she/her), email alice@corp.com, phone 555-444-3333."}
    resp_redact = await client.post("/api/v1/fairness/redact-pii", json=redact_req, headers=auth_headers)
    assert resp_redact.status_code == 200
    redact_data = resp_redact.json()
    assert "alice@corp.com" not in redact_data["redacted_text"]

    # 5. Admin Diagnostics
    resp_diag = await client.get("/api/v1/fairness/diagnostics", headers=auth_headers)
    assert resp_diag.status_code == 200
    diag_data = resp_diag.json()
    assert diag_data["services"]["api"]["status"] == "operational"
