# HireCraft AI — Technical & Academic Evaluation Guide

> VTU 7th-Semester Major Project Documentation  
> **Title:** HireCraft AI – AI-Powered Hiring and Career Intelligence Platform  
> **Stack:** FastAPI · SQLAlchemy (Async) · Alembic · SQLite/PostgreSQL · React 18 · TypeScript · Vite · Tailwind CSS · WebRTC · Optional Redis/Celery

---

## 1. System Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Devices (Same LAN or Localhost)"]
        C1["Candidate Browser"]
        C2["Recruiter Browser"]
        C3["HR Manager / Org Admin"]
        C4["Super Admin"]
    end

    subgraph Host["Central Application Host"]
        VITE["Vite Dev / Reverse Proxy (:5173)"]
        API["FastAPI Backend (:8000)"]
        WS["WebRTC Signaling Hub (WS)"]
        DB[("Central DB: SQLite hire.db / PostgreSQL")]
        REDIS[("Redis (Optional)")]
        CELERY["Celery Worker (Optional)"]
    end

    subgraph AI["AI & Analytics Layer"]
        PARSER["Resume Parser & Normalizer"]
        MATCH["Semantic Matching Engine"]
        XAI["Explainable AI (XAI) Engine"]
        FAIR["Fairness Audit & Governance"]
        S2J["Skill2Job & Time-to-Ready"]
        SIM["Non-Mutating Simulations"]
    end

    Clients -->|"HTTP / WS"| VITE
    VITE -->|"/api/* & /uploads/*"| API
    VITE -->|"WS /api/v1/interview/:id/video"| WS
    API --> DB
    API --> REDIS
    REDIS --> CELERY
    CELERY --> DB
    API --> AI
```

---

## 2. Database Design (Core Entities)

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : has
    USER ||--o{ ORGANIZATION_MEMBERSHIP : belongs_to
    ORGANIZATION ||--o{ JOB : owns
    USER ||--o{ RESUME : uploads
    RESUME ||--o| PARSED_RESUME_DATA : produces
    JOB ||--o{ JOB_APPLICATION : receives
    USER ||--o{ JOB_APPLICATION : submits
    JOB_APPLICATION ||--o| SCREENING_RESULT : evaluated_by
    JOB_APPLICATION ||--o{ INTERVIEW : schedules
    JOB_APPLICATION ||--o{ CANDIDATE_ASSESSMENT : assigned
    JOB_APPLICATION ||--o| JOB_OFFER : receives
    JOB_APPLICATION ||--o{ CANDIDATE_DOCUMENT : submits
    EMPLOYEE ||--o{ ONBOARDING_TASK : tracks
    USER ||--o{ NOTIFICATION : receives
```

Key integrity & deadline fields (Alembic migrations `0001`–`0036`):
- `jobs.application_deadline` (`Date`, inclusive end-of-day IST `23:59:59`)
- `interviews.scheduled_at` vs. separate `interviews.completion_deadline`
- `candidate_assessments.expires_at` (attempt timer) vs. separate `candidate_assessments.submission_deadline`
- `job_offers.offer_expiry_date` (validated against issue time & past dates)
- `candidate_documents.submission_deadline` & `extension_granted_until`
- `employees.onboarding_deadline` & `onboarding_tasks.deadline`
- `notifications.dedupe_key` (`UNIQUE`, prevents duplicate deadline & workflow notifications)

---

## 3. Role-Based Access Control (5 Roles)

| Role | Primary Capabilities | Scope |
|---|---|---|
| **Super Admin** (`super_admin` / `admin`) | Platform governance, system health, access request approvals, cross-org oversight | Platform-wide |
| **Organization Admin** (`organization_admin`) | Org settings, team invitations, member management, org audit logs | Organization-scoped |
| **HR Manager** (`hr_manager` / `hr`) | Oversight pipeline, HR interviews, offers, document verification, onboarding | Organization-scoped |
| **Recruiter** (`recruiter`) | Job posting, screening, explainability, comparison, simulations, interviews, assessments | Organization / Job-scoped |
| **Candidate** (`candidate`) | Profile, resume upload, job portal, tracking, assessments, video interviews, offers, Skill2Job | Self-owned records only |

---

## 4. AI & Intelligence Workflow

