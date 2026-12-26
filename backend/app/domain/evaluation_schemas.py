"""Pydantic schemas for AI Model Evaluation & Intelligence Dashboard."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class EvaluationRunCreateRequest(BaseModel):
    """Input payload to trigger a new benchmark evaluation run."""

    version_label: str = Field(
        default="v1.0-eval",
        min_length=1,
        max_length=80,
        description="Human-readable label for tracking evaluation versions (e.g. v1.2-tuned).",
    )
    dataset_name: Literal["default_synthetic_v1"] = Field(
        default="default_synthetic_v1",
        description="Approved evaluation dataset identifier.",
    )
    threshold: float = Field(
        default=50.0,
        ge=0.0,
        le=100.0,
        description="Binary classification threshold applied to hybrid match scores (0-100).",
    )
    notes: str | None = Field(
        default=None,
        max_length=500,
        description="Optional evaluator notes.",
    )


class EvaluationRunSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    version_label: str
    organization_id: uuid.UUID | None = None
    dataset_name: str
    dataset_version: str
    dataset_size: int
    threshold: float
    status: str
    precision: float | None = None
    recall: float | None = None
    f1_score: float | None = None
    accuracy: float | None = None
    ndcg_at_3: float | None = None
    skill_extraction_f1: float | None = None
    evidence_rate: float | None = None
    notes: str | None = None
    created_at: datetime


class EvaluationRunDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())

    id: uuid.UUID
    version_label: str
    organization_id: uuid.UUID | None = None
    dataset_name: str
    dataset_version: str
    dataset_size: int
    threshold: float
    status: str
    classification_metrics: dict[str, Any] | None = None
    ranking_metrics: dict[str, Any] | None = None
    model_comparison: list[dict[str, Any]] | None = None
    parsing_metrics: dict[str, Any] | None = None
    explainability_metrics: dict[str, Any] | None = None
    system_snapshot: dict[str, Any] | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class EvaluationDatasetMeta(BaseModel):
    name: str
    label: str
    description: str
    data_origin: str
    contains_real_pii: bool
    matching_version: str
    parsing_version: str
    matching_jobs: int
    matching_pairs: int
    annotated_resumes: int


class EvaluationDeltaItem(BaseModel):
    metric: str
    base: float | int | None = None
    target: float | int | None = None
    delta: float | None = None


class EvaluationCompareResponse(BaseModel):
    base_run: dict[str, Any]
    target_run: dict[str, Any]
    deltas: list[EvaluationDeltaItem]


class AISystemMonitoringResponse(BaseModel):
    llm_runtime: dict[str, Any]
    database_records: dict[str, Any]
    semantic_backend: str
    unavailable_metrics: list[str]
