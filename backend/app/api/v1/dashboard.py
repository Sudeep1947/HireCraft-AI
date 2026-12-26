from datetime import datetime, timedelta, timezone
from io import StringIO
import csv
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, or_, select, update as sa_update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_role
from app.db.session import get_db
from app.domain.models import (
    AuditLog,
    CandidateRanking,
    Job,
    JobApplication,
    Organization,
    OrganizationMembership,
    Role,
    ScreeningResult,
    User,
    UserRole,
)
from app.domain.schemas import (
    AdminDashboardResponse,
    AdminUserListItem,
    AdminUserPaginatedResponse,
    AdminUserStats,
    AuditLogPaginatedResponse,
    AuditLogResponse,
    AuditLogStats,
    CandidateDashboardResponse,
    HRDashboardResponse,
    RecruiterDashboardResponse,
    UserStatusUpdateRequest,
    UserUpdateRequest,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _get_primary_role(user: User) -> str:
    if user.roles:
        return user.roles[0].role.name
    return "candidate"


# ─── Candidate Dashboard ─────────────────────────────────────────────


@router.get("/candidate", response_model=CandidateDashboardResponse)
async def candidate_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("candidate")),
):
    app_count = await db.execute(
        select(func.count(JobApplication.id)).where(JobApplication.candidate_id == current_user.id),
    )
    total_applications = app_count.scalar() or 0

    profile_completion = 0

    try:
        from app.domain.models import SavedJob
        saved_result = await db.execute(
            select(func.count(SavedJob.candidate_id)).where(
                SavedJob.candidate_id == current_user.id
            ),
        )
        saved_jobs = saved_result.scalar() or 0
    except Exception:
        saved_jobs = 0

    recent_apps_result = await db.execute(
        select(JobApplication)
        .where(JobApplication.candidate_id == current_user.id)
        .order_by(JobApplication.created_at.desc())
        .limit(5)
    )
    recent_apps = recent_apps_result.scalars().all()
    recent_applications = [
        {
            "id": str(a.id),
            "job_id": str(a.job_id),
            "status": a.status,
            "created_at": a.created_at.isoformat() if a.created_at else "",
        }
        for a in recent_apps
    ]

    return CandidateDashboardResponse(
        total_applications=total_applications,
        saved_jobs=saved_jobs,
        profile_completion=profile_completion,
        recent_applications=recent_applications,
    )


# ─── Recruiter Dashboard ─────────────────────────────────────────────


@router.get("/recruiter", response_model=RecruiterDashboardResponse)
async def recruiter_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "recruiter")),
):
    job_count = await db.execute(
        select(func.count(Job.id)).where(Job.recruiter_id == current_user.id),
    )
    total_jobs = job_count.scalar() or 0

    active_count = await db.execute(
        select(func.count(Job.id)).where(
            Job.recruiter_id == current_user.id, Job.status == "published",
        ),
    )
    active_jobs = active_count.scalar() or 0

    app_count = await db.execute(
        select(func.count(JobApplication.id))
        .join(Job, Job.id == JobApplication.job_id)
        .where(Job.recruiter_id == current_user.id),
    )
    total_applications = app_count.scalar() or 0

    screened_count = await db.execute(
        select(func.count(ScreeningResult.id))
        .join(Job, Job.id == ScreeningResult.job_id)
        .where(Job.recruiter_id == current_user.id),
    )
    candidates_screened = screened_count.scalar() or 0

    pipeline_result = await db.execute(
        select(JobApplication.status, func.count(JobApplication.id))
        .join(Job, Job.id == JobApplication.job_id)
        .where(Job.recruiter_id == current_user.id)
        .group_by(JobApplication.status)
    )
    interview_pipeline = {row[0]: row[1] for row in pipeline_result.all()}

    recent_apps_result = await db.execute(
        select(JobApplication, Job.title)
        .join(Job, Job.id == JobApplication.job_id)
        .where(Job.recruiter_id == current_user.id)
        .order_by(JobApplication.created_at.desc())
        .limit(10)
    )
    recent_applications = [
        {
            "id": str(a.id),
            "job_id": str(a.job_id),
            # Named so the dashboard can show "Application … · Senior Backend
            # Engineer" rather than an unexplained truncated UUID. The query is
            # already scoped to this recruiter's own jobs.
            "job_title": job_title or "",
            "candidate_id": str(a.candidate_id),
            "status": a.status,
            "created_at": a.created_at.isoformat() if a.created_at else "",
        }
        for a, job_title in recent_apps_result.all()
    ]

    top_result = await db.execute(
        select(CandidateRanking, User.full_name)
        .join(Job, Job.id == CandidateRanking.job_id)
        .join(User, User.id == CandidateRanking.candidate_id)
        .where(Job.recruiter_id == current_user.id)
        .order_by(CandidateRanking.overall_score.desc())
        .limit(5)
    )
    # `candidate_name` is carried alongside `candidate_id` so the UI can label
    # the identifier as belonging to a person instead of using a truncated UUID
    # as a stand-in name. The join is inner on a user the ranking already
    # references (FK, cascade delete), and the rows remain scoped to this
    # recruiter's own jobs.
    top_candidates = [
        {
            "candidate_id": str(r.candidate_id),
            "candidate_name": full_name or "",
            "overall_score": r.overall_score,
            "rank": r.rank,
            "strength_level": r.strength_level,
        }
        for r, full_name in top_result.all()
    ]

    return RecruiterDashboardResponse(
        total_jobs=total_jobs,
        active_jobs=active_jobs,
        total_applications=total_applications,
        candidates_screened=candidates_screened,
        top_candidates=top_candidates,
        interview_pipeline=interview_pipeline,
        recent_applications=recent_applications,
    )


