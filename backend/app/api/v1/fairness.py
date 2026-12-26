import uuid
from datetime import datetime, timezone
from typing import Any
from pydantic import BaseModel

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_role
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.session import get_db
from app.domain.models import Job, ScreeningResult, User
from app.domain.screening_schemas import (
    AdversarialTestResponse,
    CandidateFairnessResponse,
    FairnessMetricsResponse,
    FairnessOverviewResponse,
    FairnessReportResponse,
    JDAnalysisResponse,
)
from app.services.fairness.fairness_engine import FairnessEngine
from app.services.screening.access import (
    JobAccessDeniedError,
    JobNotFoundError,
    authorize_job_access,
    authorized_job_ids,
)

router = APIRouter(prefix="/fairness", tags=["fairness"])


def _get_fairness_engine(db: AsyncSession = Depends(get_db)) -> FairnessEngine:
    return FairnessEngine(db)


async def _scoped_job_ids(db: AsyncSession, user: User) -> list[uuid.UUID] | None:
    """The jobs this caller may read fairness data for.

    ``None`` means unrestricted and is returned only for a platform admin.
    Everyone else gets an explicit list -- including an empty one, which yields
    empty results rather than platform-wide data. An empty list must never be
    treated as "no filter".
    """
    return await authorized_job_ids(db, user)


