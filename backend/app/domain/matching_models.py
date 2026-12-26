"""Domain models for Semantic Matching, Simulations, and Matching Analytics."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.domain.models import TimestampMixin, UUIDMixin


class MatchingEvaluationRecord(Base, UUIDMixin, TimestampMixin):
    """Audit record of a semantic matching run between a candidate and a job."""
    __tablename__ = "matching_evaluations"

    job_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True, index=True
    )
    overall_score: Mapped[int] = mapped_column(Integer, nullable=False)
    required_skill_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    preferred_skill_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    experience_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    education_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    project_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    certification_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    semantic_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    matched_skills: Mapped[list | None] = mapped_column(JSON, nullable=True)
    missing_required_skills: Mapped[list | None] = mapped_column(JSON, nullable=True)
    missing_preferred_skills: Mapped[list | None] = mapped_column(JSON, nullable=True)
    transferable_skills: Mapped[list | None] = mapped_column(JSON, nullable=True)
    match_evidence: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    feature_contributions: Mapped[list | None] = mapped_column(JSON, nullable=True)
    scoring_weights_used: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    model_version: Mapped[str] = mapped_column(String(100), default="MatchingEngine-v2", nullable=False)
    evaluation_latency_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    job: Mapped["Job"] = relationship("Job")
    candidate: Mapped["User"] = relationship("User")


class MatchingSimulationRecord(Base, UUIDMixin, TimestampMixin):
    """Stores what-if recruiter simulations without modifying job or candidate records."""
    __tablename__ = "matching_simulations"

    job_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recruiter_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    original_weights: Mapped[dict] = mapped_column(JSON, nullable=False)
    simulated_weights: Mapped[dict] = mapped_column(JSON, nullable=False)
    simulated_required_skills: Mapped[list | None] = mapped_column(JSON, nullable=True)
    simulated_preferred_skills: Mapped[list | None] = mapped_column(JSON, nullable=True)
    simulated_experience_required: Mapped[str | None] = mapped_column(String(255), nullable=True)
    simulation_results: Mapped[list | None] = mapped_column(JSON, nullable=True)
    candidates_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_score_shift: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    job: Mapped["Job"] = relationship("Job")
    recruiter: Mapped["User"] = relationship("User")