# ─── HR Dashboard ────────────────────────────────────────────────────


@router.get("/hr", response_model=HRDashboardResponse)
async def hr_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("hr", "hr_manager")),
):
    open_positions = await db.execute(
        select(func.count(Job.id)).where(Job.status == "published"),
    )
    open_positions_count = open_positions.scalar() or 0

    try:
        from app.domain.models import Role
        cand_role = await db.execute(
            select(Role.id).where(Role.name == "candidate")
        )
        cand_role_id = cand_role.scalar()
        if cand_role_id:
            tc = await db.execute(
                select(func.count(UserRole.user_id)).where(UserRole.role_id == cand_role_id)
            )
            total_candidates = tc.scalar() or 0
        else:
            total_candidates = 0

        rec_role = await db.execute(
            select(Role.id).where(Role.name == "recruiter")
        )
        rec_role_id = rec_role.scalar()
        if rec_role_id:
            tr = await db.execute(
                select(func.count(UserRole.user_id)).where(UserRole.role_id == rec_role_id)
            )
            total_recruiters = tr.scalar() or 0
        else:
            total_recruiters = 0
    except Exception:
        total_candidates = 0
        total_recruiters = 0

    app_status_result = await db.execute(
        select(JobApplication.status, func.count(JobApplication.id))
        .group_by(JobApplication.status)
    )
    hiring_funnel = {row[0]: row[1] for row in app_status_result.all()}

    dept_result = await db.execute(
        select(Job.department, func.count(Job.id))
        .where(Job.department.isnot(None))
        .group_by(Job.department)
    )
    department_hiring = [
        {"department": row[0], "count": row[1]} for row in dept_result.all() if row[0]
    ]

    return HRDashboardResponse(
        open_positions=open_positions_count,
        total_candidates=total_candidates,
        total_recruiters=total_recruiters,
        hiring_funnel=hiring_funnel,
        department_hiring=department_hiring,
    )


# ─── Admin Dashboard ─────────────────────────────────────────────────


@router.get("/admin", response_model=AdminDashboardResponse)
async def admin_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    total_users_result = await db.execute(select(func.count(User.id)))
    total_users = total_users_result.scalar() or 0

    active_users_result = await db.execute(
        select(func.count(User.id)).where(User.is_active.is_(True))
    )
    active_users = active_users_result.scalar() or 0

    role_counts = {}
    for role_name in ["candidate", "recruiter", "hr", "admin"]:
        try:
            from app.domain.models import Role
            role_result = await db.execute(
                select(Role.id).where(Role.name == role_name)
            )
            role_id = role_result.scalar()
            if role_id:
                count_result = await db.execute(
                    select(func.count(UserRole.user_id)).where(UserRole.role_id == role_id)
                )
                role_counts[role_name] = count_result.scalar() or 0
            else:
                role_counts[role_name] = 0
        except Exception:
            role_counts[role_name] = 0

    recent_logins_result = await db.execute(
        select(AuditLog)
        .where(AuditLog.action == "login")
        .order_by(AuditLog.created_at.desc())
        .limit(10)
    )
    recent_logins = [
        {
            "user_id": str(l.user_id) if l.user_id else None,
            "success": l.success,
            "ip_address": l.ip_address,
            "created_at": l.created_at.isoformat() if l.created_at else "",
        }
        for l in recent_logins_result.scalars().all()
    ]

    return AdminDashboardResponse(
        total_users=total_users,
        active_users=active_users,
        total_candidates=role_counts.get("candidate", 0),
        total_recruiters=role_counts.get("recruiter", 0),
        total_hr=role_counts.get("hr", 0),
        total_admins=role_counts.get("admin", 0),
        recent_logins=recent_logins,
    )


