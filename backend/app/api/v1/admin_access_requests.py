"""Admin API endpoints for managing access requests.

Requires authentication + admin role in the organization or super_admin globally.
"""

from __future__ import annotations

import uuid as _uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.logging import get_logger
from app.core.exceptions import NotFoundError
from app.domain.access_request_schemas import (
    AccessRequestActionResponse,
    AccessRequestAdminListResponse,
    AccessRequestAdminResponse,
    AccessRequestApprove,
    AccessRequestBulkActionResponse,
    AccessRequestBulkApprove,
    AccessRequestBulkReject,
    AccessRequestReject,
    AccessRequestStats,
)
from app.services.access_request_service import AccessRequestService
from app.api.deps import require_role
from app.domain.models import User

logger = get_logger(__name__)

router = APIRouter()


def _is_super_admin(user: User) -> bool:
    user_role_names = {ur.role.name for ur in user.roles}
    return bool(user_role_names.intersection({"super_admin", "admin"}))


@router.get("/access-requests", response_model=AccessRequestAdminListResponse)
async def list_access_requests(
    status: str | None = Query(None, description="Filter by status or category (needs_review, approved, rejected, activated)"),
    role: str | None = Query(None, description="Filter by requested/approved role"),
    search: str | None = Query(None, description="Search by name, email, or organization"),
    organization_id: str | None = Query(None, description="Filter by organization ID"),
    sort: str = Query("newest", description="Sort order: newest or oldest"),
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestAdminListResponse:
    """List access requests with rich filtering, search, pagination, and real-time statistics."""
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    target_org_ids: list[_uuid.UUID] | None = None

    if super_admin:
        if organization_id:
            try:
                target_org_ids = [_uuid.UUID(organization_id)]
            except ValueError:
                target_org_ids = None
        else:
            target_org_ids = None  # None signifies all organizations for Super Admin
    else:
        # Organization admin: scope strictly to their affiliated organizations
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        target_org_ids = [m.organization_id for m in memberships]

    requests_with_org, total = await service.list_all_requests(
        organization_ids=target_org_ids,
        status=status,
        role=role,
        search=search,
        sort=sort,
        offset=offset,
        limit=limit,
    )

    stats_dict = await service.get_statistics(organization_ids=target_org_ids)

    return AccessRequestAdminListResponse(
        requests=[
            AccessRequestAdminResponse(
                id=req.id,
                full_name=req.full_name,
                email=req.email,
                organization_id=req.organization_id,
                organization_name=org_name,
                requested_role=req.requested_role,
                status=req.status,
                email_verified_at=req.email_verified_at,
                approved_role=req.approved_role,
                reviewed_by_id=req.reviewed_by_id,
                reviewed_at=req.reviewed_at,
                rejection_reason=req.rejection_reason,
                created_user_id=req.created_user_id,
                created_at=req.created_at,
                updated_at=req.updated_at,
            )
            for req, org_name in requests_with_org
        ],
        total=total,
        stats=AccessRequestStats(**stats_dict),
    )


@router.get("/access-requests/stats", response_model=AccessRequestStats)
async def get_access_request_stats(
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestStats:
    """Get aggregate status metrics for Access Requests."""
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    target_org_ids = None
    if not super_admin:
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        target_org_ids = [m.organization_id for m in memberships]

    stats_dict = await service.get_statistics(organization_ids=target_org_ids)
    return AccessRequestStats(**stats_dict)


@router.get("/access-requests/{request_id}", response_model=AccessRequestAdminResponse)
async def get_access_request_detail(
    request_id: str,
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestAdminResponse:
    """Get detailed information about a specific access request."""
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    try:
        req_uuid = _uuid.UUID(request_id)
    except ValueError:
        raise NotFoundError(detail="Invalid access request ID format.")

    item = await service.get_request_with_org(req_uuid)
    if not item:
        raise NotFoundError(detail="Access request not found.")

    req, org_name = item

    if not super_admin:
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        user_orgs = {m.organization_id for m in memberships}
        if req.organization_id not in user_orgs:
            raise NotFoundError(detail="Access request not found.")

    return AccessRequestAdminResponse(
        id=req.id,
        full_name=req.full_name,
        email=req.email,
        organization_id=req.organization_id,
        organization_name=org_name,
        requested_role=req.requested_role,
        status=req.status,
        email_verified_at=req.email_verified_at,
        approved_role=req.approved_role,
        reviewed_by_id=req.reviewed_by_id,
        reviewed_at=req.reviewed_at,
        rejection_reason=req.rejection_reason,
        created_user_id=req.created_user_id,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


@router.post("/access-requests/{request_id}/approve", response_model=AccessRequestActionResponse)
async def approve_access_request(
    request_id: str,
    body: AccessRequestApprove,
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestActionResponse:
    """Approve an access request with a specific role.

    Generates an activation token and dispatches the activation link via email.
    """
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    try:
        req_uuid = _uuid.UUID(request_id)
    except ValueError:
        raise NotFoundError(detail="Invalid access request ID format.")

    org_id = None
    if not super_admin:
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        user_orgs = {m.organization_id for m in memberships}
        item = await service.get_request_with_org(req_uuid)
        if not item or item[0].organization_id not in user_orgs:
            raise NotFoundError(detail="Access request not found.")
        org_id = item[0].organization_id

    req = await service.approve_request(
        request_id=req_uuid,
        organization_id=org_id,
        approved_role=body.approved_role,
        reviewed_by_id=current_user.id,
    )

    raw_activation_token = getattr(req, "_raw_activation_token", None)

    if raw_activation_token:
        from app.domain.enums import AccessRequestRole
        from app.notifications.email_tasks import queue_access_request_approved_email
        role_label = {
            AccessRequestRole.HR_MANAGER.value: "HR Manager",
            AccessRequestRole.RECRUITER.value: "Recruiter",
        }.get(body.approved_role, body.approved_role)
        queue_access_request_approved_email(
            to_email=req.email,
            full_name=req.full_name,
            organization_name=str(req.organization_id),
            role_label=role_label,
            raw_activation_token=raw_activation_token,
            request_id=str(req.id),
        )

    return AccessRequestActionResponse(
        status="approved",
        message="Access request approved successfully. Activation instructions sent to applicant.",
        request_id=req.id,
    )


@router.post("/access-requests/{request_id}/reject", response_model=AccessRequestActionResponse)
async def reject_access_request(
    request_id: str,
    body: AccessRequestReject,
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestActionResponse:
    """Reject an access request."""
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    try:
        req_uuid = _uuid.UUID(request_id)
    except ValueError:
        raise NotFoundError(detail="Invalid access request ID format.")

    org_id = None
    if not super_admin:
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        user_orgs = {m.organization_id for m in memberships}
        item = await service.get_request_with_org(req_uuid)
        if not item or item[0].organization_id not in user_orgs:
            raise NotFoundError(detail="Access request not found.")
        org_id = item[0].organization_id

    req = await service.reject_request(
        request_id=req_uuid,
        organization_id=org_id,
        reviewed_by_id=current_user.id,
        reason=body.reason,
    )

    from app.domain.enums import AccessRequestRole
    from app.notifications.email_tasks import queue_access_request_rejected_email
    role_label = {
        AccessRequestRole.HR_MANAGER.value: "HR Manager",
        AccessRequestRole.RECRUITER.value: "Recruiter",
    }.get(req.requested_role or "", req.requested_role or "Team Member")
    queue_access_request_rejected_email(
        to_email=req.email,
        full_name=req.full_name,
        organization_name=str(req.organization_id),
        role_label=role_label,
        reason=body.reason,
    )

    return AccessRequestActionResponse(
        status="rejected",
        message="Access request rejected.",
        request_id=req.id,
    )


@router.post("/access-requests/bulk-approve", response_model=AccessRequestBulkActionResponse)
async def bulk_approve_access_requests(
    body: AccessRequestBulkApprove,
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestBulkActionResponse:
    """Bulk approve multiple pending access requests."""
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    target_org_ids = None
    if not super_admin:
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        target_org_ids = [m.organization_id for m in memberships]

    processed, failed = await service.bulk_approve(
        request_ids=body.request_ids,
        approved_role=body.approved_role,
        reviewed_by_id=current_user.id,
        organization_ids=target_org_ids,
    )

    return AccessRequestBulkActionResponse(
        status="success" if failed == 0 else "partial_success",
        message=f"Successfully approved {processed} request(s). {failed} failed.",
        processed_count=processed,
        failed_count=failed,
    )


@router.post("/access-requests/bulk-reject", response_model=AccessRequestBulkActionResponse)
async def bulk_reject_access_requests(
    body: AccessRequestBulkReject,
    current_user: User = Depends(require_role("organization_admin", "super_admin", "admin")),
    db: AsyncSession = Depends(get_db),
) -> AccessRequestBulkActionResponse:
    """Bulk reject multiple pending access requests."""
    service = AccessRequestService(db)
    super_admin = _is_super_admin(current_user)

    target_org_ids = None
    if not super_admin:
        from app.repositories.membership import OrganizationMembershipRepository
        membership_repo = OrganizationMembershipRepository(db)
        memberships = await membership_repo.get_user_organizations(current_user.id)
        target_org_ids = [m.organization_id for m in memberships]

    processed, failed = await service.bulk_reject(
        request_ids=body.request_ids,
        reviewed_by_id=current_user.id,
        reason=body.reason,
        organization_ids=target_org_ids,
    )

    return AccessRequestBulkActionResponse(
        status="success" if failed == 0 else "partial_success",
        message=f"Successfully rejected {processed} request(s). {failed} failed.",
        processed_count=processed,
        failed_count=failed,
    )
