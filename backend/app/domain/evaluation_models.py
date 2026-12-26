"""SQLAlchemy models for AI model evaluation runs and history."""

from __future__ import annotations

import uuid

from sqlalchemy import Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDMixin


class AIEvaluationRun(Base, UUIDMixin, TimestampMixin):
    """Persisted snapshot of an AI evaluation run.

    Stores aggregate metrics computed on labelled synthetic benchmark datasets
    (no candidate PII or API credentials are ever stored here).
    """

    __tablename__ = "ai_evaluation_runs"

    version_label: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    triggered_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    dataset_name: Mapped[str] = mapped_column(String(120), nullable=False)
    dataset_version: Mapped[str] = mapped_column(String(40), nullable=False, default="1.0.0")
    dataset_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    threshold: Mapped[float] = mapped_column(Float, nullable=False, default=50.0)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="completed", index=True)

    # Metric payloads (strictly aggregate benchmark metrics; no PII)
    classification_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    ranking_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    model_comparison: Mapped[list | None] = mapped_column(JSON, nullable=True)
    parsing_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    explainability_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    system_snapshot: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
