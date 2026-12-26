# HireCraft AI — Multi-Device LAN Setup Guide

Presentation-ready guide for running **one central HireCraft AI server** on the main laptop and letting multiple laptops (Admin, HR, Recruiter, Candidate) connect over the same Wi-Fi/LAN network.

---

## 1. Architecture Overview

```text
[Client Laptop A (Candidate)] ──┐
[Client Laptop B (Recruiter)] ──┼──► http://192.168.31.35:5173 (Main Laptop: Vite Proxy)
[Client Laptop C (HR/Admin)]  ──┘          │
                                           ├─► /api/*     ──► FastAPI Backend (localhost:8000)
                                           ├─► /api/v1/interview/*/video (WebSocket upgrade, ws: true)
                                           └─► /uploads/* ──► FastAPI Uploads
                                                                  │
                                                                  ▼
                                                 Central Database (hire.db SQLite or PostgreSQL)
                                                 Optional Redis + Celery Worker (same host only)
```

- **Only the main laptop** runs the backend, frontend, database, Redis, and Celery.
- Client laptops **never** run their own database or backend.
- **PostgreSQL (`5432`) and Redis (`6379`) must NEVER be allowed through Windows Firewall.** *(Live check showed PostgreSQL listening on `0.0.0.0:5432` / `::5432` — keep it blocked by the firewall for external devices.)*
- **Per-device IP & rate limiting:** Vite proxies `/api` with `xfwd: true`, and FastAPI's `get_client_ip()` trusts `X-Forwarded-For` **only** when the immediate peer is loopback (`127.0.0.1` / `::1`). Every LAN laptop gets its own rate-limit bucket and audit-log IP while preventing spoofing from direct remote clients. `/api/v1/health/live` is exempt from rate limits so `<ConnectionStatus />` probes never consume API quota.
- **Concurrent SQLite safety:** `backend/app/db/session.py` enables SQLite `PRAGMA journal_mode=WAL`, `PRAGMA busy_timeout=30000`, `PRAGMA synchronous=NORMAL`, and `timeout=30` so concurrent writes from multiple laptops do not fail with `database is locked`.

---

## 2. Find the Main Laptop's IP Address (Windows)

Run in PowerShell:

```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notmatch "Loopback|vEthernet" -and $_.IPAddress -notmatch "^169\.254\." } | Select-Object InterfaceAlias, IPAddress
```

Current detected Wi-Fi IPv4 on this machine: **`192.168.31.35`**

*(If you switch Wi-Fi/hotspot at the presentation venue, re-run this command and update `CORS_ORIGINS` in `backend/.env`.)*

---

## 3. Environment Variables

### Backend (`backend/.env`)

- `CORS_ORIGINS` — **Explicit** allowlist of allowed frontend origins (no `*` wildcard):
  ```env
  CORS_ORIGINS=["http://localhost:5173","http://127.0.0.1:5173","http://192.168.31.35:5173"]
  ```
- `DATABASE_URL` — Currently `sqlite+aiosqlite:///./hire.db` (single central file accessed only by the backend). For heavy concurrent demos, switch to PostgreSQL (`postgresql+asyncpg://...`).
- `REDIS_URL` — `redis://localhost:6379/0` (optional; health check cleanly reports fallback if offline).
- `FRONTEND_BASE_URL` — `http://localhost:5173` (or `http://192.168.31.35:5173` if generating invitation links for LAN laptops).

### Frontend (Optional `frontend/.env.local`)

By default **no `.env` file is required** because `vite.config.ts` already proxies `/api` (HTTP + WebSocket) and `/uploads` to `http://localhost:8000`.

Optional overrides (see `frontend/.env.example`):

```env
# Only needed if bypassing the Vite proxy:
#VITE_API_BASE_URL=http://192.168.31.35:8000
#VITE_WS_BASE_URL=ws://192.168.31.35:8000

# Only needed if the backend runs on a non-default host/port:
#VITE_BACKEND_PROXY_TARGET=http://localhost:8000

# Optional STUN/TURN configuration for WebRTC video interviews:
#VITE_ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"}]
```

---

## 4. Exact Startup Commands (Main Laptop)

Project root:
`C:\Users\Tejas P\OneDrive\Desktop\Major_Project\pro29-9\sudeep\27-9proj\hackyyyy\hackyyy\Hackyton\Hack\hire (2)\hire`

### Terminal 1 — FastAPI Backend

Recommended (keeps port `8000` internal behind the Vite proxy so only `5173` needs a firewall rule):

```powershell
cd "C:\Users\Tejas P\OneDrive\Desktop\Major_Project\pro29-9\sudeep\27-9proj\hackyyyy\hackyyy\Hackyton\Hack\hire (2)\hire\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

If you explicitly want client laptops to call `http://192.168.31.35:8000` directly (bypassing the Vite proxy):

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

*(Note: after changing `backend/.env` or Python files, restart uvicorn if running without `--reload`.)*

### Terminal 2 — Vite Frontend (LAN-enabled via `host: true`)

```powershell
cd "C:\Users\Tejas P\OneDrive\Desktop\Major_Project\pro29-9\sudeep\27-9proj\hackyyyy\hackyyy\Hackyton\Hack\hire (2)\hire\frontend"
npm run dev
```

