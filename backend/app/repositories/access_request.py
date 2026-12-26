"""Repository for employee access requests."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select, update, or_

from app.core.logging import get_logger
from app.repositories.base import BaseRepository
from app.domain.enums import AccessRequestStatus
from app.domain.models import AccessRequest, Organization

logger = get_logger(__name__)


class AccessRequestRepository(BaseRepository[AccessRequest]):
    def __init__(self, session):
        super().__init__(session, AccessRequest)

    async def get_by_verification_token_hash(self, token_hash: str) -> AccessRequest | None:
        result = await self._session.execute(
            select(AccessRequest).where(AccessRequest.verification_token_hash == token_hash)
        )
        return result.scalar_one_or_none()

    async def get_by_activation_token_hash(self, token_hash: str) -> AccessRequest | None:
        result = await self._session.execute(
            select(AccessRequest).where(AccessRequest.activation_token_hash == token_hash)
        )
        return result.scalar_one_or_none()

    async def get_active_by_email_and_org(self, email: str, org_id: uuid.UUID) -> AccessRequest | None:
        """Get a non-terminal access request for this email+org combination."""
        result = await self._session.execute(
            select(AccessRequest).where(
                AccessRequest.email == email.lower().strip(),
                AccessRequest.organization_id == org_id,
                AccessRequest.status.notin_(AccessRequestStatus.terminal()),
            )
        )
        return result.scalar_one_or_none()

    async def get_pending_by_email_and_org(self, email: str, org_id: uuid.UUID) -> AccessRequest | None:
        """Get a request pending admin approval for this email+org."""
        result = await self._session.execute(
            select(AccessRequest).where(
                AccessRequest.email == email.lower().strip(),
                AccessRequest.organization_id == org_id,
                AccessRequest.status == AccessRequestStatus.PENDING_ADMIN_APPROVAL.value,
            )
        )
        return result.scalar_one_or_none()

    async def get_by_id_and_org(self, request_id: uuid.UUID, org_id: uuid.UUID) -> AccessRequest | None:
        result = await self._session.execute(
            select(AccessRequest).where(
                AccessRequest.id == request_id,
                AccessRequest.organization_id == org_id,
            )
        )
        return result.scalar_one_or_none()

    async def list_by_org(
        self,
        org_id: uuid.UUID,
        status: str | None = None,
        offset: int = 0,
        limit: int = 25,
    ) -> tuple[list[AccessRequest], int]:
        query = select(AccessRequest).where(AccessRequest.organization_id == org_id)
        count_query = select(func.count()).select_from(AccessRequest).where(AccessRequest.organization_id == org_id)

        if status:
            query = query.where(AccessRequest.status == status)
            count_query = count_query.where(AccessRequest.status == status)

        total_result = await self._session.execute(count_query)
        total = total_result.scalar() or 0

        query = query.order_by(AccessRequest.created_at.desc()).offset(offset).limit(limit)
        result = await self._session.execute(query)
        return list(result.scalars().all()), total

    async def list_all_with_org(
        self,
        organization_ids: list[uuid.UUID] | None = None,
        status: str | None = None,
        role: str | None = None,
        search: str | None = None,
        sort: str = "newest",
        offset: int = 0,
        limit: int = 25,
    ) -> tuple[list[tuple[AccessRequest, str]], int]:
        """List access requests joined with organization name, supporting flexible filtering."""
        query = (
            select(AccessRequest, Organization.name.label("organization_name"))
            .outerjoin(Organization, AccessRequest.organization_id == Organization.id)
        )
        count_query = (
            select(func.count(AccessRequest.id))
            .select_from(AccessRequest)
            .outerjoin(Organization, AccessRequest.organization_id == Organization.id)
        )

        if organization_ids is not None:
            query = query.where(AccessRequest.organization_id.in_(organization_ids))
            count_query = count_query.where(AccessRequest.organization_id.in_(organization_ids))

        if status:
            if status == "needs_review":
                query = query.where(AccessRequest.status == AccessRequestStatus.PENDING_ADMIN_APPROVAL.value)
                count_query = count_query.where(AccessRequest.status == AccessRequestStatus.PENDING_ADMIN_APPROVAL.value)
            elif status == "approved":
                query = query.where(AccessRequest.status.in_([
                    AccessRequestStatus.APPROVED.value,
                    AccessRequestStatus.ACCOUNT_ACTIVATION_PENDING.value,
                ]))
                count_query = count_query.where(AccessRequest.status.in_([
                    AccessRequestStatus.APPROVED.value,
                    AccessRequestStatus.ACCOUNT_ACTIVATION_PENDING.value,
                ]))
            elif status == "rejected":
                query = query.where(AccessRequest.status == AccessRequestStatus.REJECTED.value)
                count_query = count_query.where(AccessRequest.status == AccessRequestStatus.REJECTED.value)
            elif status == "activated":
                query = query.where(AccessRequest.status == AccessRequestStatus.ACTIVATED.value)
                count_query = count_query.where(AccessRequest.status == AccessRequestStatus.ACTIVATED.value)
            else:
                query = query.where(AccessRequest.status == status)
                count_query = count_query.where(AccessRequest.status == status)

        if role:
            query = query.where(
                or_(
                    AccessRequest.requested_role == role,
                    AccessRequest.approved_role == role,
                )
            )
            count_query = count_query.where(
                or_(
                    AccessRequest.requested_role == role,
                    AccessRequest.approved_role == role,
                )
            )

        if search:
            search_pattern = f"%{search.strip().lower()}%"
            search_filter = or_(
                func.lower(AccessRequest.full_name).ilike(search_pattern),
                func.lower(AccessRequest.email).ilike(search_pattern),
                func.lower(Organization.name).ilike(search_pattern),
            )
            query = query.where(search_filter)
            count_query = count_query.where(search_filter)

        total_res = await self._session.execute(count_query)
        total = total_res.scalar() or 0

        if sort == "oldest":
            query = query.order_by(AccessRequest.created_at.asc())
        else:
            query = query.order_by(AccessRequest.created_at.desc())

        query = query.offset(offset).limit(limit)
        res = await self._session.execute(query)
        rows = res.all()
        return [(r[0], r[1] or "Independent / Platform") for r in rows], total

    async def get_with_org(self, request_id: uuid.UUID) -> tuple[AccessRequest, str] | None:
        query = (
            select(AccessRequest, Organization.name.label("organization_name"))
            .outerjoin(Organization, AccessRequest.organization_id == Organization.id)
            .where(AccessRequest.id == request_id)
        )
        res = await self._session.execute(query)
        row = res.first()
        if not row:
            return None
        return row[0], row[1] or "Independent / Platform"

    async def get_stats(self, organization_ids: list[uuid.UUID] | None = None) -> dict[str, int]:
        """Aggregate stats for summary cards."""
        base_filter = []
        if organization_ids is not None:
            base_filter.append(AccessRequest.organization_id.in_(organization_ids))

        # Total
        total_q = select(func.count(AccessRequest.id)).select_from(AccessRequest)
        if base_filter:
            total_q = total_q.where(*base_filter)
        total_res = await self._session.execute(total_q)
        total = total_res.scalar() or 0

        # Needs Review (pending_admin_approval)
        nr_q = (
            select(func.count(AccessRequest.id))
            .select_from(AccessRequest)
            .where(AccessRequest.status == AccessRequestStatus.PENDING_ADMIN_APPROVAL.value)
        )
        if base_filter:
            nr_q = nr_q.where(*base_filter)
        nr_res = await self._session.execute(nr_q)
        needs_review = nr_res.scalar() or 0

        # Approved (approved + account_activation_pending)
        app_q = (
            select(func.count(AccessRequest.id))
            .select_from(AccessRequest)
            .where(AccessRequest.status.in_([
                AccessRequestStatus.APPROVED.value,
                AccessRequestStatus.ACCOUNT_ACTIVATION_PENDING.value,
            ]))
        )
        if base_filter:
            app_q = app_q.where(*base_filter)
        app_res = await self._session.execute(app_q)
        approved = app_res.scalar() or 0

        # Rejected
        rej_q = (
            select(func.count(AccessRequest.id))
            .select_from(AccessRequest)
            .where(AccessRequest.status == AccessRequestStatus.REJECTED.value)
        )
        if base_filter:
            rej_q = rej_q.where(*base_filter)
        rej_res = await self._session.execute(rej_q)
        rejected = rej_res.scalar() or 0

        # Activated
        act_q = (
            select(func.count(AccessRequest.id))
            .select_from(AccessRequest)
            .where(AccessRequest.status == AccessRequestStatus.ACTIVATED.value)
        )
        if base_filter:
            act_q = act_q.where(*base_filter)
        act_res = await self._session.execute(act_q)
        activated = act_res.scalar() or 0

        return {
            "total": total,
            "needs_review": needs_review,
            "approved": approved,
            "rejected": rejected,
            "activated": activated,
        }

    async def update_status(self, request_id: uuid.UUID, status: AccessRequestStatus) -> bool:
        result = await self._session.execute(
            update(AccessRequest)
            .where(AccessRequest.id == request_id)
            .values(status=status.value)
        )
        return result.rowcount > 0

    async def set_verified(self, request_id: uuid.UUID) -> bool:
        result = await self._session.execute(
            update(AccessRequest)
            .where(
                AccessRequest.id == request_id,
                AccessRequest.status == AccessRequestStatus.PENDING_EMAIL_VERIFICATION.value,
            )
            .values(
                status=AccessRequestStatus.EMAIL_VERIFIED.value,
                email_verified_at=datetime.now(timezone.utc),
            )
        )
        return result.rowcount > 0

    async def set_approved(self, request_id: uuid.UUID, approved_role: str, reviewed_by_id: uuid.UUID) -> bool:
        result = await self._session.execute(
            update(AccessRequest)
            .where(
                AccessRequest.id == request_id,
                AccessRequest.status == AccessRequestStatus.PENDING_ADMIN_APPROVAL.value,
            )
            .values(
                status=AccessRequestStatus.APPROVED.value,
                approved_role=approved_role,
                reviewed_by_id=reviewed_by_id,
                reviewed_at=datetime.now(timezone.utc),
            )
        )
        return result.rowcount > 0

    async def set_rejected(self, request_id: uuid.UUID, reviewed_by_id: uuid.UUID, reason: str | None = None) -> bool:
        result = await self._session.execute(
            update(AccessRequest)
            .where(
                AccessRequest.id == request_id,
                AccessRequest.status == AccessRequestStatus.PENDING_ADMIN_APPROVAL.value,
            )
            .values(
                status=AccessRequestStatus.REJECTED.value,
                reviewed_by_id=reviewed_by_id,
                reviewed_at=datetime.now(timezone.utc),
                rejection_reason=reason,
            )
        )
        return result.rowcount > 0

    async def set_activation_pending(self, request_id: uuid.UUID, activation_token_hash: str, expires_at: datetime) -> bool:
        result = await self._session.execute(
            update(AccessRequest)
            .where(
                AccessRequest.id == request_id,
                AccessRequest.status == AccessRequestStatus.APPROVED.value,
            )
            .values(
                status=AccessRequestStatus.ACCOUNT_ACTIVATION_PENDING.value,
                activation_token_hash=activation_token_hash,
                activation_expires_at=expires_at,
            )
        )
        return result.rowcount > 0

    async def set_activated(self, request_id: uuid.UUID, user_id: uuid.UUID) -> bool:
        result = await self._session.execute(
            update(AccessRequest)
            .where(AccessRequest.id == request_id)
            .values(
                status=AccessRequestStatus.ACTIVATED.value,
                activated_at=datetime.now(timezone.utc),
                created_user_id=user_id,
            )
        )
        return result.rowcount > 0

    async def expire_stale_requests(self) -> int:
        """Expire requests past their verification or activation deadline."""
        now = datetime.now(timezone.utc)
        # Expire unverified requests (24h window)
        result1 = await self._session.execute(
            update(AccessRequest)
            .where(
                AccessRequest.status == AccessRequestStatus.PENDING_EMAIL_VERIFICATION.value,
                AccessRequest.verification_expires_at < now,
            )
            .values(status=AccessRequestStatus.EXPIRED.value)
        )
        # Expire unactivated approval requests (7-day window)
        result2 = await self._session.execute(
            update(AccessRequest)
            .where(
                AccessRequest.status == AccessRequestStatus.ACCOUNT_ACTIVATION_PENDING.value,
                AccessRequest.activation_expires_at < now,
            )
            .values(status=AccessRequestStatus.EXPIRED.value)
        )
        return result1.rowcount + result2.rowcount
