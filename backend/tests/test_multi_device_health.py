"""Focused tests for multi-device health checks and WebSocket hub stats."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient

from app.services.interview.interview_video_service import VideoRoomHub


class _FakeSocket:
    def __init__(self) -> None:
        self.messages: list[dict] = []
        self.closed_code: int | None = None

    async def send_json(self, message: dict) -> None:
        self.messages.append(message)

    async def close(self, code: int = 1000) -> None:
        self.closed_code = code


@pytest.mark.asyncio
async def test_health_endpoints_return_real_checks_without_secrets(client: AsyncClient) -> None:
    live = await client.get("/api/v1/health/live")
    assert live.status_code == 200
    assert live.json()["status"] == "alive"

    resp = await client.get("/api/v1/health")
    assert resp.status_code in (200, 503)
    body = resp.json()
    checks = body["checks"]
    assert "backend_api" in checks
    assert "database" in checks
    assert "redis" in checks
    assert "celery" in checks
    assert "websocket" in checks
    assert checks["backend_api"]["status"] == "ok"
    assert isinstance(checks["websocket"]["active_rooms"], int)
    assert isinstance(checks["websocket"]["active_connections"], int)

    raw = str(body).lower()
    for secret_term in ("password", "secret_key", "postgres://", "redis://", "authorization", "traceback"):
        assert secret_term not in raw


@pytest.mark.asyncio
async def test_video_room_hub_stats_tracks_live_connections() -> None:
    hub = VideoRoomHub()
    assert hub.stats() == {"active_rooms": 0, "active_connections": 0}

    iv_id = uuid.uuid4()
    cand_sock = _FakeSocket()
    int_sock = _FakeSocket()

    await hub.join(iv_id, "candidate", cand_sock)
    assert hub.stats() == {"active_rooms": 1, "active_connections": 1}

    await hub.join(iv_id, "interviewer", int_sock)
    assert hub.stats() == {"active_rooms": 1, "active_connections": 2}

    await hub.drop(iv_id, "candidate", cand_sock)
    assert hub.stats() == {"active_rooms": 1, "active_connections": 1}

    await hub.leave(iv_id, "interviewer")
    assert hub.stats() == {"active_rooms": 0, "active_connections": 0}


def test_get_client_ip_only_trusts_forwarded_for_from_loopback() -> None:
    from starlette.requests import Request
    from app.core.middleware import get_client_ip

    def _req(peer: str, xff: str | None = None) -> Request:
        headers = [(b"x-forwarded-for", xff.encode())] if xff else []
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/health",
            "headers": headers,
            "client": (peer, 12345),
        }
        return Request(scope)

    assert get_client_ip(_req("127.0.0.1", "192.168.31.44")) == "192.168.31.44"
    assert get_client_ip(_req("::1", "192.168.31.55, 127.0.0.1")) == "192.168.31.55"
    assert get_client_ip(_req("192.168.31.99", "10.0.0.1")) == "192.168.31.99"
    assert get_client_ip(_req("127.0.0.1")) == "127.0.0.1"


@pytest.mark.asyncio
async def test_cors_allows_configured_origin_and_blocks_unknown(client: AsyncClient) -> None:
    from app.core.config import get_settings

    allowed = get_settings().cors_origins_list[0]
    ok_resp = await client.options(
        "/api/v1/health/live",
        headers={
            "Origin": allowed,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert ok_resp.headers.get("access-control-allow-origin") == allowed

    blocked_resp = await client.options(
        "/api/v1/health/live",
        headers={
            "Origin": "https://untrusted.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked_resp.headers.get("access-control-allow-origin") is None
