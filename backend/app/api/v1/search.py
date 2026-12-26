import logging
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.domain.models import User
from app.domain.search_schemas import GlobalSearchResponse
from app.services.search.global_search_service import GlobalSearchService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/search", tags=["Global Search"])


@router.get("", response_model=GlobalSearchResponse)
async def global_search(
    q: str = Query(..., min_length=1, description="Search query string"),
    limit: int = Query(5, ge=1, le=20, description="Max results per category"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> GlobalSearchResponse:
    """Execute authenticated, role-aware, multi-category global search.

    Enforces backend authorization and organization boundaries:
    - Candidate: searches available jobs, own applications, own interviews, own assessments.
    - Recruiter: searches candidates, authorized jobs, applications, interviews, assessments.
    - HR Manager: searches candidates eligible for review, applications, interviews, offers, documents, onboarding.
    - Organization Admin: searches team members, organization jobs, applications, audit logs.
    - Platform Admin: searches organizations, platform users, jobs, audit logs.
    """
    try:
        service = GlobalSearchService(db)
        return await service.search(query=q, current_user=current_user, limit_per_category=limit)
    except Exception as e:
        logger.error(f"Global search failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Search execution failed. Please try again.")