async def _require_job(db: AsyncSession, user: User, job_id: uuid.UUID) -> None:
    """Authorize a job-scoped fairness read.

    Raises the same 403/404 pair as the screening workflow, so an unauthorized
    caller cannot distinguish "exists but not yours" from "does not exist".
    """
    try:
        await authorize_job_access(db, job_id, user)
    except (NotFoundError, JobNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except (ForbiddenError, JobAccessDeniedError) as exc:
        raise HTTPException(status_code=403, detail=str(exc))


# --- Fairness Overview ---

@router.get("/overview", response_model=FairnessOverviewResponse)
async def get_fairness_overview(
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Platform overview, narrowed to the caller's authorized jobs."""
    return await engine.get_fairness_overview(
        job_ids=await _scoped_job_ids(db, current_user),
    )


# --- Fairness Metrics ---

@router.get("/metrics", response_model=FairnessMetricsResponse)
async def get_fairness_metrics(
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Score-distribution metrics, narrowed to the caller's authorized jobs."""
    return await engine.get_fairness_metrics(
        job_ids=await _scoped_job_ids(db, current_user),
    )


# --- Fairness Report for Job ---

@router.get("/report/{job_id}", response_model=FairnessReportResponse)
async def get_fairness_report(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    await _require_job(db, current_user, job_id)
    result = await engine.get_fairness_report(job_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# --- Analyze Fairness ---

@router.post("/analyze")
async def analyze_fairness(
    job_id: uuid.UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Analyze one job, or the caller's authorized jobs when ``job_id`` is absent."""
    if job_id is not None:
        await _require_job(db, current_user, job_id)
    result = await engine.analyze_fairness(
        job_id, job_ids=await _scoped_job_ids(db, current_user),
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# --- Detect Ranking Bias ---

@router.get("/bias-detection/{job_id}")
async def detect_ranking_bias(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    await _require_job(db, current_user, job_id)
    return await engine.detect_ranking_bias(job_id)


# --- Adversarial Test ---

@router.post("/adversarial-test", response_model=AdversarialTestResponse)
async def run_adversarial_test(
    job_id: uuid.UUID = Query(...),
    candidate_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Run an explicit adversarial test for a candidate against a job.

    The job is authorized first, then the engine requires a stored screening
    result for that exact (job, candidate) pair, so the candidate id cannot be
    pointed at someone outside the caller's jobs to expose their screening.

    This is the only route that starts a run. Viewing a screening never triggers
    one.
    """
    await _require_job(db, current_user, job_id)
    result = await engine.run_adversarial_test(job_id, candidate_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# --- JD Bias Analysis ---

@router.get("/jd-analysis/{job_id}", response_model=JDAnalysisResponse)
async def analyze_job_description(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    await _require_job(db, current_user, job_id)
    result = await engine.analyze_job_description(job_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# --- Bias Alerts ---

@router.get("/bias-alerts")
async def get_bias_alerts(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    return await engine.get_bias_alerts(
        limit, job_ids=await _scoped_job_ids(db, current_user),
    )


# --- Candidate Fairness View ---

@router.get("/candidate/{candidate_id}", response_model=CandidateFairnessResponse)
async def get_candidate_fairness(
    candidate_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Fairness record for a candidate, limited to the caller's authorized jobs.

    A candidate with no screening inside the caller's scope returns 404, so this
    cannot be used to discover which candidates were screened elsewhere.
    """
    result = await engine.get_candidate_fairness(
        candidate_id, job_ids=await _scoped_job_ids(db, current_user),
    )
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# --- Candidate Self Fairness View ---

@router.get("/my-fairness", response_model=CandidateFairnessResponse)
async def get_my_fairness(
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("candidate")),
):
    """The candidate's own transparency view.

    Already scoped by the authenticated identity, so no job filter applies and
    this must not be given one: the candidate is entitled to their own record
    across every job they applied to.
    """
    result = await engine.get_candidate_fairness(current_user.id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# --- Phase 4: Detailed 6-Metric Fairness Suite ---

@router.get("/metrics/detailed")
async def get_detailed_fairness_suite(
    minimum_group_size: int = Query(5, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Phase 4: Comprehensive 6-metric fairness and disparity evaluation."""
    return await engine.get_detailed_fairness_suite(
        job_ids=await _scoped_job_ids(db, current_user),
        minimum_group_size=minimum_group_size,
    )


# --- Phase 4: Controlled Counterfactual Bias Test ---

class ControlledBiasTestRequest(BaseModel):
    target_role: str = "Senior Backend Engineer"
    target_skills: list[str] | None = None
    required_exp: float = 5.0
    archetype_id: str = "senior_backend"
    seed: int = 42

@router.post("/bias-test/controlled")
async def run_controlled_bias_test(
    body: ControlledBiasTestRequest,
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Run controlled counterfactual perturbation tests on synthetic diverse cohorts."""
    from app.services.fairness.bias_testing import ControlledBiasTester
    return ControlledBiasTester.run_controlled_experiment(
        target_job_title=body.target_role,
        target_skills=body.target_skills,
        required_exp=body.required_exp,
        archetype_id=body.archetype_id,
        seed=body.seed,
    )


# --- Phase 4: Bias Mitigation Simulation Experiment ---

class MitigationExperimentRequest(BaseModel):
    job_id: uuid.UUID | None = None
    custom_weights: dict[str, float] | None = None
    qualification_threshold: int = 70
    strip_location_proxy: bool = False
    strip_institution_proxy: bool = False

@router.post("/mitigation-experiment")
async def run_mitigation_experiment(
    body: MitigationExperimentRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Run an isolated mitigation simulation (weights, thresholds, proxy removals)."""
    if body.job_id:
        await _require_job(db, current_user, body.job_id)
    from app.services.fairness.mitigation_engine import MitigationSimulationEngine
    mitig_engine = MitigationSimulationEngine(db)
    return await mitig_engine.run_mitigation_experiment(
        job_id=body.job_id,
        custom_weights=body.custom_weights,
        qualification_threshold=body.qualification_threshold,
        strip_location_proxy=body.strip_location_proxy,
        strip_institution_proxy=body.strip_institution_proxy,
    )


# --- Phase 4: Audit & Accountability Logging ---

class AuditRunCreateRequest(BaseModel):
    job_id: uuid.UUID | None = None
    audit_type: str = "metric_audit"
    algorithm_version: str = "MatchingEngine v2.4 (Sentence-Transformers + SkillGraph)"
    dataset_reference: str = "Screened Candidate Cohort"
    sample_size: int = 0
    metrics_summary: dict[str, Any] | None = None
    disparities_detected: list[dict[str, Any]] | None = None
    mitigation_config: dict[str, Any] | None = None
    status: str = "compliant"
    reviewer_notes: str | None = None
    human_approved: bool = False

@router.post("/audit-run")
async def record_audit_run(
    body: AuditRunCreateRequest,
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Persist a formal fairness audit or simulation record for regulatory compliance."""
    if body.job_id:
        await _require_job(db, current_user, body.job_id)
    role_name = "admin"
    if hasattr(current_user, "role") and hasattr(current_user.role, "value"):
        role_name = current_user.role.value
    record = await engine.record_audit_run(
        auditor_role=role_name,
        audited_by=current_user,
        audit_type=body.audit_type,
        job_id=body.job_id,
        algorithm_version=body.algorithm_version,
        dataset_reference=body.dataset_reference,
        sample_size=body.sample_size,
        metrics_summary=body.metrics_summary,
        disparities_detected=body.disparities_detected,
        mitigation_config=body.mitigation_config,
        status=body.status,
        reviewer_notes=body.reviewer_notes,
        human_approved=body.human_approved,
    )
    return {"message": "Audit record saved successfully", "id": str(record.id)}


@router.get("/audit-history")
async def get_audit_history(
    job_id: uuid.UUID | None = Query(None),
    audit_type: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Retrieve historical audit records and compliance logs."""
    if job_id:
        await _require_job(db, current_user, job_id)
    return await engine.get_audit_history(job_id=job_id, audit_type=audit_type, limit=limit)


# --- Phase 4: PII Redaction Preview ---

class RedactPIIRequest(BaseModel):
    text: str
    candidate_name: str | None = None

@router.post("/redact-pii")
async def preview_pii_redaction(
    body: RedactPIIRequest,
    current_user: User = Depends(require_role("hr", "recruiter", "admin", "candidate")),
):
    """Preview PII redaction on candidate text."""
    from app.services.fairness.anonymizer import PIIRedactor
    redacted, events = PIIRedactor.redact_text(body.text, candidate_name=body.candidate_name)
    return {
        "original_length": len(body.text),
        "redacted_text": redacted,
        "redaction_events": events,
        "events_count": len(events),
        "notice": "PII removal sanitizes direct identifiers; non-identifying proxy patterns require holistic auditing.",
    }


# --- Phase 4: Admin Diagnostics Telemetry ---

@router.get("/diagnostics")
async def get_admin_diagnostics(
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("admin", "hr", "recruiter")),
):
    """Real-time health, pipeline status, and audit statistics for the Admin Diagnostics dashboard."""
    return await engine.get_admin_diagnostics()


# =============================================================================
# ENHANCED ROLE-BASED FAIRNESS & GOVERNANCE ENDPOINTS (ALL FIVE ROLES)
# =============================================================================

from app.domain.fairness_governance_schemas import (
    CandidateAITransparencyDetail,
    ComprehensiveFairnessOverview,
    CounterfactualSimulationRequest,
    CounterfactualSimulationResponse,
    DemographicAuditDataInput,
    DemographicAuditDataResponse,
    FairnessIncidentResponse,
    FairnessInvestigationCreate,
    FairnessInvestigationResponse,
    HumanReviewRequestCreate,
    HumanReviewRequestResponse,
    HumanReviewStatusUpdate,
    IncidentStatusUpdate,
    InterviewerConsistencyResponse,
    ModelDriftResponse,
    WhatIfSimulationRequest,
    WhatIfSimulationResponse,
)
from app.services.fairness.counterfactual_simulator import CounterfactualSimulator
from app.services.fairness.drift_monitor import DriftMonitor
from app.services.fairness.human_review_service import HumanReviewService
from app.services.fairness.incident_service import IncidentService
from app.services.fairness.interviewer_consistency import InterviewerConsistencyAnalyzer
from app.services.fairness.what_if_simulator import WhatIfSimulator


# -----------------------------------------------------------------------------
# 1. Comprehensive Centralized Suite (All Roles)
# -----------------------------------------------------------------------------

@router.get("/suite")
async def get_comprehensive_fairness_suite(
    job_id: uuid.UUID | None = Query(None),
    organization_id: uuid.UUID | None = Query(None),
    department: str | None = Query(None),
    evaluation_period: str = Query("all_time"),
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("recruiter", "hr", "admin", "super_admin")),
):
    """Centralized 8-stage fairness suite across recruitment pipeline with statistical significance testing."""
    if job_id:
        await _require_job(db, current_user, job_id)
    return await engine.get_comprehensive_fairness_suite(
        job_id=job_id,
        organization_id=organization_id,
        department=department,
        evaluation_period=evaluation_period,
    )


# -----------------------------------------------------------------------------
# 2. Candidate Transparency & Human Review Requests (Candidate Role)
# -----------------------------------------------------------------------------

@router.get("/candidate-transparency/{application_id}")
async def get_candidate_application_transparency(
    application_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("candidate", "recruiter", "hr", "admin")),
):
    """Candidate-facing AI transparency breakdown for an application."""
    service = HumanReviewService(db)
    try:
        return await service.get_candidate_transparency(application_id, current_user)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/human-review-request")
async def submit_candidate_human_review(
    body: HumanReviewRequestCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("candidate")),
):
    """Candidate submits a formal request for human review of an AI evaluation."""
    service = HumanReviewService(db)
    try:
        return await service.submit_human_review_request(
            candidate_user=current_user,
            application_id=body.application_id,
            request_type=body.request_type,
            candidate_explanation=body.candidate_explanation,
            supporting_information=body.supporting_information,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/my-review-requests")
async def get_my_human_review_requests(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("candidate")),
):
    """Lists human review requests submitted by the signed-in candidate."""
    service = HumanReviewService(db)
    return await service.list_review_requests(candidate_id=current_user.id)


@router.post("/demographic-audit")
async def submit_demographic_audit_data(
    body: DemographicAuditDataInput,
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("candidate")),
):
    """Submits voluntary demographic audit data stored separately from ranking features."""
    record = await engine.save_demographic_audit_data(
        candidate_id=current_user.id,
        gender_identity=body.gender_identity,
        ethnicity_race=body.ethnicity_race,
        age_range=body.age_range,
        veteran_status=body.veteran_status,
        disability_status=body.disability_status,
        consent_given=body.consent_given,
    )
    return {
        "id": str(record.id),
        "candidate_id": str(record.candidate_id),
        "gender_identity": record.gender_identity,
        "ethnicity_race": record.ethnicity_race,
        "age_range": record.age_range,
        "veteran_status": record.veteran_status,
        "disability_status": record.disability_status,
        "consent_given": record.consent_given,
        "message": "Voluntary demographic audit preferences recorded securely.",
    }


@router.get("/demographic-audit")
@router.get("/my-demographic-audit")
async def get_my_demographic_audit_data(
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("candidate")),
):
    """Retrieves current candidate's voluntary demographic audit preferences if submitted."""
    record = await engine.get_demographic_audit_data(candidate_id=current_user.id)
    if not record:
        return {"has_submitted": False}
    return {
        "has_submitted": True,
        "gender_identity": record.gender_identity,
        "ethnicity_race": record.ethnicity_race,
        "age_range": record.age_range,
        "veteran_status": record.veteran_status,
        "disability_status": record.disability_status,
        "consent_given": record.consent_given,
        "consent_date": record.consent_date.isoformat() if record.consent_date else None,
    }



# -----------------------------------------------------------------------------
# 3. Recruiter Candidate Comparison & Simulations (Recruiter Role)
# -----------------------------------------------------------------------------

@router.get("/candidate-comparison/{job_id}")
async def get_fair_candidate_comparison(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("recruiter", "hr", "admin")),
):
    """Fair candidate comparison displaying job-related criteria and strictly omitting protected attributes."""
    await _require_job(db, current_user, job_id)
    
    # Query job and screened candidates
    job_stmt = select(Job).where(Job.id == job_id)
    job_res = await db.execute(job_stmt)
    job = job_res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    screen_stmt = (
        select(ScreeningResult, User)
        .join(User, ScreeningResult.candidate_id == User.id)
        .where(ScreeningResult.job_id == job_id)
        .order_by(ScreeningResult.overall_match_score.desc())
        .limit(10)
    )
    screen_res = await db.execute(screen_stmt)
    rows = screen_res.all()

    candidates_comparison = []
    for s, u in rows:
        candidates_comparison.append({
            "candidate_id": u.id,
            "candidate_name": u.full_name,
            "overall_match_score": float(s.overall_match_score),
            "skill_match_score": float(s.skill_match_score or s.overall_match_score),
            "experience_match_score": float(s.experience_match_score or s.overall_match_score),
            "education_match_score": float(s.education_match_score or s.overall_match_score),
            "matched_skills": s.matched_skills or [],
            "missing_required_skills": s.missing_required_skills or [],
            "recommendation": str(s.recommendation) if s.recommendation else "Reviewed",
            "evidence": s.explanation_report or "Evaluated against job skills and experience rubrics.",
            "protected_attributes_excluded": True,
        })

    return {
        "job_id": job.id,
        "job_title": job.title,
        "evaluation_criteria": {
            "required_skills": job.required_skills,
            "preferred_skills": job.preferred_skills,
            "experience_required": job.experience_required,
            "education_required": job.education_required,
        },
        "candidates": candidates_comparison,
        "notice": "Demographic attributes are strictly omitted from comparison view to preserve merit-based evaluation.",
    }


@router.post("/counterfactual-tests")
async def run_counterfactual_simulation(
    body: CounterfactualSimulationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("recruiter", "hr", "admin")),
):
    """Executes a controlled counterfactual fairness simulation on synthetic test data."""
    await _require_job(db, current_user, body.job_id)
    sim = CounterfactualSimulator(db)
    try:
        return await sim.run_simulation(
            job_id=body.job_id,
            candidate_id=body.candidate_id,
            attribute_to_perturb=body.attribute_to_perturb,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/simulations")
async def run_what_if_simulation(
    body: WhatIfSimulationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("recruiter", "hr", "admin")),
):
    """Simulates prospective screening thresholds and weighting adjustments."""
    await _require_job(db, current_user, body.job_id)
    sim = WhatIfSimulator(db)
    try:
        return await sim.simulate_threshold(
            job_id=body.job_id,
            simulated_threshold=body.simulated_threshold,
            simulated_weights=body.simulated_weights,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# -----------------------------------------------------------------------------
# 4. HR Interview & Evaluator Consistency (HR Manager Role)
# -----------------------------------------------------------------------------

@router.get("/interviewer-consistency")
async def get_interviewer_consistency_analysis(
    job_id: uuid.UUID | None = Query(None),
    organization_id: uuid.UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "admin", "super_admin")),
):
    """Evaluates scoring distributions across interviewers and Recruiter vs HR alignment."""
    analyzer = InterviewerConsistencyAnalyzer(db)
    return await analyzer.analyze_consistency(
        organization_id=organization_id,
        job_id=job_id,
    )


@router.get("/review-requests")
async def list_candidate_review_requests(
    job_id: uuid.UUID | None = Query(None),
    organization_id: uuid.UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "recruiter", "admin")),
):
    """Lists candidate review disputes for staff investigation."""
    service = HumanReviewService(db)
    return await service.list_review_requests(
        organization_id=organization_id,
        job_id=job_id,
    )


@router.post("/review-requests/{request_id}/resolve")
async def resolve_candidate_review_request(
    request_id: uuid.UUID,
    body: HumanReviewStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "admin")),
):
    """Resolves a candidate review dispute and recalculates matching scores if warranted."""
    service = HumanReviewService(db)
    try:
        return await service.resolve_review_request(
            request_id=request_id,
            reviewer=current_user,
            status=body.status,
            reviewer_response=body.reviewer_response,
            recalculated_match_score=body.recalculated_match_score,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# -----------------------------------------------------------------------------
# 5. Bias Incident Management & Governance (Org & Platform Admin)
# -----------------------------------------------------------------------------

@router.get("/incidents")
async def list_fairness_incidents(
    organization_id: uuid.UUID | None = Query(None),
    job_id: uuid.UUID | None = Query(None),
    status: str | None = Query(None),
    risk_level: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("recruiter", "hr", "admin", "super_admin")),
):
    """Lists tracked fairness incidents and investigation states."""
    service = IncidentService(db)
    return await service.list_incidents(
        organization_id=organization_id,
        job_id=job_id,
        status=status,
        risk_level=risk_level,
    )


@router.post("/incidents/{incident_id}/investigate")
async def add_incident_investigation_note(
    incident_id: uuid.UUID,
    body: FairnessInvestigationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("recruiter", "hr", "admin", "super_admin")),
):
    """Records an investigation action or note with audit trailing."""
    service = IncidentService(db)
    try:
        return await service.add_investigation_action(
            incident_id=incident_id,
            investigator=current_user,
            action_type=body.action_type,
            notes=body.notes,
            evidence_attachments=body.evidence_attachments,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/incidents/{incident_id}")
async def update_fairness_incident(
    incident_id: uuid.UUID,
    body: IncidentStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "admin", "super_admin")),
):
    """Updates incident status, assignment, or resolution notes."""
    service = IncidentService(db)
    try:
        return await service.update_status(
            incident_id=incident_id,
            status=body.status,
            user=current_user,
            assigned_to_id=body.assigned_to_id,
            resolution_notes=body.resolution_notes,
            corrective_action=body.corrective_action,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# -----------------------------------------------------------------------------
# 6. Platform Model Monitoring & Drift Detection (Platform Admin)
# -----------------------------------------------------------------------------

@router.get("/platform/model-drift")
async def get_model_fairness_drift(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Monitors model version fairness stability and drift thresholds."""
    monitor = DriftMonitor(db)
    return await monitor.get_drift_status()


@router.get("/organizations/{organization_id}/audit-report")
async def get_organization_audit_report(
    organization_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    engine: FairnessEngine = Depends(_get_fairness_engine),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Provides downloadable organization fairness audit report."""
    suite = await engine.get_comprehensive_fairness_suite(organization_id=organization_id)
    return {
        "organization_id": organization_id,
        "generated_at": datetime.now(timezone.utc),
        "audited_by": current_user.full_name,
        "compliance_status": suite.get("overall_status"),
        "overall_score": suite.get("overall_fairness_score"),
        "demographic_coverage_pct": suite.get("demographic_coverage_pct"),
        "stages": suite.get("stages"),
        "recommendations": suite.get("recommendations"),
        "download_url": f"/api/v1/fairness/organizations/{organization_id}/audit-report.pdf",
    }