1. **Resume Parsing**: Extracts structured skills, education, experience, projects, and certifications with normalization and error handling; stores structured results in `ParsedResumeData` linked to the uploaded `Resume`.
2. **Semantic Matching Engine**: Computes factor-wise scores using configurable job weights (`required_skills`, `preferred_skills`, `experience`, `education`, `projects`, `certifications`, `semantic` similarity).
3. **Explainable AI (`XAIEngine`)**: Produces transparent feature breakdowns, matched/missing skills, resume evidence claims, and actionable candidate improvement suggestions without inventing scores.
4. **Fairness Auditing & Governance**: Tracks fairness audit records, bias indicators, adverse-impact ratios, and human-review flags without inferring unprovided protected attributes.
5. **Skill2Job Intelligence**: Analyzes skill gaps against target roles, computes job readiness, surfaces learning resources, and estimates time-to-ready (`TimeToReadyEngine`) based on declared `hours_per_week` and curated skill prerequisites.
6. **Non-Mutating Simulations**: Evaluates weight/requirement/threshold what-if scenarios against snapshots without mutating live `JobApplication` or `ScreeningResult` records.
7. **Honest Analytics**: `recruiter_analytics.py`, `hr_analytics.py`, `executive_kpis.py`, `ai_insights.py`, and `predictive_analytics.py` derive metrics from live database records. Financial/productivity fields not tracked in the DB (`cost_per_hire`, `revenue_per_hire`, `time_to_productivity`, budgets) honestly return `0.0` / empty datasets instead of fabricated values.

---

## 5. Key API Domains (`/api/v1`)

- **Auth & Org**: `/auth/*`, `/organizations/*`, `/invitations/*`, `/access-requests/*`
- **Candidate & Resume**: `/candidates/*`, `/resumes/*`, `/candidate/jobs/*` (including `/eligibility`)
- **Recruiter & Screening**: `/recruiter/jobs/*`, `/screening/*`, `/matching/*`, `/xai/*`
- **Fairness & Simulations**: `/fairness/*`, `/simulations/*`, `/simulation-experiments/*`, `/simulation-reports/*`
- **Interviews & Assessments**: `/interview/*` (REST + `WS /interview/{id}/video`), `/assessments/*`
- **Post-Hiring & Deadlines**: `/post-hiring/*` (offers, documents + `/deadline`, employees, onboarding tasks), `/notifications/*` (including `POST /notifications/check-deadlines`)
- **Analytics & Health**: `/analytics/*`, `/hr/*`, `/health`, `/health/live`, `/health/ready`
- **Skill2Job**: `/skill2job/*`

---

## 6. Security Design

- **Authentication**: JWT access tokens (30 min default) + rotating DB-backed refresh tokens (7 days default, 30 days with remember-me) with revocation.
- **Authorization**: Route-level `require_role(...)` + service-layer ownership and organization-membership checks.
- **CORS**: Explicit origin allowlist in `backend/.env` (`CORS_ORIGINS`), never wildcard `*`.
- **WebSocket Security**: Token authenticated at handshake via `resolve_video_access`; tenant scoping, role slot assignment, join-window rules, and message direction checks enforced server-side.
- **Secrets & Health Safety**: `/api/v1/health` exposes only service status words and non-sensitive counts (no credentials, URLs, or stack traces).
- **Timezone Standardization**: Centralized `Asia/Kolkata` (IST) validation/display with UTC-aware storage (`app/core/datetime_utils.py`).

---

## 7. Installation, Running & Multi-Device LAN Demo

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe -m alembic.exe upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Frontend (separate terminal)
cd frontend
npm run dev
```

For full multi-laptop Wi-Fi demo instructions (Firewall rule, `CORS_ORIGINS`, WebRTC HTTPS requirement, troubleshooting), see **[MULTI_DEVICE_SETUP.md](MULTI_DEVICE_SETUP.md)**.

---

## 8. Running Tests

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend type-check, build, and tests
cd frontend
npx tsc --noEmit
npm run build
npx vitest run
```

---

## 9. Honest Known Limitations

1. **Plain HTTP on LAN**: Browser camera/microphone APIs (`getUserMedia`) require HTTPS or `localhost`. Use a local TLS proxy (`mkcert` + Caddy/Nginx) or the Chrome demo flag on client laptops during LAN video demonstrations.
2. **Optional Redis/Celery**: In SQLite-only local demos without Redis running, Celery workers show `Unknown`/`Offline` in Admin Platform Health and background features fall back cleanly in-process.
3. **Financial Analytics**: Cost-per-hire, revenue-per-hire, time-to-productivity, and recruiting budgets are not tracked in the current schema and therefore report `0.0` / empty datasets.
4. **In-Memory WebSocket Hub**: `VideoRoomHub` stores active room socket slots in process memory (single-worker deployment). Horizontal scaling across multiple backend workers requires a Redis pub/sub backplane.
5. **Pre-Existing Legacy Test Fixtures**: Certain older tests (`test_post_hiring.py`, `test_access_requests.py::test_approve_not_pending`, `test_interview_stage_hr.py::test_room_state_expired_does_not_complete_or_advance`, `test_application_interview_integration.py::test_candidate_view_never_exposes_intelligence`, `HROversight.test.tsx`) contain outdated fixtures or copy assertions predating stricter rules (mandatory document verification, no past interview scheduling, updated UI copy).
6. **Production Readiness Caveat**: This project is well-suited for academic evaluation and controlled LAN demos. Before public internet production use, configure PostgreSQL, HTTPS termination, Redis + Celery, TURN servers for symmetric NATs, structured log retention, and resolve the legacy test suite assertions above.
