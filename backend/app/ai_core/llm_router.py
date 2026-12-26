"""Multi-LLM Router with automatic fallback, retries, and health checking.

Routes requests through a priority-ordered chain of providers.
Falls back to the next provider on failure, timeout, or rate limit.
Users never notice provider switching.
"""

from __future__ import annotations

import asyncio
import time
from collections import deque
from datetime import datetime, timezone
from typing import AsyncIterator

from app.ai_core.llm_client import LLMMessage, LLMResponse, LLMToolCall
from app.ai_core.providers.base import LLMProvider, ProviderHealth, ProviderStatus, ProviderConfig
from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger(__name__)
settings = get_settings()


class LLMRouter:
    """Routes LLM requests through a chain of providers with automatic fallback."""

    def __init__(self) -> None:
        self._providers: list[LLMProvider] = []
        self._initialized = False
        # Lightweight in-process runtime telemetry (resets on server restart;
        # never stores prompts, responses, or API keys).
        self._telemetry_started_at: str = datetime.now(timezone.utc).isoformat()
        self._total_requests: int = 0
        self._successful_requests: int = 0
        self._failed_requests: int = 0
        self._fallback_count: int = 0
        self._latencies_ms: deque[float] = deque(maxlen=500)
        self._provider_usage: dict[str, dict[str, int | float]] = {}

    def _record_provider_attempt(
        self,
        provider_name: str,
        *,
        success: bool,
        latency_ms: float = 0.0,
    ) -> None:
        bucket = self._provider_usage.setdefault(
            provider_name,
            {"requests": 0, "successes": 0, "failures": 0, "total_latency_ms": 0.0},
        )
        bucket["requests"] = int(bucket["requests"]) + 1
        if success:
            bucket["successes"] = int(bucket["successes"]) + 1
        else:
            bucket["failures"] = int(bucket["failures"]) + 1
        bucket["total_latency_ms"] = float(bucket["total_latency_ms"]) + max(latency_ms, 0.0)

    def _record_usage(
        self,
        provider_name: str,
        *,
        success: bool,
        fallback: bool = False,
        latency_ms: float = 0.0,
        record_provider: bool = True,
    ) -> None:
        self._total_requests += 1
        if success and not fallback:
            self._successful_requests += 1
        elif fallback:
            self._fallback_count += 1
            if not success:
                self._failed_requests += 1
        else:
            self._failed_requests += 1
        if latency_ms >= 0:
            self._latencies_ms.append(latency_ms)

        if record_provider:
            self._record_provider_attempt(provider_name, success=success, latency_ms=latency_ms)

    def _ensure_providers(self) -> None:
        if self._initialized:
            return
        self._initialized = True

        if settings.gemini_api_key:
            from app.ai_core.providers.gemini_provider import GeminiProvider
            self._providers.append(GeminiProvider(ProviderConfig(
                name="gemini",
                api_key=settings.gemini_api_key,
                model=settings.gemini_model,
                timeout_seconds=settings.llm_timeout_seconds,
                max_retries=settings.llm_max_retries,
                priority=1,
            )))
            logger.info("Registered Gemini provider (model=%s)", settings.gemini_model)

        if settings.groq_api_key:
            from app.ai_core.providers.groq_provider import GroqProvider
            self._providers.append(GroqProvider(ProviderConfig(
                name="groq",
                api_key=settings.groq_api_key,
                model=settings.groq_model,
                timeout_seconds=settings.llm_timeout_seconds,
                max_retries=settings.llm_max_retries,
                priority=2,
            )))
            logger.info("Registered Groq provider (model=%s)", settings.groq_model)

        if settings.openrouter_api_key:
            from app.ai_core.providers.openrouter_provider import OpenRouterProvider
            self._providers.append(OpenRouterProvider(ProviderConfig(
                name="openrouter",
                api_key=settings.openrouter_api_key,
                model=settings.openrouter_model,
                timeout_seconds=settings.llm_timeout_seconds,
                max_retries=settings.llm_max_retries,
                priority=3,
            )))
            logger.info("Registered OpenRouter provider (model=%s)", settings.openrouter_model)

        if settings.openai_api_key:
            from app.ai_core.providers.groq_provider import GroqProvider
            self._providers.append(GroqProvider(ProviderConfig(
                name="openai",
                api_key=settings.openai_api_key,
                base_url=settings.openai_base_url,
                model=settings.llm_model,
                timeout_seconds=settings.llm_timeout_seconds,
                max_retries=settings.llm_max_retries,
                priority=4,
            )))
            logger.info("Registered OpenAI-compatible provider (model=%s)", settings.llm_model)

        if settings.ollama_url:
            from app.ai_core.providers.ollama_provider import OllamaProvider
            self._providers.append(OllamaProvider(ProviderConfig(
                name="ollama",
                base_url=settings.ollama_url,
                model=settings.ollama_model,
                timeout_seconds=settings.llm_timeout_seconds,
                max_retries=1,
                priority=5,
            )))
            logger.info("Registered Ollama provider (model=%s)", settings.ollama_model)

        if not self._providers:
            logger.warning("No LLM providers configured – using rule-based fallback only")

    def _get_available_providers(self) -> list[LLMProvider]:
        self._ensure_providers()
        return [p for p in self._providers if p.health.is_available]

    def _get_healthy_or_all(self) -> list[LLMProvider]:
        available = self._get_available_providers()
        if not available:
            return self._providers[:1] if self._providers else []
        return available

    async def chat(
        self,
        messages: list[LLMMessage],
        tools: list[dict] | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> LLMResponse:
        self._ensure_providers()
        providers = self._get_healthy_or_all()
        if not providers:
            resp = await self._fallback_response(messages)
            self._record_usage("rule-based-fallback", success=True, fallback=True, latency_ms=0.0)
            return resp

        temp = temperature if temperature is not None else settings.llm_temperature
        tokens = max_tokens or settings.llm_max_tokens

        request_start = time.perf_counter()
        last_error: Exception | None = None
        for provider in providers:
            for attempt in range(1, provider.config.max_retries + 1):
                call_start = time.perf_counter()
                try:
                    result = await provider.chat(messages, tools, temp, tokens)
                    elapsed_ms = (time.perf_counter() - call_start) * 1000.0
                    if result.content or result.tool_calls:
                        self._record_usage(provider.name, success=True, fallback=False, latency_ms=elapsed_ms)
                        return result
                    self._record_provider_attempt(provider.name, success=False, latency_ms=elapsed_ms)
                    logger.warning("Empty response from %s (attempt %d)", provider.name, attempt)
                    last_error = ValueError("Empty response")
                except asyncio.TimeoutError:
                    elapsed_ms = (time.perf_counter() - call_start) * 1000.0
                    self._record_provider_attempt(provider.name, success=False, latency_ms=elapsed_ms)
                    logger.warning("Timeout from %s (attempt %d/%d)", provider.name, attempt, provider.config.max_retries)
                    last_error = TimeoutError(f"{provider.name} timed out")
                except Exception as exc:
                    elapsed_ms = (time.perf_counter() - call_start) * 1000.0
                    self._record_provider_attempt(provider.name, success=False, latency_ms=elapsed_ms)
                    error_str = str(exc).lower()
                    logger.warning("Provider %s failed (attempt %d/%d): %s", provider.name, attempt, provider.config.max_retries, exc)
                    last_error = exc
                    if any(kw in error_str for kw in ["rate", "limit", "429", "too many"]):
                        provider.health.status = ProviderStatus.DEGRADED
                        break
                    if any(kw in error_str for kw in ["401", "403", "unauthorized", "invalid api key"]):
                        provider.health.status = ProviderStatus.UNHEALTHY
                        break
                if attempt < provider.config.max_retries:
                    await asyncio.sleep(0.5 * attempt)

        total_elapsed_ms = (time.perf_counter() - request_start) * 1000.0
        logger.error("All providers exhausted (last_error=%s), falling back to rule-based response", type(last_error).__name__ if last_error else "unknown")
        resp = await self._fallback_response(messages)
        self._record_usage("rule-based-fallback", success=False, fallback=True, latency_ms=total_elapsed_ms)
        return resp

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        tools: list[dict] | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> AsyncIterator[str]:
        self._ensure_providers()
        providers = self._get_healthy_or_all()
        if not providers:
            resp = await self._fallback_response(messages)
            self._record_usage("rule-based-fallback", success=True, fallback=True, latency_ms=0.0)
            yield resp.content
            return

        temp = temperature if temperature is not None else settings.llm_temperature
        tokens = max_tokens or settings.llm_max_tokens

        request_start = time.perf_counter()
        for provider in providers:
            call_start = time.perf_counter()
            try:
                async for chunk in provider.stream_chat(messages, tools, temp, tokens):
                    yield chunk
                elapsed_ms = (time.perf_counter() - call_start) * 1000.0
                self._record_usage(provider.name, success=True, fallback=False, latency_ms=elapsed_ms)
                return
            except Exception as exc:
                elapsed_ms = (time.perf_counter() - call_start) * 1000.0
                self._record_provider_attempt(provider.name, success=False, latency_ms=elapsed_ms)
                logger.warning("Streaming failed on %s: %s – trying next provider", provider.name, exc)
                continue

        total_elapsed_ms = (time.perf_counter() - request_start) * 1000.0
        resp = await self._fallback_response(messages)
        self._record_usage("rule-based-fallback", success=False, fallback=True, latency_ms=total_elapsed_ms)
        yield resp.content

    async def _fallback_response(self, messages: list[LLMMessage]) -> LLMResponse:
        last_msg = messages[-1].content if messages else ""
        q = last_msg.lower()
        if any(kw in q for kw in ["system health", "active users", "audit", "security audit"]):
            content = "I cannot verify live system health without querying the monitoring API. Open Admin Dashboard → Platform Health for real-time backend, database, Redis, Celery, and WebSocket status, or Audit Logs for recorded events."
        elif any(kw in q for kw in ["application", "status", "applied", "my application"]):
            content = "Your applications are actively tracked in the platform. You can review your applied positions, interview statuses, and recruiter/HR decision updates in the 'My Applications' section."
        elif any(kw in q for kw in ["pipeline", "hiring report", "hiring pipeline", "time-to-hire"]):
            content = "The hiring pipeline is active across your organization. You can view candidates awaiting HR interviews, evaluate candidate competencies, and record final decisions in the HR Oversight Dashboard."
        elif any(kw in q for kw in ["top", "best", "rank", "candidate"]):
            content = "I can help you find and rank candidates. Please use the platform's screening and ranking features for the most accurate results."
        elif any(kw in q for kw in ["interview", "schedule", "question"]):
            content = "I can help with interview scheduling and question generation. Navigate to the Interview Intelligence section for full capabilities."
        elif any(kw in q for kw in ["report", "analytics", "summary"]):
            content = "I can help generate reports. Please specify the report type and time range you're interested in."
        elif any(kw in q for kw in ["fairness", "bias", "diversity"]):
            content = "I can analyze fairness and bias metrics. Use the Fairness Engine dashboard for detailed bias analysis."
        elif any(kw in q for kw in ["resume", "parse", "score", "improve my profile"]):
            content = "I can help analyze resumes and profile scores. Upload your latest resume or check Resume Intelligence to review match scores and missing skills."
        elif any(kw in q for kw in ["search", "find", "react", "developer", "job"]):
            content = "I can help you search for candidates and jobs. Try using the search features on the platform for detailed results."
        elif any(kw in q for kw in ["hello", "hi", "hey"]):
            content = "Hello! I'm your AI HR Intelligence Assistant. I can help you with candidate search, interview management, analytics, and more. What would you like to do?"
        else:
            content = "I'm your AI Hiring Assistant. I can help you with candidate search, interview scheduling, application status, resume evaluation, and recruitment analytics. Ask me any question or choose one of the suggested prompts!"
        return LLMResponse(
            content=content,
            tokens_used=0,
            latency_ms=0,
            model="rule-based-fallback",
        )

    def list_providers(self) -> list[dict]:
        self._ensure_providers()
        return [
            {
                "name": p.name,
                "model": p.config.model,
                "status": p.health.status.value,
                "success_rate": round(p.health.success_rate, 2),
                "avg_latency_ms": round(p.health.avg_latency_ms, 1),
                "total_requests": p.health.total_requests,
            }
            for p in self._providers
        ]

    def get_telemetry(self) -> dict:
        """Return non-sensitive in-process LLM router telemetry.

        Never exposes API keys, credentials, prompts, or user content.
        Counters reset when the backend process restarts.
        """
        self._ensure_providers()
        latencies = list(self._latencies_ms)
        avg_latency = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
        provider_usage = {}
        for name, stats in self._provider_usage.items():
            reqs = int(stats["requests"])
            provider_usage[name] = {
                "requests": reqs,
                "successes": int(stats["successes"]),
                "failures": int(stats["failures"]),
                "avg_latency_ms": round(float(stats["total_latency_ms"]) / reqs, 2) if reqs else 0.0,
            }
        return {
            "scope": "in_process_runtime",
            "telemetry_started_at": self._telemetry_started_at,
            "configured_provider_count": len(self._providers),
            "available_provider_count": sum(1 for p in self._providers if p.health.is_available),
            "total_requests": self._total_requests,
            "successful_requests": self._successful_requests,
            "failed_requests": self._failed_requests,
            "fallback_count": self._fallback_count,
            "avg_latency_ms": avg_latency,
            "provider_usage": provider_usage,
            "providers": self.list_providers(),
            "availability_status": (
                "online"
                if any(p.health.is_available for p in self._providers)
                else ("fallback_only" if not self._providers else "degraded")
            ),
        }

    async def close(self) -> None:
        for p in self._providers:
            try:
                await p.close()
            except Exception:
                pass


llm_router = LLMRouter()
