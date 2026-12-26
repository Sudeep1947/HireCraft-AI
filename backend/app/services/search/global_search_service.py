import logging
import uuid
from typing import Any
from sqlalchemy import select, or_, and_, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.models import (
    Job,
    JobApplication,
    User,
    Role,
    UserRole,
    CandidateProfile,
    Interview,
    Assessment,
    CandidateAssessment,
    Organization,
    OrganizationMembership,
    AuditLog,
    JobOffer,
    CandidateDocument,
    OnboardingTask,
)
from app.domain.search_schemas import SearchResultItem, GlobalSearchResponse

logger = logging.getLogger(__name__)


class GlobalSearchService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def search(
        self,
        query: str,
        current_user: User,
        limit_per_category: int = 5,
    ) -> GlobalSearchResponse:
        q = query.strip()
        if len(q) < 2:
            return GlobalSearchResponse(query=q, total_results=0, categories=[], results={})

        # Resolve current user roles directly via async query to prevent lazy loading issues
        stmt = (
            select(Role.name)
            .join(UserRole, UserRole.role_id == Role.id)
            .where(UserRole.user_id == current_user.id)
        )
        res = await self.db.execute(stmt)
        role_names = {r[0].lower() for r in res.fetchall() if r[0]}

        # Resolve organization memberships
        org_stmt = select(OrganizationMembership.organization_id).where(
            OrganizationMembership.user_id == current_user.id
        )
        org_res = await self.db.execute(org_stmt)
        user_org_ids = [r[0] for r in org_res.fetchall() if r[0]]

        is_super_admin = bool({"super_admin", "admin"}.intersection(role_names))
        is_org_admin = bool({"organization_admin"}.intersection(role_names))
        is_hr = bool({"hr", "hr_manager"}.intersection(role_names))
        is_recruiter = "recruiter" in role_names
        is_candidate = "candidate" in role_names

        pattern = f"%{q}%"
        results: dict[str, list[SearchResultItem]] = {}

        try:
            if is_super_admin:
                await self._search_platform_admin(q, pattern, results, limit_per_category)
            elif is_org_admin:
                await self._search_org_admin(q, pattern, user_org_ids, results, limit_per_category)
            elif is_hr:
                await self._search_hr(q, pattern, user_org_ids, results, limit_per_category)
            elif is_recruiter:
                await self._search_recruiter(q, pattern, current_user.id, user_org_ids, results, limit_per_category)
            elif is_candidate:
                await self._search_candidate(q, pattern, current_user.id, results, limit_per_category)
            else:
                # Default fallback search for authenticated users
                await self._search_candidate(q, pattern, current_user.id, results, limit_per_category)

        except Exception as e:
            logger.error(f"Error during global search execution: {e}", exc_info=True)

        categories = [cat for cat, items in results.items() if items]
        total = sum(len(items) for items in results.values())

        return GlobalSearchResponse(
            query=q,
            total_results=total,
            categories=categories,
            results={cat: items for cat, items in results.items() if items},
        )

    # ──────────────────────────────────────────────────────────────────────────
    # CANDIDATE GLOBAL SEARCH
    # ──────────────────────────────────────────────────────────────────────────
    async def _search_candidate(
        self,
        q: str,
        pattern: str,
        candidate_id: uuid.UUID,
        results: dict[str, list[SearchResultItem]],
        limit: int,
    ) -> None:
        # 1. Available Jobs
        job_stmt = (
            select(Job)
            .where(
                or_(
                    Job.status.in_(["published", "open", "active"]),
                    Job.status.is_(None),
                ),
                or_(
                    Job.title.ilike(pattern),
                    Job.company.ilike(pattern),
                    Job.department.ilike(pattern),
                    Job.location.ilike(pattern),
                    Job.description.ilike(pattern),
                ),
            )
            .order_by(desc(Job.created_at))
            .limit(limit)
        )
        job_res = await self.db.execute(job_stmt)
        jobs = job_res.scalars().all()
        if jobs:
            results["JOBS"] = [
                SearchResultItem(
                    id=str(j.id),
                    title=j.title,
                    subtitle=f"{j.company or 'HireCraft'} • {j.location or j.department or 'Active Role'}",
                    category="JOBS",
                    url=f"/candidate/jobs/{j.id}",
                    metadata={"company": j.company, "location": j.location, "status": j.status},
                )
                for j in jobs
            ]

        # 2. My Applications
        app_stmt = (
            select(JobApplication, Job)
            .join(Job, JobApplication.job_id == Job.id)
            .where(
                JobApplication.candidate_id == candidate_id,
                or_(
                    Job.title.ilike(pattern),
                    Job.company.ilike(pattern),
                    JobApplication.status.ilike(pattern),
                ),
            )
            .order_by(desc(JobApplication.created_at))
            .limit(limit)
        )
        app_res = await self.db.execute(app_stmt)
        apps = app_res.all()
        if apps:
            results["APPLICATIONS"] = [
                SearchResultItem(
                    id=str(app.id),
                    title=f"Application: {job.title}",
                    subtitle=f"{job.company or 'HireCraft'} • Status: {app.status.replace('_', ' ').title()}",
                    category="APPLICATIONS",
                    url=f"/candidate/applications/{app.id}",
                    metadata={"status": app.status, "job_title": job.title},
                )
                for app, job in apps
            ]

        # 3. My Interviews
        int_stmt = (
            select(Interview, Job)
            .join(Job, Interview.job_id == Job.id)
            .where(
                Interview.candidate_id == candidate_id,
                or_(
                    Job.title.ilike(pattern),
                    Interview.interview_type.ilike(pattern),
                    Interview.status.ilike(pattern),
                ),
            )
            .order_by(desc(Interview.scheduled_at))
            .limit(limit)
        )
        int_res = await self.db.execute(int_stmt)
        interviews = int_res.all()
        if interviews:
            results["INTERVIEWS"] = [
                SearchResultItem(
                    id=str(iv.id),
                    title=f"Interview: {job.title}",
                    subtitle=f"{iv.interview_type.title()} • Status: {iv.status.title()}",
                    category="INTERVIEWS",
                    url=f"/interviews/{iv.id}",
                    metadata={"status": iv.status, "type": iv.interview_type},
                )
                for iv, job in interviews
            ]

        # 4. My Assessments
        ass_stmt = (
            select(CandidateAssessment, Assessment)
            .join(Assessment, CandidateAssessment.assessment_id == Assessment.id)
            .where(
                CandidateAssessment.candidate_id == candidate_id,
                or_(
                    Assessment.title.ilike(pattern),
                    Assessment.description.ilike(pattern),
                    CandidateAssessment.status.ilike(pattern),
                ),
            )
            .order_by(desc(CandidateAssessment.created_at))
            .limit(limit)
        )
        ass_res = await self.db.execute(ass_stmt)
        assessments = ass_res.all()
        if assessments:
            results["ASSESSMENTS"] = [
                SearchResultItem(
                    id=str(ca.id),
                    title=f"Assessment: {ass.title}",
                    subtitle=f"Mode: {ass.mode or 'Standard'} • Status: {ca.status.title()}",
                    category="ASSESSMENTS",
                    url="/candidate/assessments",
                    metadata={"status": ca.status, "assessment_id": str(ass.id)},
                )
                for ca, ass in assessments
            ]

    # ──────────────────────────────────────────────────────────────────────────
    # RECRUITER GLOBAL SEARCH
    # ──────────────────────────────────────────────────────────────────────────
    async def _search_recruiter(
        self,
        q: str,
        pattern: str,
        recruiter_id: uuid.UUID,
        user_org_ids: list[uuid.UUID],
        results: dict[str, list[SearchResultItem]],
        limit: int,
    ) -> None:
        # 1. Candidates
        cand_stmt = (
            select(User, CandidateProfile)
            .outerjoin(CandidateProfile, CandidateProfile.user_id == User.id)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, UserRole.role_id == Role.id)
            .where(
                Role.name == "candidate",
                or_(
                    User.full_name.ilike(pattern),
                    User.email.ilike(pattern),
                    CandidateProfile.current_role.ilike(pattern),
                    CandidateProfile.location.ilike(pattern),
                    CandidateProfile.bio.ilike(pattern),
                ),
            )
            .limit(limit)
        )
        cand_res = await self.db.execute(cand_stmt)
        candidates = cand_res.all()
        if candidates:
            results["CANDIDATES"] = [
                SearchResultItem(
                    id=str(u.id),
                    title=u.full_name,
                    subtitle=f"{cp.current_role if cp and cp.current_role else 'Candidate'} • {cp.location if cp and cp.location else u.email}",
                    category="CANDIDATES",
                    url=f"/recruiter/top-candidates?candidateId={u.id}",
                    metadata={"email": u.email, "role": cp.current_role if cp else None},
                )
                for u, cp in candidates
            ]

        # 2. Jobs
        job_filter = [
            or_(
                Job.title.ilike(pattern),
                Job.department.ilike(pattern),
                Job.company.ilike(pattern),
                Job.location.ilike(pattern),
            )
        ]
        if user_org_ids:
            job_filter.append(or_(Job.recruiter_id == recruiter_id, Job.organization_id.in_(user_org_ids)))
        else:
            job_filter.append(Job.recruiter_id == recruiter_id)

        job_stmt = select(Job).where(and_(*job_filter)).order_by(desc(Job.created_at)).limit(limit)
        job_res = await self.db.execute(job_stmt)
        jobs = job_res.scalars().all()
        if jobs:
            results["JOBS"] = [
                SearchResultItem(
                    id=str(j.id),
                    title=j.title,
                    subtitle=f"{j.department or 'Recruitment'} • Status: {j.status.title() if j.status else 'Active'}",
                    category="JOBS",
                    url=f"/recruiter/jobs/{j.id}",
                    metadata={"department": j.department, "status": j.status},
                )
                for j in jobs
            ]

        # 3. Applications
        app_stmt = (
            select(JobApplication, Job, User)
            .join(Job, JobApplication.job_id == Job.id)
            .join(User, JobApplication.candidate_id == User.id)
            .where(
                or_(
                    User.full_name.ilike(pattern),
                    User.email.ilike(pattern),
                    Job.title.ilike(pattern),
                    JobApplication.status.ilike(pattern),
                )
            )
            .order_by(desc(JobApplication.created_at))
            .limit(limit)
        )
        app_res = await self.db.execute(app_stmt)
        apps = app_res.all()
        if apps:
            results["APPLICATIONS"] = [
                SearchResultItem(
                    id=str(app.id),
                    title=f"Application: {cand.full_name}",
                    subtitle=f"{job.title} • Status: {app.status.replace('_', ' ').title()}",
                    category="APPLICATIONS",
                    url=f"/recruiter/jobs/{job.id}",
                    metadata={"candidate_id": str(cand.id), "status": app.status},
                )
                for app, job, cand in apps
            ]

        # 4. Interviews
        int_stmt = (
            select(Interview, Job, User)
            .join(Job, Interview.job_id == Job.id)
            .join(User, Interview.candidate_id == User.id)
            .where(
                or_(
                    User.full_name.ilike(pattern),
                    Job.title.ilike(pattern),
                    Interview.interview_type.ilike(pattern),
                    Interview.status.ilike(pattern),
                )
            )
            .order_by(desc(Interview.scheduled_at))
            .limit(limit)
        )
        int_res = await self.db.execute(int_stmt)
        interviews = int_res.all()
        if interviews:
            results["INTERVIEWS"] = [
                SearchResultItem(
                    id=str(iv.id),
                    title=f"Interview: {cand.full_name}",
                    subtitle=f"{job.title} • {iv.interview_type.title()} ({iv.status.title()})",
                    category="INTERVIEWS",
                    url=f"/interviews/{iv.id}",
                    metadata={"candidate": cand.full_name, "status": iv.status},
                )
                for iv, job, cand in interviews
            ]

        # 5. Assessments
        ass_stmt = (
            select(Assessment)
            .where(
                or_(
                    Assessment.title.ilike(pattern),
                    Assessment.description.ilike(pattern),
                )
            )
            .order_by(desc(Assessment.created_at))
            .limit(limit)
        )
        ass_res = await self.db.execute(ass_stmt)
        assessments = ass_res.scalars().all()
        if assessments:
            results["ASSESSMENTS"] = [
                SearchResultItem(
                    id=str(a.id),
                    title=f"Assessment: {a.title}",
                    subtitle=f"Mode: {a.mode or 'Online'} • Status: {a.status.title()}",
                    category="ASSESSMENTS",
                    url="/recruiter/assessments",
                    metadata={"mode": a.mode, "status": a.status},
                )
                for a in assessments
            ]

    # ──────────────────────────────────────────────────────────────────────────
    # HR GLOBAL SEARCH
    # ──────────────────────────────────────────────────────────────────────────
    async def _search_hr(
        self,
        q: str,
        pattern: str,
        user_org_ids: list[uuid.UUID],
        results: dict[str, list[SearchResultItem]],
        limit: int,
    ) -> None:
        # 1. Eligible Candidates / Advanced for HR
        cand_stmt = (
            select(JobApplication, Job, User)
            .join(Job, JobApplication.job_id == Job.id)
            .join(User, JobApplication.candidate_id == User.id)
            .where(
                JobApplication.status.in_([
                    "hr_review", "shortlisted", "advanced_to_hr",
                    "offered", "hired", "offer_pending"
                ]),
                or_(
                    User.full_name.ilike(pattern),
                    User.email.ilike(pattern),
                    Job.title.ilike(pattern),
                ),
            )
            .order_by(desc(JobApplication.updated_at))
            .limit(limit)
        )
        cand_res = await self.db.execute(cand_stmt)
        candidates = cand_res.all()
        if candidates:
            results["CANDIDATES"] = [
                SearchResultItem(
                    id=str(app.id),
                    title=f"HR Review: {cand.full_name}",
                    subtitle=f"Role: {job.title} • Stage: {app.status.replace('_', ' ').title()}",
                    category="CANDIDATES",
                    url=f"/hr/applications/{app.id}",
                    metadata={"candidate_id": str(cand.id), "stage": app.status},
                )
                for app, job, cand in candidates
            ]

        # 2. Applications (All HR oversight applications)
        app_stmt = (
            select(JobApplication, Job, User)
            .join(Job, JobApplication.job_id == Job.id)
            .join(User, JobApplication.candidate_id == User.id)
            .where(
                or_(
                    User.full_name.ilike(pattern),
                    Job.title.ilike(pattern),
                    JobApplication.status.ilike(pattern),
                )
            )
            .order_by(desc(JobApplication.created_at))
            .limit(limit)
        )
        app_res = await self.db.execute(app_stmt)
        apps = app_res.all()
        if apps:
            results["APPLICATIONS"] = [
                SearchResultItem(
                    id=str(app.id),
                    title=f"Application: {cand.full_name}",
                    subtitle=f"{job.title} • Status: {app.status.replace('_', ' ').title()}",
                    category="APPLICATIONS",
                    url=f"/hr/applications/{app.id}",
                    metadata={"status": app.status},
                )
                for app, job, cand in apps
            ]

        # 3. Interviews
        int_stmt = (
            select(Interview, Job, User)
            .join(Job, Interview.job_id == Job.id)
            .join(User, Interview.candidate_id == User.id)
            .where(
                or_(
                    User.full_name.ilike(pattern),
                    Job.title.ilike(pattern),
                    Interview.interview_type.ilike(pattern),
                    Interview.status.ilike(pattern),
                )
            )
            .order_by(desc(Interview.scheduled_at))
            .limit(limit)
        )
        int_res = await self.db.execute(int_stmt)
        interviews = int_res.all()
        if interviews:
            results["INTERVIEWS"] = [
                SearchResultItem(
                    id=str(iv.id),
                    title=f"HR Interview: {cand.full_name}",
                    subtitle=f"{job.title} • {iv.interview_type.title()} ({iv.status.title()})",
                    category="INTERVIEWS",
                    url=f"/interviews/{iv.id}",
                    metadata={"candidate": cand.full_name, "status": iv.status},
                )
                for iv, job, cand in interviews
            ]

        # 4. Job Offers
        try:
            offer_stmt = (
                select(JobOffer, User)
                .join(User, JobOffer.candidate_id == User.id)
                .where(
                    or_(
                        JobOffer.designation.ilike(pattern),
                        JobOffer.department.ilike(pattern),
                        JobOffer.status.ilike(pattern),
                        User.full_name.ilike(pattern),
                    )
                )
                .order_by(desc(JobOffer.created_at))
                .limit(limit)
            )
            offer_res = await self.db.execute(offer_stmt)
            offers = offer_res.all()
            if offers:
                results["OFFERS"] = [
                    SearchResultItem(
                        id=str(off.id),
                        title=f"Offer: {cand.full_name}",
                        subtitle=f"{off.designation} ({off.department or 'General'}) • Status: {off.status.title()}",
                        category="OFFERS",
                        url="/hr/offers",
                        metadata={"status": off.status, "salary": getattr(off, "salary", None)},
                    )
                    for off, cand in offers
                ]
        except Exception as e:
            logger.debug(f"Offer search skipped: {e}")

        # 5. Candidate Documents
        try:
            doc_stmt = (
                select(CandidateDocument, User)
                .join(User, CandidateDocument.candidate_id == User.id)
                .where(
                    or_(
                        CandidateDocument.document_title.ilike(pattern),
                        CandidateDocument.document_type.ilike(pattern),
                        User.full_name.ilike(pattern),
                    )
                )
                .order_by(desc(CandidateDocument.created_at))
                .limit(limit)
            )
            doc_res = await self.db.execute(doc_stmt)
            docs = doc_res.all()
            if docs:
                results["DOCUMENTS"] = [
                    SearchResultItem(
                        id=str(doc.id),
                        title=f"Document: {doc.document_title or doc.document_type}",
                        subtitle=f"{cand.full_name} • Type: {doc.document_type} ({doc.status.title()})",
                        category="DOCUMENTS",
                        url="/hr/documents",
                        metadata={"status": doc.status},
                    )
                    for doc, cand in docs
                ]
        except Exception as e:
            logger.debug(f"Document search skipped: {e}")

        # 6. Onboarding Tasks
        try:
            onb_stmt = (
                select(OnboardingTask)
                .where(
                    or_(
                        OnboardingTask.title.ilike(pattern),
                        OnboardingTask.description.ilike(pattern),
                        OnboardingTask.category.ilike(pattern),
                        OnboardingTask.status.ilike(pattern),
                    )
                )
                .order_by(desc(OnboardingTask.created_at))
                .limit(limit)
            )
            onb_res = await self.db.execute(onb_stmt)
            tasks = onb_res.scalars().all()
            if tasks:
                results["ONBOARDING"] = [
                    SearchResultItem(
                        id=str(t.id),
                        title=f"Onboarding: {t.title}",
                        subtitle=f"Category: {t.category or 'General'} • Status: {t.status.title()}",
                        category="ONBOARDING",
                        url="/hr/onboarding",
                        metadata={"status": t.status, "role": t.assigned_to_role},
                    )
                    for t in tasks
                ]
        except Exception as e:
            logger.debug(f"Onboarding task search skipped: {e}")

    # ──────────────────────────────────────────────────────────────────────────
    # ORGANIZATION ADMIN GLOBAL SEARCH
    # ──────────────────────────────────────────────────────────────────────────
    async def _search_org_admin(
        self,
        q: str,
        pattern: str,
        user_org_ids: list[uuid.UUID],
        results: dict[str, list[SearchResultItem]],
        limit: int,
    ) -> None:
        # 1. Organization Team Members
        user_filter = [
            or_(
                User.full_name.ilike(pattern),
                User.email.ilike(pattern),
            )
        ]
        if user_org_ids:
            user_stmt = (
                select(User, OrganizationMembership)
                .join(OrganizationMembership, OrganizationMembership.user_id == User.id)
                .where(
                    OrganizationMembership.organization_id.in_(user_org_ids),
                    *user_filter,
                )
                .limit(limit)
            )
            user_res = await self.db.execute(user_stmt)
            team = user_res.all()
            if team:
                results["USERS"] = [
                    SearchResultItem(
                        id=str(u.id),
                        title=u.full_name,
                        subtitle=f"Role: {m.role.title() if m.role else 'Member'} • {u.email}",
                        category="USERS",
                        url="/org/team",
                        metadata={"email": u.email, "role": m.role},
                    )
                    for u, m in team
                ]
        else:
            user_stmt = select(User).where(*user_filter).limit(limit)
            user_res = await self.db.execute(user_stmt)
            team = user_res.scalars().all()
            if team:
                results["USERS"] = [
                    SearchResultItem(
                        id=str(u.id),
                        title=u.full_name,
                        subtitle=u.email,
                        category="USERS",
                        url="/org/team",
                        metadata={"email": u.email},
                    )
                    for u in team
                ]

        # 2. Organization Jobs
        job_filter = [
            or_(
                Job.title.ilike(pattern),
                Job.department.ilike(pattern),
                Job.company.ilike(pattern),
            )
        ]
        if user_org_ids:
            job_filter.append(Job.organization_id.in_(user_org_ids))
        job_stmt = select(Job).where(and_(*job_filter)).limit(limit)
        job_res = await self.db.execute(job_stmt)
        jobs = job_res.scalars().all()
        if jobs:
            results["JOBS"] = [
                SearchResultItem(
                    id=str(j.id),
                    title=j.title,
                    subtitle=f"{j.department or 'Department'} • Status: {j.status.title() if j.status else 'Active'}",
                    category="JOBS",
                    url=f"/recruiter/jobs/{j.id}",
                    metadata={"status": j.status},
                )
                for j in jobs
            ]

        # 3. Recruitment Applications
        app_stmt = (
            select(JobApplication, Job, User)
            .join(Job, JobApplication.job_id == Job.id)
            .join(User, JobApplication.candidate_id == User.id)
            .where(
                or_(
                    User.full_name.ilike(pattern),
                    Job.title.ilike(pattern),
                    JobApplication.status.ilike(pattern),
                )
            )
            .order_by(desc(JobApplication.created_at))
            .limit(limit)
        )
        app_res = await self.db.execute(app_stmt)
        apps = app_res.all()
        if apps:
            results["APPLICATIONS"] = [
                SearchResultItem(
                    id=str(app.id),
                    title=f"Application: {cand.full_name}",
                    subtitle=f"{job.title} • {app.status.replace('_', ' ').title()}",
                    category="APPLICATIONS",
                    url="/hr/pipeline",
                    metadata={"status": app.status},
                )
                for app, job, cand in apps
            ]

        # 4. Audit Records
        try:
            audit_stmt = (
                select(AuditLog)
                .where(
                    or_(
                        AuditLog.action.ilike(pattern),
                        AuditLog.resource_type.ilike(pattern),
                        AuditLog.ip_address.ilike(pattern),
                    )
                )
                .order_by(desc(AuditLog.created_at))
                .limit(limit)
            )
            audit_res = await self.db.execute(audit_stmt)
            logs = audit_res.scalars().all()
            if logs:
                results["AUDIT_LOGS"] = [
                    SearchResultItem(
                        id=str(log.id),
                        title=f"Audit: {log.action.replace('_', ' ').title()}",
                        subtitle=f"Resource: {log.resource_type or 'General'} • {log.created_at.strftime('%Y-%m-%d %H:%M') if log.created_at else ''}",
                        category="AUDIT_LOGS",
                        url="/admin/audit-logs",
                        metadata={"action": log.action, "resource": log.resource_type},
                    )
                    for log in logs
                ]
        except Exception as e:
            logger.debug(f"Audit log search skipped: {e}")

    # ──────────────────────────────────────────────────────────────────────────
    # PLATFORM ADMIN GLOBAL SEARCH
    # ──────────────────────────────────────────────────────────────────────────
    async def _search_platform_admin(
        self,
        q: str,
        pattern: str,
        results: dict[str, list[SearchResultItem]],
        limit: int,
    ) -> None:
        # 1. Organizations
        try:
            org_stmt = (
                select(Organization)
                .where(
                    or_(
                        Organization.name.ilike(pattern),
                        Organization.slug.ilike(pattern),
                        Organization.official_email.ilike(pattern),
                        Organization.domain.ilike(pattern),
                    )
                )
                .limit(limit)
            )
            org_res = await self.db.execute(org_stmt)
            orgs = org_res.scalars().all()
            if orgs:
                results["ORGANIZATIONS"] = [
                    SearchResultItem(
                        id=str(o.id),
                        title=f"Organization: {o.name}",
                        subtitle=f"Domain: {o.domain or o.slug} • Status: {o.status.title() if o.status else 'Active'}",
                        category="ORGANIZATIONS",
                        url="/org/team",
                        metadata={"slug": o.slug, "status": o.status},
                    )
                    for o in orgs
                ]
        except Exception as e:
            logger.debug(f"Organization search skipped: {e}")

        # 2. Users (All platform users)
        user_stmt = (
            select(User)
            .where(
                or_(
                    User.full_name.ilike(pattern),
                    User.email.ilike(pattern),
                    User.account_status.ilike(pattern),
                )
            )
            .limit(limit)
        )
        user_res = await self.db.execute(user_stmt)
        users = user_res.scalars().all()
        if users:
            results["USERS"] = [
                SearchResultItem(
                    id=str(u.id),
                    title=f"User: {u.full_name}",
                    subtitle=f"{u.email} • Status: {u.account_status.title() if u.account_status else 'Active'}",
                    category="USERS",
                    url="/admin/users",
                    metadata={"email": u.email, "status": u.account_status},
                )
                for u in users
            ]

        # 3. Jobs (System-wide)
        job_stmt = (
            select(Job)
            .where(
                or_(
                    Job.title.ilike(pattern),
                    Job.company.ilike(pattern),
                    Job.department.ilike(pattern),
                )
            )
            .order_by(desc(Job.created_at))
            .limit(limit)
        )
        job_res = await self.db.execute(job_stmt)
        jobs = job_res.scalars().all()
        if jobs:
            results["JOBS"] = [
                SearchResultItem(
                    id=str(j.id),
                    title=f"Job: {j.title}",
                    subtitle=f"{j.company or 'HireCraft'} • Status: {j.status.title() if j.status else 'Active'}",
                    category="JOBS",
                    url=f"/recruiter/jobs/{j.id}",
                    metadata={"company": j.company, "status": j.status},
                )
                for j in jobs
            ]

        # 4. Audit Logs (System-wide)
        try:
            audit_stmt = (
                select(AuditLog)
                .where(
                    or_(
                        AuditLog.action.ilike(pattern),
                        AuditLog.resource_type.ilike(pattern),
                        AuditLog.ip_address.ilike(pattern),
                    )
                )
                .order_by(desc(AuditLog.created_at))
                .limit(limit)
            )
            audit_res = await self.db.execute(audit_stmt)
            logs = audit_res.scalars().all()
            if logs:
                results["AUDIT_LOGS"] = [
                    SearchResultItem(
                        id=str(log.id),
                        title=f"Audit: {log.action.replace('_', ' ').title()}",
                        subtitle=f"Resource: {log.resource_type or 'General'} • {log.ip_address or 'System'}",
                        category="AUDIT_LOGS",
                        url="/admin/audit-logs",
                        metadata={"action": log.action, "resource": log.resource_type},
                    )
                    for log in logs
                ]
        except Exception as e:
            logger.debug(f"Audit log search skipped: {e}")
