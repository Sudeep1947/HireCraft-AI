# HireCraft AI — Backup and Recovery Guide

Operational runbook for backing up, verifying, and restoring HireCraft AI's database and uploaded files (resumes, candidate documents, organization logos).

---

## 1. What Must Be Backed Up

| Asset | Current Path / Source | Notes |
|---|---|---|
| SQLite database (dev / LAN demo) | `backend/hire.db` (+ `hire.db-wal`, `hire.db-shm` if WAL active) | Accessed only by the central FastAPI backend. |
| PostgreSQL database (production) | `DATABASE_URL` (`postgresql+asyncpg://...`) | Use `pg_dump` / `pg_restore`. |
| Uploaded files | `backend/uploads/` (resumes, documents, avatars, org logos) | Keep matched in time with the DB snapshot. |
| Configuration | `backend/.env` | Store securely **outside** public Git repositories; contains secrets and API keys. |

---

## 2. Backing Up SQLite Safely (Zero Corruption Under WAL Mode)

Because SQLite runs with `PRAGMA journal_mode=WAL` (`backend/app/db/session.py`), use Python's online backup API instead of copying only `hire.db` while the backend is running:

```powershell
cd "C:\Users\Tejas P\OneDrive\Desktop\Major_Project\pro29-9\sudeep\27-9proj\hackyyyy\hackyyy\Hackyton\Hack\hire (2)\hire\backend"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
New-Item -ItemType Directory -Force -Path "backups" | Out-Null
.\.venv\Scripts\python.exe -c "
import sqlite3, sys
src = sqlite3.connect('hire.db')
dst = sqlite3.connect(r'backups/hire_$stamp.db')
src.backup(dst)
check = dst.execute('PRAGMA integrity_check;').fetchone()[0]
print('integrity_check:', check)
src.close(); dst.close()
sys.exit(0 if check == 'ok' else 1)
"
```

Verify the backup has real tables and row counts:

```powershell
.\.venv\Scripts\python.exe -c "
import sqlite3
con = sqlite3.connect(r'backups/hire_$stamp.db')
for tbl in ('users','organizations','jobs','job_applications','interviews','audit_logs'):
    cnt = con.execute(f'SELECT COUNT(*) FROM {tbl}').fetchone()[0]
    print(f'{tbl}: {cnt}')
con.close()
"
```

---

## 3. Backing Up PostgreSQL (Production)

```powershell
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
pg_dump -Fc -h localhost -U postgres -d hire -f "backups/hire_$stamp.dump"
pg_restore --list "backups/hire_$stamp.dump" | Select-Object -First 20
```

*(Keep `DATABASE_URL` credentials in environment variables or `.pgpass`, never hardcoded in scripts.)*

---

## 4. Backing Up Uploaded Files

```powershell
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
Compress-Archive -Path "uploads\*" -DestinationPath "backups/uploads_$stamp.zip" -Force
```

Record the matching DB + uploads timestamp together so `resumes.storage_path` and `candidate_documents` file references stay consistent.

---

## 5. Restoring from Backup

### SQLite Restore
1. **Stop** the FastAPI backend (`uvicorn`) and any Celery workers.
2. Move the existing files aside (never delete before verifying the restore):
   ```powershell
   Move-Item hire.db "hire.db.pre_restore"
   Remove-Item hire.db-wal, hire.db-shm -ErrorAction SilentlyContinue
   ```
3. Copy the verified backup into place:
   ```powershell
   Copy-Item "backups/hire_<STAMP>.db" "hire.db"
   ```
4. Re-run `PRAGMA integrity_check;`:
   ```powershell
   .\.venv\Scripts\python.exe -c "import sqlite3; c=sqlite3.connect('hire.db'); print(c.execute('PRAGMA integrity_check;').fetchone()[0]); c.close()"
   ```
5. Restore matching uploads if needed:
   ```powershell
   Expand-Archive -Path "backups/uploads_<STAMP>.zip" -DestinationPath "uploads" -Force
   ```
6. Check Alembic migrations are current:
   ```powershell
   .\.venv\Scripts\python.exe -m alembic current
   ```
7. Start uvicorn and verify `GET http://127.0.0.1:8000/api/v1/health` returns `"status": "healthy"`.

### PostgreSQL Restore
```powershell
pg_restore --clean --if-exists -h localhost -U postgres -d hire "backups/hire_<STAMP>.dump"
```

---

## 6. Recovery Drill & Retention Recommendations
- Keep at least **7 daily** backups locally and **1 off-machine encrypted copy** before major demos or schema migrations.
- Run a monthly restore test into a **temporary** copy (`hire_restore_test.db`) and run `PRAGMA integrity_check;` plus a row-count check — never overwrite the live database during a drill.
- If a file in `uploads/` is missing after restore, `ResumeService.delete_resume` handles missing files safely, and the UI surfaces a clear download/parse error rather than crashing.