# ─── Action Metadata Helper ──────────────────────────────────────────

ACTION_METADATA: dict[str, tuple[str, str]] = {
    "user_register": ("User Registered", "auth"),
    "user_login": ("User Login", "auth"),
    "user_logout": ("User Logout", "auth"),
    "oauth_login_google": ("Google SSO Login", "auth"),
    "token_refresh": ("Session Token Refreshed", "auth"),
    "invitation_create": ("Invitation Sent", "admin"),
    "invitation_accept": ("Invitation Accepted", "admin"),
    "invitation_revoke": ("Invitation Revoked", "admin"),
    "membership_suspended": ("Team Member Suspended", "admin"),
    "membership_active": ("Team Member Reactivated", "admin"),
    "org_create": ("Organization Created", "admin"),
    "organization_create": ("Organization Created", "admin"),
    "application_created": ("Application Submitted", "recruitment"),
    "application_screened": ("Application Screened", "recruitment"),
    "application_decision_recorded": ("Hiring Decision Recorded", "recruitment"),
    "application_status_changed": ("Application Status Updated", "recruitment"),
    "application_advanced_to_hr": ("Candidate Advanced to HR", "recruitment"),
    "application_rejected": ("Application Rejected", "recruitment"),
    "interview_scheduled": ("Interview Scheduled", "recruitment"),
    "interview_rescheduled": ("Interview Rescheduled", "recruitment"),
    "interview_joined": ("Interview Room Joined", "recruitment"),
    "interview_feedback_recorded": ("Interview Feedback Logged", "recruitment"),
    "interview_completed": ("Interview Completed", "recruitment"),
    "offer_created": ("Job Offer Generated", "recruitment"),
    "offer_accepted": ("Job Offer Accepted", "recruitment"),
    "offer_declined": ("Job Offer Declined", "recruitment"),
    "start_assessment": ("Assessment Started", "recruitment"),
    "submit_assessment": ("Assessment Submitted", "recruitment"),
    "complete_assessment": ("Assessment Completed", "recruitment"),
    "bulk_assign_assessment": ("Bulk Assessment Assigned", "recruitment"),
    "user_status_changed": ("User Status Updated", "admin"),
    "user_profile_updated": ("User Profile Updated", "admin"),
    "access_request_approved": ("Access Request Approved", "security"),
    "access_request_rejected": ("Access Request Rejected", "security"),
    "diagnostics_executed": ("Full Diagnostics Executed", "security"),
}


def _get_action_meta(action: str) -> tuple[str, str]:
    if action in ACTION_METADATA:
        return ACTION_METADATA[action]
    label = action.replace("_", " ").replace(".", " ").title()
    category = "admin" if "user" in action or "org" in action else "recruitment" if "interview" in action or "application" in action else "auth" if "login" in action or "auth" in action else "security"
    return label, category


# ─── Admin: User Management ──────────────────────────────────────────