Vite will print:
- Local:   `http://localhost:5173/`
- Network: `http://192.168.31.35:5173/`

### Optional Terminal 3 — Celery Worker (only if Redis is running)

```powershell
cd "C:\Users\Tejas P\OneDrive\Desktop\Major_Project\pro29-9\sudeep\27-9proj\hackyyyy\hackyyy\Hackyton\Hack\hire (2)\hire\backend"
.\.venv\Scripts\celery.exe -A app.workers.celery_app worker --loglevel=info --pool=solo
```

---

## 5. Windows Firewall Rule (One-Time Setup)

**Current machine finding:** Wi-Fi **`Spoorthi 2`** is currently set to **`Public`**, and **no `HireCraft` inbound firewall rule exists yet**.

1. First switch your trusted Wi-Fi/hotspot to **Private** (Windows Settings → Network & Internet → Wi-Fi → `Spoorthi 2` → Network profile type → **Private**), or run in **Administrator PowerShell**:
   ```powershell
   Set-NetConnectionProfile -InterfaceAlias "Wi-Fi" -NetworkCategory Private
   ```
2. Then run in **Administrator PowerShell** to allow **only** the frontend proxy port (`5173`):
   ```powershell
   New-NetFirewallRule -DisplayName "HireCraft AI Frontend (5173)" -Direction Inbound -LocalPort 5173 -Protocol TCP -Action Allow -Profile Private
   ```
3. Verify the rule exists:
   ```powershell
   Get-NetFirewallRule -DisplayName "*HireCraft*" | Format-Table DisplayName, Enabled, Direction, Action, Profile
   ```

*(Do **NOT** open TCP `5432` (PostgreSQL) or `6379` (Redis). Only open TCP `8000` if you bypass the Vite proxy via `VITE_API_BASE_URL`.)*

---

## 6. How Other Laptops Access HireCraft AI

1. Connect every laptop to the **same Wi-Fi / hotspot** as the main laptop.
2. Open Chrome/Edge and visit:
   ```text
   http://192.168.31.35:5173
   ```
3. Check the top header bar — the badge should show **Connected** (green).
4. Sign in with each role's account (Admin, HR, Recruiter, Candidate) in separate laptops or browsers.

---

## 7. Verify Shared Database & Real-Time Sync

1. On **Laptop A** (Recruiter): create/publish a job or schedule an interview.
2. On **Laptop B** (Candidate): refresh the Job Portal / Applications page (or wait up to 25 seconds for the unread notification badge poll) — the exact same record and notification appear.
3. On **Laptop C** (Admin): open **Admin Dashboard → Platform Health** — confirm **Backend API: Online**, **Database: Online**, real **Redis / Celery / WebSocket Hub** statuses, and live WebSocket connection count.

---

## 8. WebRTC Video Interviews & HTTPS Requirement

- **Signaling** already works across LAN laptops via `ws://<host>/api/v1/interview/<id>/video?token=<jwt>` (forwarded by Vite's `ws: true` proxy).
- **Important security note**: Plain `http://192.168.31.35:5173` is **not encrypted** and is only acceptable for isolated classroom/demo Wi-Fi.
- **Camera & Microphone**: Chrome/Edge allow `getUserMedia()` on `http://localhost`, but **block camera/mic on plain `http://<LAN-IP>`** unless either:
  1. You serve HTTPS using a local certificate (e.g. `mkcert` + reverse proxy such as Caddy/Nginx), **or**
  2. During a demo on a client laptop only, temporarily allow the origin in Chrome at `chrome://flags/#unsafely-treat-insecure-origin-as-secure` → add `http://192.168.31.35:5173` → relaunch browser.
- **TURN server**: Public STUN (`stun:stun.l.google.com:19302`) usually works on home/hotspot Wi-Fi. On strict college/corporate Wi-Fi with AP isolation or symmetric NAT, configure a TURN entry in `VITE_ICE_SERVERS`.

---

## 9. Common Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Other laptop times out loading `http://192.168.31.35:5173` | Firewall / wrong Wi-Fi / AP isolation | Allow TCP 5173 (Private profile) or use a mobile hotspot |
| Login shows **Network error** or **CORS error** | Stale IP in `CORS_ORIGINS` | Update `backend/.env` `CORS_ORIGINS` with current IP and restart uvicorn |
| Header shows **Server unavailable** | Backend stopped | Start uvicorn on port `8000` and click **Server unavailable** to retry |
| Admin Health shows **Redis: Offline** / **Celery: Unknown** | Redis/Celery not running | Expected on SQLite-only demo; app still works via in-memory fallback |
| Camera blocked on client laptop | Plain HTTP LAN origin | Enable HTTPS or Chrome insecure-origin flag (see Section 8) |

---

## 10. Returning to Localhost Development

1. Open `http://localhost:5173` on the main laptop (no code edits required).
2. Remove any temporary `frontend/.env.local` overrides if created.
3. Optionally remove the firewall rule when done:
   ```powershell
   Remove-NetFirewallRule -DisplayName "HireCraft AI Frontend (5173)"
   ```
