"""Tests for AI Model Evaluation & Intelligence Dashboard."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_core.llm_router import LLMRouter
from app.core.security import create_access_token
from app.domain.enums import MembershipStatus, RoleName
from app.domain.models import Organization, OrganizationMembership
from app.services.evaluation.ai_evaluation_service import (
    AIEvaluationService,
    compute_binary_classification_metrics,
)


def _auth_header(user_id: uuid.UUID, email: str, role: str) -> dict[str, str]:
    token = create_access_token(
        subject=str(user_id),
        roles=[role],
        email=email,
    )
    return {"Authorization": f"Bearer {token}"}


# ─── Unit Tests: Metrics & Evaluators ──────────────────────────────────────


def test_binary_classification_metrics_exact():
    y_true = [1, 1, 1, 0, 0, 0]
    y_pred = [1, 1, 0, 1, 0, 0]
    res = compute_binary_classification_metrics(y_true, y_pred)

    assert res["dataset_size"] == 6
    assert res["tp"] == 2
    assert res["fp"] == 1
    assert res["tn"] == 2
    assert res["fn"] == 1
    assert res["correct_predictions"] == 4
    assert res["incorrect_predictions"] == 2
    assert res["precision"] == round(2 / 3, 4)
    assert res["recall"] == round(2 / 3, 4)
    assert res["f1_score"] == round(2 / 3, 4)
    assert res["accuracy"] == round(4 / 6, 4)
    assert res["confusion_matrix"]["matrix"] == [[2, 1], [1, 2]]


def test_binary_classification_metrics_zero_division_and_empty():
    empty = compute_binary_classification_metrics([], [])
    assert empty["precision"] == 0.0
    assert empty["recall"] == 0.0
    assert empty["f1_score"] == 0.0
    assert empty["accuracy"] == 0.0

    all_neg = compute_binary_classification_metrics([0, 0], [0, 0])
    assert all_neg["precision"] == 0.0
    assert all_neg["recall"] == 0.0
    assert all_neg["f1_score"] == 0.0
    assert all_neg["accuracy"] == 1.0


def test_binary_classification_metrics_length_mismatch():
    with pytest.raises(ValueError):
        compute_binary_classification_metrics([1, 0], [1])


def test_dataset_metadata_has_no_raw_pii():
    datasets = AIEvaluationService.list_datasets()
    assert len(datasets) >= 1
    ds = datasets[0]
    assert ds["name"] == "default_synthetic_v1"
    assert ds["contains_real_pii"] is False
    assert ds["matching_pairs"] >= 7
    assert ds["annotated_resumes"] >= 4
    assert "resume_text" not in ds


def test_model_comparison_and_explainability_evaluation():
    result = AIEvaluationService.evaluate_matching_and_models(threshold=50.0)
    cls = result["classification_metrics"]
    assert cls["dataset_size"] == 7
    assert cls["tp"] + cls["fp"] + cls["tn"] + cls["fn"] == 7
    assert "confusion_matrix" in cls
    assert "predictions" in cls
    # Ensure no raw resume text leaked into prediction rows
    for row in cls["predictions"]:
        assert "resume_text" not in row

    comparable_ids = {m["model_id"] for m in result["model_comparison"] if m["comparable"]}
    assert {
        "hybrid_matching_v1",
        "skill_based_v1",
        "semantic_similarity_v1",
        "keyword_overlap_fallback",
    }.issubset(comparable_ids)

    # Configured LLM providers must NOT claim comparable accuracy offline
    for row in result["model_comparison"]:
        if row["category"] == "configured_llm_provider":
            assert row["comparable"] is False
            assert row["precision"] is None
            assert row["f1_score"] is None

    ex = result["explainability_metrics"]
    assert 0.0 <= ex["matched_skill_evidence_rate"] <= 1.0
    assert 0.0 <= ex["missing_skill_accuracy_rate"] <= 1.0
    assert 0.0 <= ex["factor_alignment_rate"] <= 1.0
    assert ex["factor_checks_total"] == 7


def test_resume_parsing_evaluation():
    res = AIEvaluationService.evaluate_resume_parsing()
    assert res["data_origin"] == "synthetic_annotated_benchmark"
    assert res["contains_real_pii"] is False
    assert res["resumes_evaluated"] == 4
    assert 0.0 <= res["skill_extraction_precision"] <= 1.0
    assert 0.0 <= res["skill_extraction_recall"] <= 1.0
    assert 0.0 <= res["education_extraction_accuracy"] <= 1.0
    assert 0.0 <= res["experience_extraction_accuracy"] <= 1.0
    assert 0.0 <= res["certification_extraction_accuracy"] <= 1.0
    assert len(res["per_resume"]) == 4


def test_llm_router_telemetry_tracks_without_secrets():
    router = LLMRouter()
    router._initialized = True
    router._providers = []
    router._record_usage("rule-based-fallback", success=True, fallback=True, latency_ms=1.5)
    router._record_usage("mock-provider", success=True, fallback=False, latency_ms=42.5)
    tel = router.get_telemetry()

    assert tel["scope"] == "in_process_runtime"
    assert tel["total_requests"] == 2
    assert tel["successful_requests"] == 1
    assert tel["fallback_count"] == 1
    assert tel["avg_latency_ms"] == 22.0
    assert "api_key" not in str(tel).lower()


# ─── API Tests: RBAC, Validation, History, Export & Tenant Isolation ───────


@pytest.mark.asyncio
async def test_api_rbac_permissions(
    client: AsyncClient,
    _create_user_with_role,
):
    # Unauthenticated -> 401
    r_unauth = await client.get("/api/v1/ai-evaluation/monitoring")
    assert r_unauth.status_code == 401

    cand, _ = await _create_user_with_role("Cand Eval", "cand_eval@test.com", "Pass@123", "candidate")
    rec, _ = await _create_user_with_role("Rec Eval", "rec_eval@test.com", "Pass@123", "recruiter")
    admin, _ = await _create_user_with_role("Admin Eval", "admin_eval@test.com", "Pass@123", "super_admin")

    # Candidate & Recruiter denied (403)
    for user, role in [(cand, "candidate"), (rec, "recruiter")]:
        hdr = _auth_header(user.id, user.email, role)
        assert (await client.get("/api/v1/ai-evaluation/datasets", headers=hdr)).status_code == 403
        assert (await client.get("/api/v1/ai-evaluation/monitoring", headers=hdr)).status_code == 403
        assert (await client.post("/api/v1/ai-evaluation/runs", json={}, headers=hdr)).status_code == 403

    # Super Admin allowed
    admin_hdr = _auth_header(admin.id, admin.email, "super_admin")
    r_ds = await client.get("/api/v1/ai-evaluation/datasets", headers=admin_hdr)
    assert r_ds.status_code == 200
    assert r_ds.json()[0]["contains_real_pii"] is False

    r_mon = await client.get("/api/v1/ai-evaluation/monitoring", headers=admin_hdr)
    assert r_mon.status_code == 200
    mon = r_mon.json()
    assert mon["llm_runtime"]["scope"] == "in_process_runtime"
    assert len(mon["unavailable_metrics"]) >= 1
    assert "api_key" not in str(mon).lower()


@pytest.mark.asyncio
async def test_api_invalid_inputs_rejected(
    client: AsyncClient,
    _create_user_with_role,
):
    admin, _ = await _create_user_with_role("Admin Val", "admin_val@test.com", "Pass@123", "super_admin")
    hdr = _auth_header(admin.id, admin.email, "super_admin")

    # Threshold out of bounds
    r1 = await client.post("/api/v1/ai-evaluation/runs", json={"threshold": 150}, headers=hdr)
    assert r1.status_code == 422

    r2 = await client.post("/api/v1/ai-evaluation/runs", json={"threshold": -5}, headers=hdr)
    assert r2.status_code == 422

    # Unknown dataset
    r3 = await client.post("/api/v1/ai-evaluation/runs", json={"dataset_name": "evil_dataset"}, headers=hdr)
    assert r3.status_code == 422

    # Empty version label
    r4 = await client.post("/api/v1/ai-evaluation/runs", json={"version_label": ""}, headers=hdr)
    assert r4.status_code == 422


@pytest.mark.asyncio
async def test_api_run_history_compare_export_and_tenant_isolation(
    client: AsyncClient,
    session: AsyncSession,
    _create_user_with_role,
):
    org_a = Organization(id=uuid.uuid4(), name="Org A Eval", slug=f"org-a-{uuid.uuid4().hex[:6]}", status="active")
    org_b = Organization(id=uuid.uuid4(), name="Org B Eval", slug=f"org-b-{uuid.uuid4().hex[:6]}", status="active")
    session.add_all([org_a, org_b])
    await session.flush()

    admin_a, _ = await _create_user_with_role("OrgA Admin", f"orga_{uuid.uuid4().hex[:6]}@test.com", "Pass@123", "organization_admin")
    admin_b, _ = await _create_user_with_role("OrgB Admin", f"orgb_{uuid.uuid4().hex[:6]}@test.com", "Pass@123", "organization_admin")
    super_admin, _ = await _create_user_with_role("Super Eval", f"sup_{uuid.uuid4().hex[:6]}@test.com", "Pass@123", "super_admin")

    session.add(OrganizationMembership(
        user_id=admin_a.id, organization_id=org_a.id, role=RoleName.ORG_ADMIN.value, status=MembershipStatus.ACTIVE.value
    ))
    session.add(OrganizationMembership(
        user_id=admin_b.id, organization_id=org_b.id, role=RoleName.ORG_ADMIN.value, status=MembershipStatus.ACTIVE.value
    ))
    await session.commit()

    hdr_a = _auth_header(admin_a.id, admin_a.email, "organization_admin")
    hdr_b = _auth_header(admin_b.id, admin_b.email, "organization_admin")
    hdr_sup = _auth_header(super_admin.id, super_admin.email, "super_admin")

    # Org A creates two runs with different thresholds
    r_run1 = await client.post(
        "/api/v1/ai-evaluation/runs",
        json={"version_label": "org-a-t50", "threshold": 50.0},
        headers=hdr_a,
    )
    assert r_run1.status_code == 201
    run1_id = r_run1.json()["id"]

    r_run2 = await client.post(
        "/api/v1/ai-evaluation/runs",
        json={"version_label": "org-a-t30", "threshold": 30.0},
        headers=hdr_a,
    )
    assert r_run2.status_code == 201
    run2_id = r_run2.json()["id"]

    # Org A lists history & compares
    list_a = await client.get("/api/v1/ai-evaluation/runs", headers=hdr_a)
    assert list_a.status_code == 200
    assert {r["id"] for r in list_a.json()} >= {run1_id, run2_id}

    cmp_a = await client.get(f"/api/v1/ai-evaluation/compare?base_id={run1_id}&target_id={run2_id}", headers=hdr_a)
    assert cmp_a.status_code == 200
    assert len(cmp_a.json()["deltas"]) >= 10

    # Export JSON & CSV
    exp_json = await client.get(f"/api/v1/ai-evaluation/runs/{run1_id}/export?format=json", headers=hdr_a)
    assert exp_json.status_code == 200
    assert "classification_metrics" in exp_json.json()

    exp_csv = await client.get(f"/api/v1/ai-evaluation/runs/{run1_id}/export?format=csv", headers=hdr_a)
    assert exp_csv.status_code == 200
    assert "Section,Metric,Value,Data Origin" in exp_csv.text

    # Org B CANNOT see, read, compare, or export Org A's runs (strict tenant isolation)
    list_b = await client.get("/api/v1/ai-evaluation/runs", headers=hdr_b)
    assert list_b.status_code == 200
    assert run1_id not in {r["id"] for r in list_b.json()}

    assert (await client.get(f"/api/v1/ai-evaluation/runs/{run1_id}", headers=hdr_b)).status_code == 403
    assert (await client.get(f"/api/v1/ai-evaluation/runs/{run1_id}/export?format=json", headers=hdr_b)).status_code == 403
    assert (await client.get(f"/api/v1/ai-evaluation/compare?base_id={run1_id}&target_id={run2_id}", headers=hdr_b)).status_code == 403

    # Super Admin can see Org A's run
    assert (await client.get(f"/api/v1/ai-evaluation/runs/{run1_id}", headers=hdr_sup)).status_code == 200