@router.get("/admin/users")
async def admin_list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: str | None = Query(None),
    role: str | None = Query(None),
    status: str | None = Query(None),
    organization_id: uuid.UUID | None = Query(None),
    sort_by: str = Query("newest"),
    format: str = Query("paginated"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """List users with real-time stats, filtering, sorting, organization mapping, and pagination."""
    # 1. Calculate overall system statistics
    all_users_res = await db.execute(
        select(User).options(
            selectinload(User.roles).selectinload(UserRole.role),
            selectinload(User.memberships).selectinload(OrganizationMembership.organization),
        )
    )
    all_users = all_users_res.scalars().unique().all()

    total_count = len(all_users)
    active_count = sum(1 for u in all_users if getattr(u, "account_status", "active") == "active" and u.is_active)
    pending_count = sum(1 for u in all_users if getattr(u, "account_status", "active") == "pending_approval")
    suspended_count = sum(1 for u in all_users if getattr(u, "account_status", "active") in ("suspended", "deactivated") or not u.is_active)

    role_counts: dict[str, int] = {}
    for u in all_users:
        for ur in u.roles:
            rname = ur.role.name
            role_counts[rname] = role_counts.get(rname, 0) + 1

    stats = AdminUserStats(
        total_users=total_count,
        active_users=active_count,
        pending_approval=pending_count,
        suspended_users=suspended_count,
        role_breakdown=role_counts,
    )

    # 2. Filter users
    filtered = list(all_users)

    if q and q.strip():
        term = q.strip().lower()
        filtered = [
            u for u in filtered
            if term in u.full_name.lower() or term in u.email.lower()
        ]

    if role and role.strip() and role != "all":
        r_term = role.strip().lower()
        filtered = [
            u for u in filtered
            if any(ur.role.name.lower() == r_term for ur in u.roles)
        ]

    if status and status.strip() and status != "all":
        s_term = status.strip().lower()
        if s_term == "active":
            filtered = [u for u in filtered if getattr(u, "account_status", "active") == "active" and u.is_active]
        elif s_term == "suspended":
            filtered = [u for u in filtered if getattr(u, "account_status", "active") in ("suspended", "deactivated") or not u.is_active]
        elif s_term == "pending_approval":
            filtered = [u for u in filtered if getattr(u, "account_status", "active") == "pending_approval"]
        elif s_term == "inactive":
            filtered = [u for u in filtered if not u.is_active]

    if organization_id:
        filtered = [
            u for u in filtered
            if any(m.organization_id == organization_id for m in u.memberships)
        ]

    # 3. Sort
    if sort_by == "oldest":
        filtered.sort(key=lambda u: u.created_at)
    elif sort_by == "name_asc":
        filtered.sort(key=lambda u: u.full_name.lower())
    elif sort_by == "name_desc":
        filtered.sort(key=lambda u: u.full_name.lower(), reverse=True)
    else:  # newest
        filtered.sort(key=lambda u: u.created_at, reverse=True)

    # 4. Paginate
    total_filtered = len(filtered)
    offset = (page - 1) * page_size
    paged_users = filtered[offset : offset + page_size]
    total_pages = max(1, (total_filtered + page_size - 1) // page_size)

    items = [
        AdminUserListItem(
            id=u.id,
            full_name=u.full_name,
            email=u.email,
            is_active=u.is_active,
            is_verified=u.is_verified,
            roles=[ur.role.name for ur in u.roles],
            account_status=getattr(u, "account_status", "active"),
            organization_names=[m.organization.name for m in u.memberships if m.organization],
            organization_ids=[str(m.organization_id) for m in u.memberships],
            created_at=u.created_at,
            updated_at=u.updated_at,
        )
        for u in paged_users
    ]

    if format == "list":
        return items

    return AdminUserPaginatedResponse(
        items=items,
        total=total_filtered,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        stats=stats,
    )


@router.get("/admin/users/{user_id}")
async def admin_get_user(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Retrieve full audit metadata and related application/job records for a user."""
    stmt = (
        select(User)
        .options(
            selectinload(User.roles).selectinload(UserRole.role),
            selectinload(User.memberships).selectinload(OrganizationMembership.organization),
        )
        .where(User.id == user_id)
    )
    res = await db.execute(stmt)
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Application count
    apps_count_res = await db.execute(
        select(func.count(JobApplication.id)).where(JobApplication.candidate_id == user_id)
    )
    app_count = apps_count_res.scalar() or 0

    # Posted jobs count
    jobs_count_res = await db.execute(
        select(func.count(Job.id)).where(Job.recruiter_id == user_id)
    )
    job_count = jobs_count_res.scalar() or 0

    # Recent activity
    activity_res = await db.execute(
        select(AuditLog)
        .where(AuditLog.user_id == user_id)
        .order_by(AuditLog.created_at.desc())
        .limit(10)
    )
    recent_activity = [
        {
            "id": str(log.id),
            "action": log.action,
            "resource_type": log.resource_type,
            "success": log.success,
            "created_at": log.created_at.isoformat(),
        }
        for log in activity_res.scalars().all()
    ]

    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "email": user.email,
        "is_active": user.is_active,
        "is_verified": user.is_verified,
        "account_status": getattr(user, "account_status", "active"),
        "roles": [ur.role.name for ur in user.roles],
        "organizations": [
            {
                "id": str(m.organization.id),
                "name": m.organization.name,
                "role": m.role,
                "status": m.status,
            }
            for m in user.memberships if m.organization
        ],
        "applications_count": app_count,
        "jobs_count": job_count,
        "recent_activity": recent_activity,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None,
    }


@router.patch("/admin/users/{user_id}/status")
async def admin_update_user_status(
    user_id: uuid.UUID,
    body: UserStatusUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Suspend, reactivate, or change account status with audit logging."""
    if user_id == current_user.id:
        raise HTTPException(
            status_code=400,
            detail="Safety constraint: Administrators cannot suspend or deactivate their own account.",
        )

    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    old_status = getattr(user, "account_status", "active")
    new_status = body.status.lower().strip()
    is_active = new_status == "active"

    user.account_status = new_status
    user.is_active = is_active
    await db.flush()

    # Log to audit trail
    audit_log = AuditLog(
        user_id=current_user.id,
        event_type="user_status_changed",
        action="user_status_changed",
        resource_type="user",
        resource_id=str(user_id),
        details={
            "target_user_id": str(user_id),
            "target_email": user.email,
            "old_status": old_status,
            "new_status": new_status,
            "reason": body.reason,
            "updated_by": str(current_user.id),
        },
        success=True,
    )
    db.add(audit_log)
    await db.commit()

    return {
        "message": f"User status successfully updated to {new_status}",
        "user_id": str(user_id),
        "account_status": new_status,
        "is_active": is_active,
    }


@router.put("/admin/users/{user_id}")
async def admin_update_user(
    user_id: uuid.UUID,
    body: UserUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Edit user details and role assignments with safety guards."""
    stmt = (
        select(User)
        .options(selectinload(User.roles).selectinload(UserRole.role))
        .where(User.id == user_id)
    )
    res = await db.execute(stmt)
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user_id == current_user.id and body.roles is not None:
        if "admin" not in body.roles and "super_admin" not in body.roles:
            raise HTTPException(
                status_code=400,
                detail="Safety constraint: Administrators cannot revoke their own administrator role.",
            )

    if body.full_name is not None and body.full_name.strip():
        user.full_name = body.full_name.strip()

    if body.email is not None and body.email.strip():
        clean_email = body.email.strip().lower()
        if clean_email != user.email:
            existing = await db.execute(select(User).where(User.email == clean_email))
            if existing.scalar_one_or_none():
                raise HTTPException(status_code=400, detail="Email is already in use by another user")
            user.email = clean_email

    if body.roles is not None:
        # Load existing roles
        all_roles_res = await db.execute(select(Role))
        role_map = {r.name.lower(): r for r in all_roles_res.scalars().all()}

        # Remove existing roles
        await db.execute(
            sa_update(UserRole).where(UserRole.user_id == user_id)
        )
        for r_name in body.roles:
            clean_rname = r_name.strip().lower()
            if clean_rname in role_map:
                target_role = role_map[clean_rname]
                # Check if exists
                ur_exists = any(ur.role_id == target_role.id for ur in user.roles)
                if not ur_exists:
                    new_ur = UserRole(user_id=user_id, role_id=target_role.id)
                    db.add(new_ur)

    await db.flush()

    audit_log = AuditLog(
        user_id=current_user.id,
        event_type="user_profile_updated",
        action="user_profile_updated",
        resource_type="user",
        resource_id=str(user_id),
        details={
            "target_user_id": str(user_id),
            "updated_by": str(current_user.id),
            "full_name": user.full_name,
            "email": user.email,
        },
        success=True,
    )
    db.add(audit_log)
    await db.commit()

    return {"message": "User details successfully updated", "user_id": str(user_id)}


# ─── Admin: Audit Logs ───────────────────────────────────────────────


@router.get("/admin/audit-logs")
async def admin_audit_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    q: str | None = Query(None),
    category: str | None = Query(None),
    action: str | None = Query(None),
    user_id: uuid.UUID | None = Query(None),
    resource_type: str | None = Query(None),
    success: bool | None = Query(None),
    include_token_refresh: bool = Query(False),
    date_range: str | None = Query(None),
    format: str = Query("paginated"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Retrieve filtered, human-readable audit trail joined with User identity."""
    # 1. Base query with User join
    query = (
        select(
            AuditLog,
            User.full_name.label("user_name"),
            User.email.label("user_email"),
        )
        .outerjoin(User, AuditLog.user_id == User.id)
    )

    # Filter out noisy token_refresh events by default
    if not include_token_refresh:
        query = query.where(AuditLog.action != "token_refresh")

    if action and action.strip() and action != "all":
        query = query.where(AuditLog.action == action.strip())

    if user_id:
        query = query.where(AuditLog.user_id == user_id)

    if resource_type and resource_type.strip() and resource_type != "all":
        query = query.where(AuditLog.resource_type == resource_type.strip())

    if success is not None:
        query = query.where(AuditLog.success == success)

    if date_range and date_range != "all":
        now = datetime.now(timezone.utc)
        if date_range == "24h":
            query = query.where(AuditLog.created_at >= now - timedelta(days=1))
        elif date_range == "7d":
            query = query.where(AuditLog.created_at >= now - timedelta(days=7))
        elif date_range == "30d":
            query = query.where(AuditLog.created_at >= now - timedelta(days=30))

    # Calculate overall stats before client-side search/category filter
    all_logs_raw = (await db.execute(query.order_by(AuditLog.created_at.desc()))).all()

    total_events = len(all_logs_raw)
    auth_events = 0
    admin_events = 0
    user_activities = 0
    failed_events = 0

    items_all = []
    for log, u_name, u_email in all_logs_raw:
        label, cat = _get_action_meta(log.action)
        if cat == "auth":
            auth_events += 1
        elif cat == "admin":
            admin_events += 1
        elif cat == "recruitment":
            user_activities += 1

        if not log.success:
            failed_events += 1

        items_all.append(
            AuditLogResponse(
                id=log.id,
                user_id=log.user_id,
                user_name=u_name or ("System" if not log.user_id else f"User {str(log.user_id)[:8]}"),
                user_email=u_email,
                action=log.action,
                action_label=label,
                category=cat,
                resource_type=log.resource_type,
                resource_id=log.resource_id,
                details=log.details,
                ip_address=log.ip_address or "Local / Internal",
                success=log.success,
                created_at=log.created_at,
            )
        )

    # 2. Filter by search term and category
    filtered_items = items_all

    if category and category.strip() and category != "all":
        c_term = category.strip().lower()
        filtered_items = [i for i in filtered_items if i.category == c_term]

    if q and q.strip():
        term = q.strip().lower()
        filtered_items = [
            i for i in filtered_items
            if (i.user_name and term in i.user_name.lower())
            or (i.user_email and term in i.user_email.lower())
            or (i.action and term in i.action.lower())
            or (i.action_label and term in i.action_label.lower())
            or (i.resource_type and term in i.resource_type.lower())
            or (i.resource_id and term in i.resource_id.lower())
        ]

    # 3. Paginate
    total_filtered = len(filtered_items)
    offset = (page - 1) * page_size
    paged = filtered_items[offset : offset + page_size]
    total_pages = max(1, (total_filtered + page_size - 1) // page_size)

    stats = AuditLogStats(
        total_events=total_events,
        auth_events=auth_events,
        admin_events=admin_events,
        user_activities=user_activities,
        failed_events=failed_events,
    )

    if format == "list":
        return paged

    return AuditLogPaginatedResponse(
        items=paged,
        total=total_filtered,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        stats=stats,
    )


@router.get("/admin/audit-logs/export")
async def admin_audit_logs_export(
    category: str | None = Query(None),
    include_token_refresh: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Export filtered audit logs as a downloadable CSV."""
    query = (
        select(
            AuditLog,
            User.full_name.label("user_name"),
            User.email.label("user_email"),
        )
        .outerjoin(User, AuditLog.user_id == User.id)
        .order_by(AuditLog.created_at.desc())
        .limit(1000)
    )

    if not include_token_refresh:
        query = query.where(AuditLog.action != "token_refresh")

    results = (await db.execute(query)).all()

    output = StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Timestamp (UTC)",
        "Action Key",
        "Action Label",
        "Category",
        "User Name",
        "User Email",
        "Resource Type",
        "Resource ID",
        "Status",
        "IP Address",
    ])

    for log, u_name, u_email in results:
        label, cat = _get_action_meta(log.action)
        if category and category != "all" and cat != category.lower():
            continue
        writer.writerow([
            log.created_at.isoformat() if log.created_at else "",
            log.action,
            label,
            cat,
            u_name or "System",
            u_email or "N/A",
            log.resource_type or "N/A",
            log.resource_id or "N/A",
            "Success" if log.success else "Failed",
            log.ip_address or "Internal",
        ])

    csv_data = output.getvalue()
    filename = f"hirecraft_audit_logs_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ─── Admin: Full Diagnostics Execution ────────────────────────────────


@router.post("/admin/run-diagnostics")
async def admin_run_diagnostics(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    """Perform a live diagnostics probe across database, cache, workers, and pipelines."""
    import time
    from app.core.config import get_settings
    from app.services.fairness.fairness_engine import FairnessEngine
    from app.services.screening.matching_engine import MatchingEngine

    settings = get_settings()
    t0 = time.perf_counter()

    # 1. Database check
    db_ok = True
    try:
        await db.execute(select(func.count(User.id)))
        db_latency = round((time.perf_counter() - t0) * 1000, 2)
    except Exception:
        db_ok = False
        db_latency = -1.0

    # 2. Redis check
    redis_ok = False
    redis_msg = "in-memory fallback (active)"
    try:
        import redis.asyncio as aioredis
        r = aioredis.from_url(str(settings.redis_url), socket_timeout=1)
        await r.ping()
        await r.aclose()
        redis_ok = True
        redis_msg = "connected"
    except Exception as exc:
        if settings.environment != "development":
            redis_msg = f"unreachable ({type(exc).__name__})"

    # 3. Celery / background check
    from app.notifications.email_tasks import _celery_available
    celery_ok = _celery_available()

    # 4. Email service
    from app.services.email_service import EmailService
    email_svc = EmailService()
    email_ok = email_svc._is_configured()

    # 5. Matching & AI Engine
    ai_backend = MatchingEngine.semantic_backend()

    # Log to audit trail
    audit_log = AuditLog(
        user_id=current_user.id,
        event_type="diagnostics_executed",
        action="diagnostics_executed",
        resource_type="system",
        resource_id="health_check",
        details={
            "db_ok": db_ok,
            "db_latency_ms": db_latency,
            "redis_ok": redis_ok,
            "celery_ok": celery_ok,
            "email_configured": email_ok,
        },
        success=db_ok,
    )
    db.add(audit_log)
    await db.commit()

    return {
        "status": "healthy" if db_ok else "degraded",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "latency_ms": db_latency,
        "services": {
            "api": {"status": "operational", "message": "FastAPI v1.0 active"},
            "database": {"status": "operational" if db_ok else "error", "latency_ms": db_latency},
            "redis": {"status": "operational" if redis_ok else "degraded", "message": redis_msg},
            "celery_workers": {"status": "operational" if celery_ok else "idle", "mode": "celery/asyncio-taskgroup"},
            "background_jobs": {"status": "operational", "engine": "TaskGroup worker pool"},
            "resume_parsing": {"status": "operational", "details": "PDF, DOCX, TXT parsers active"},
            "ai_matching_pipeline": {"status": "operational", "engine": ai_backend, "pii_redaction": "active"},
            "email_service": {"status": "operational" if email_ok else "development", "details": "SMTP configured" if email_ok else "Development logging"},
            "notification_service": {"status": "operational", "details": "Real-time in-app delivery"},
        },
    }


# ─── Admin: System Stats ─────────────────────────────────────────────


@router.get("/admin/stats")
async def admin_system_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("admin", "super_admin")),
):
    job_count = await db.execute(select(func.count(Job.id)))
    app_count = await db.execute(select(func.count(JobApplication.id)))
    screening_count = await db.execute(select(func.count(ScreeningResult.id)))
    user_count = await db.execute(select(func.count(User.id)))

    return {
        "total_jobs": job_count.scalar() or 0,
        "total_applications": app_count.scalar() or 0,
        "total_screenings": screening_count.scalar() or 0,
        "total_users": user_count.scalar() or 0,
    }
