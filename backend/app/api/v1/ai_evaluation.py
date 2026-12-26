"""RBAC-protected API router for AI Model Evaluation & Intelligence Dashboard."""

from __future__ import annotations

import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_role
from app.db.session import get_db
from app.domain.evaluation_models import AIEvaluationRun
from app.domain.evaluation_schemas import (
    AISystemMonitoringResponse,
    EvaluationCompareResponse,
    EvaluationDatasetMeta,
    EvaluationRunCreateRequest,
    EvaluationRunDetail,
    EvaluationRunSummary,
)
from app.domain.models import OrganizationMembership, User
from app.services.evaluation.ai_evaluation_service import AIEvaluationService

router = APIRouter(prefix="/ai-evaluation", tags=["ai-evaluation"])


def _is_platform_admin(user: User) -> bool:
    role_names = {ur.role.name for ur in user.roles}
    return bool(role_names & {"admin", "super_admin"})


async def _resolve_org_scope(db: AsyncSession, user: User) -> tuple[bool, uuid.UUID | None]:
    """Return (is_platform_admin, organization_id).

    Platform admins have unrestricted visibility (org_id=None).
    Organization admins are strictly scoped to their active organization.
    """
    if _is_platform_admin(user):
        return True, None

    stmt = (
        select(OrganizationMembership.organization_id)
        .where(
            OrganizationMembership.user_id == user.id,
            OrganizationMembership.status == "active",
        )
        .limit(1)
    )
    org_id = (await db.execute(stmt)).scalar_one_or_none()
    if org_id is None:
        raise HTTPException(
            status_code=403,
            detail="Active organization membership required to access AI evaluation data.",
        )
    return False, org_id


def _assert_run_access(
    run: AIEvaluationRun,
    *,
    is_platform_admin: bool,
    org_id: uuid.UUID | None,
) -> None:
    if is_platform_admin:
        return
    if run.organization_id is None or run.organization_id != org_id:
        raise HTTPException(status_code=403, detail="Access denied to this evaluation run.")


def _to_summary(run: AIEvaluationRun) -> EvaluationRunSummary:
    cls_m = run.classification_metrics or {}
    rk = run.ranking_metrics or {}
    pm = run.parsing_metrics or {}
    ex = run.explainability_metrics or {}
    return EvaluationRunSummary(
        id=run.id,
        version_label=run.version_label,
        organization_id=run.organization_id,
        dataset_name=run.dataset_name,
        dataset_version=run.dataset_version,
        dataset_size=run.dataset_size,
        threshold=run.threshold,
        status=run.status,
        precision=cls_m.get("precision"),
        recall=cls_m.get("recall"),
        f1_score=cls_m.get("f1_score"),
        accuracy=cls_m.get("accuracy"),
        ndcg_at_3=rk.get("ndcg_at_3"),
        skill_extraction_f1=pm.get("skill_extraction_f1"),
        evidence_rate=ex.get("matched_skill_evidence_rate"),
        notes=run.notes,
        created_at=run.created_at,
    )


@router.get("/datasets", response_model=list[EvaluationDatasetMeta])
async def list_evaluation_datasets(
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """Return metadata for approved evaluation datasets (no raw resumes or PII)."""
    await _resolve_org_scope(db, current_user)
    return AIEvaluationService.list_datasets()


@router.get("/monitoring", response_model=AISystemMonitoringResponse)
async def get_ai_system_monitoring(
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """Return live AI telemetry (in-process runtime counters + persisted DB stats)."""
    is_admin, org_id = await _resolve_org_scope(db, current_user)
    service = AIEvaluationService(db)
    return await service.get_system_monitoring(
        organization_id=None if is_admin else org_id
    )


@router.post("/runs", response_model=EvaluationRunDetail, status_code=201)
async def run_evaluation(
    body: EvaluationRunCreateRequest,
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """Execute deterministic AI benchmark evaluation and persist historical record."""
    is_admin, org_id = await _resolve_org_scope(db, current_user)
    service = AIEvaluationService(db)
    try:
        run = await service.run_and_persist(
            version_label=body.version_label,
            dataset_name=body.dataset_name,
            threshold=body.threshold,
            triggered_by_id=current_user.id,
            organization_id=None if is_admin else org_id,
            notes=body.notes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return EvaluationRunDetail.model_validate(run)


@router.get("/runs", response_model=list[EvaluationRunSummary])
async def list_evaluation_runs(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """List persisted AI evaluation runs scoped by tenant."""
    is_admin, org_id = await _resolve_org_scope(db, current_user)
    service = AIEvaluationService(db)
    runs = await service.list_runs(
        organization_id=org_id,
        is_platform_admin=is_admin,
        limit=limit,
    )
    return [_to_summary(r) for r in runs]


@router.get("/runs/{run_id}", response_model=EvaluationRunDetail)
async def get_evaluation_run(
    run_id: uuid.UUID,
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve a single evaluation run (enforces tenant isolation)."""
    is_admin, org_id = await _resolve_org_scope(db, current_user)
    service = AIEvaluationService(db)
    run = await service.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found.")
    _assert_run_access(run, is_platform_admin=is_admin, org_id=org_id)
    return EvaluationRunDetail.model_validate(run)


@router.get("/compare", response_model=EvaluationCompareResponse)
async def compare_evaluation_runs(
    base_id: uuid.UUID = Query(...),
    target_id: uuid.UUID = Query(...),
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """Compare two historical evaluation runs and compute metric deltas."""
    is_admin, org_id = await _resolve_org_scope(db, current_user)
    service = AIEvaluationService(db)
    base = await service.get_run(base_id)
    target = await service.get_run(target_id)
    if base is None or target is None:
        raise HTTPException(status_code=404, detail="One or both evaluation runs were not found.")
    _assert_run_access(base, is_platform_admin=is_admin, org_id=org_id)
    _assert_run_access(target, is_platform_admin=is_admin, org_id=org_id)
    return service.compare_runs(base, target)


@router.get("/runs/{run_id}/export")
async def export_evaluation_run(
    run_id: uuid.UUID,
    format: Literal["json", "csv"] = Query(default="json"),
    current_user: User = Depends(require_role("admin", "super_admin", "organization_admin")),
    db: AsyncSession = Depends(get_db),
):
    """Export an evaluation report as JSON or CSV (no API keys or candidate PII)."""
    is_admin, org_id = await _resolve_org_scope(db, current_user)
    service = AIEvaluationService(db)
    run = await service.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found.")
    _assert_run_access(run, is_platform_admin=is_admin, org_id=org_id)

    safe_label = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in run.version_label)
    if format == "csv":
        csv_body = service.export_run_csv(run)
        return Response(
            content=csv_body,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="ai_eval_{safe_label}.csv"'},
        )

    payload = EvaluationRunDetail.model_validate(run).model_dump(mode="json")
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="ai_eval_{safe_label}.json"'},
    )
