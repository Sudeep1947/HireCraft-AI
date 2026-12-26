"""Focused regression tests for HireCraft AI reliability & quality improvements."""

from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.ai_core.llm_client import LLMMessage, LLMResponse
from app.ai_core.llm_router import LLMRouter
from app.ai_core.providers.base import ProviderConfig, ProviderHealth, ProviderStatus
from app.services.assessment.scoring import compute_result
from app.services.audit_service import _redact_sensitive
from app.services.candidate.resume import UPLOAD_DIR, ResumeService


def test_audit_redacts_sensitive_keys_recursively() -> None:
    payload = {
        "email": "user@example.com",
        "password": "plain-password",
        "nested": {
            "access_token": "abc.def.ghi",
            "api_key": "sk-12345",
            "role": "recruiter",
        },
        "items": [{"refresh_token": "rt-999", "status": "ok"}],
    }
    redacted = _redact_sensitive(payload)
    assert redacted["email"] == "user@example.com"
    assert redacted["password"] == "[REDACTED]"
    assert redacted["nested"]["access_token"] == "[REDACTED]"
    assert redacted["nested"]["api_key"] == "[REDACTED]"
    assert redacted["nested"]["role"] == "recruiter"
    assert redacted["items"][0]["refresh_token"] == "[REDACTED]"
    assert redacted["items"][0]["status"] == "ok"


def test_scoring_deduplicates_answers_clamps_fraction_and_counts_unanswered() -> None:
    qs = [
        {"id": "q1", "question_type": "mcq", "skill": "python", "difficulty": "easy", "points": 10.0},
        {"id": "q2", "question_type": "mcq", "skill": "sql", "difficulty": "medium", "points": 10.0},
    ]
    # Duplicate q1 with inflated fraction 1.5, q2 unanswered -> should score 10/20 = 50.0
    answers = [
        {"question_id": "q1", "score_fraction": 0.5, "is_correct": False, "time_taken_seconds": 10},
        {"question_id": "q1", "score_fraction": 1.5, "is_correct": True, "time_taken_seconds": 20},
    ]
    out = compute_result(qs, answers)
    assert out["overall_score"] == 50.0
    assert out["skill_scores"]["python"] == 100.0


@pytest.mark.asyncio
async def test_resume_upload_rejects_corrupted_pdf_before_writing_to_disk(session) -> None:
    before = set(UPLOAD_DIR.glob("*.pdf")) if UPLOAD_DIR.exists() else set()
    svc = ResumeService(session)
    with pytest.raises(ValueError, match="PDF|supported format|corrupted"):
        await svc.upload_resume(
            user_id=uuid.uuid4(),
            profile_id=uuid.uuid4(),
            file_content=b"NOT_A_REAL_PDF_CONTENT",
            original_filename="corrupt.pdf",
        )
    after = set(UPLOAD_DIR.glob("*.pdf")) if UPLOAD_DIR.exists() else set()
    assert after == before


@pytest.mark.asyncio
async def test_llm_router_tracks_provider_failure_and_does_not_double_count() -> None:
    router = LLMRouter()
    router._initialized = True

    failing = MagicMock()
    failing.name = "mock-primary"
    failing.config = ProviderConfig(name="mock-primary", model="m1", max_retries=1, priority=1)
    failing.health = ProviderHealth(provider="mock-primary", status=ProviderStatus.HEALTHY)
    failing.chat = AsyncMock(side_effect=RuntimeError("429 rate limit exceeded"))

    router._providers = [failing]

    resp = await router.chat([LLMMessage(role="user", content="system health status")])
    assert resp.model == "rule-based-fallback"
    assert "Platform Health" in resp.content
    assert "operational" not in resp.content.lower()

    telemetry = router.get_telemetry()
    assert telemetry["total_requests"] == 1
    assert telemetry["failed_requests"] == 1
    assert telemetry["fallback_count"] == 1
    assert telemetry["provider_usage"]["mock-primary"]["failures"] == 1
