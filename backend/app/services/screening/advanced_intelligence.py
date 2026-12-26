"""Advanced AI Intelligence Service (reuses existing HireCraft AI engines).

Implements three genuinely additive, zero-fabrication capabilities without
duplicating existing screening, interview, or analytics modules:

1. ``analyze_job_description`` — deterministic JD quality checker flagging
   missing skills, duplicates, contradictory/unrealistic experience, vague
   wording, missing responsibilities, and potentially exclusionary terms.
2. ``rediscover_candidates`` — tenant-safe rediscovery of previously registered
   candidates who have not applied to a job yet, scored with the existing
   ``MatchingEngine``.
3. ``build_decision_report`` — source-attributed human decision-support report
   combining screening results, assessments, recruiter interviews, and HR
   interviews while surfacing missing evidence explicitly.
"""

from __future__ import annotations

import re
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ForbiddenError, NotFoundError
from app.domain.models import (
    AssessmentResult,
    CandidateAssessment,
    CandidateProfile,
    CandidateSkill,
    Interview,
    InterviewScorecard,
    Job,
    JobApplication,
    OrganizationMembership,
    Role,
    ScreeningResult,
    Skill,
    User,
    UserRole,
)
from app.repositories.membership import OrganizationMembershipRepository
from app.services.applications.application_lifecycle_service import (
    ORG_STAFF_ROLES,
    ApplicationLifecycleService,
)
from app.services.screening.matching_engine import MatchingEngine

_EXCLUSIONARY_PATTERNS: list[tuple[str, str, str]] = [
    (r"\brock\s*star\b", "rockstar", "Replace with specific technical competence (e.g. 'experienced engineer')."),
    (r"\bninja\b", "ninja", "Replace with role-specific skills rather than informal jargon."),
    (r"\bguru\b", "guru", "Replace with concrete domain expertise expectations."),
    (r"\byoung\s+and\s+energetic\b", "young and energetic", "Avoid age-coded phrasing; focus on role requirements."),
    (r"\bdigital\s+native\b", "digital native", "Avoid age-coded phrasing; specify required tools/technologies."),
    (r"\bmanpower\b", "manpower", "Use inclusive wording such as 'workforce' or 'team capacity'."),
    (r"\bnative\s+english\s+speaker\b", "native English speaker", "Specify required communication proficiency instead (e.g. 'fluent English communication')."),
    (r"\bhe/she\b|\bhis/her\b", "he/she or his/her", "Use gender-neutral pronouns such as 'they/their' or 'the candidate'."),
    (r"\bculture\s+fit\b", "culture fit", "Consider 'culture add' or concrete collaboration behaviors to reduce bias."),
]

_VAGUE_PATTERNS: list[tuple[str, str]] = [
    (r"\betc\.?\b", "Avoid 'etc.' in requirements; enumerate explicit expectations."),
    (r"\bsome\s+experience\b", "Specify concrete years or project scope instead of 'some experience'."),
    (r"\bvarious\s+duties\b", "List specific core responsibilities instead of 'various duties'."),
    (r"\bas\s+needed\b", "Clarify expected frequency or primary scope of duties."),
]

_RESPONSIBILITY_MARKERS = (
    "responsibilities",
    "you will",
    "what you'll do",
    "key duties",
    "day-to-day",
    "role overview",
)

_YEARS_RE = re.compile(r"(\d+)\s*\+?\s*(?:-\s*(\d+)\s*)?(?:years?|yrs?)", re.IGNORECASE)


def analyze_job_description(
    *,
    title: str,
    description: str,
    required_skills: list[str] | None = None,
    preferred_skills: list[str] | None = None,
    experience_required: str | None = None,
) -> dict[str, Any]:
    """Deterministically analyze a job description before publication."""
    title_clean = (title or "").strip()
    desc_clean = (description or "").strip()
    req_list = [str(s).strip() for s in (required_skills or []) if str(s).strip()]
    pref_list = [str(s).strip() for s in (preferred_skills or []) if str(s).strip()]
    exp_text = (experience_required or "").strip()
    combined = f"{title_clean}\n{desc_clean}\n{exp_text}".lower()

    issues: list[dict[str, str]] = []
    suggestions: list[str] = []
    strengths: list[str] = []
    deductions = 0

    def add_issue(category: str, severity: str, message: str, suggestion: str, penalty: int) -> None:
        nonlocal deductions
        issues.append({
            "category": category,
            "severity": severity,
            "message": message,
            "suggestion": suggestion,
        })
        suggestions.append(suggestion)
        deductions += penalty

    # 1. Missing required skills
    if not req_list:
        add_issue(
            "missing_skills",
            "high",
            "No required skills are listed.",
            "Add 3–8 core required skills so candidates and AI screening evaluate accurate requirements.",
            20,
        )
    else:
        strengths.append(f"Defines {len(req_list)} required skill(s).")

    # 2. Duplicate skills (within required, within preferred, or overlapping)
    seen: dict[str, str] = {}
    duplicates: list[str] = []
    for s in req_list + pref_list:
        key = s.lower()
        if key in seen:
            duplicates.append(s)
        else:
            seen[key] = s
    if duplicates:
        uniq_dups = list(dict.fromkeys(duplicates))
        add_issue(
            "duplicate_skills",
            "medium",
            f"Duplicate skill requirements found: {', '.join(uniq_dups)}.",
            "Remove duplicate entries or keep each skill in only one bucket (required or preferred).",
            min(15, 5 * len(uniq_dups)),
        )

    # 3. Missing/unclear responsibilities
    word_count = len(desc_clean.split())
    if word_count < 30:
        add_issue(
            "unclear_responsibilities",
            "high",
            f"Job description is very short ({word_count} words).",
            "Expand the description with role purpose, key responsibilities, and expected outcomes (aim for 80+ words).",
            20,
        )
    elif any(marker in desc_clean.lower() for marker in _RESPONSIBILITY_MARKERS):
        strengths.append("Includes explicit responsibilities framing.")
    else:
        add_issue(
            "unclear_responsibilities",
            "medium",
            "No clear responsibilities section detected.",
            "Add a dedicated 'Responsibilities' section using concise bullet points.",
            10,
        )

    # 4. Contradictory or unrealistic experience requirements
    years_found = [int(m.group(1)) for m in _YEARS_RE.finditer(f"{exp_text} {desc_clean}")]
    max_years = max(years_found) if years_found else None
    is_entry = any(tok in combined for tok in ("intern", "internship", "entry-level", "entry level", "fresher", "graduate"))
    is_junior = "junior" in title_clean.lower()
    is_senior = any(tok in title_clean.lower() for tok in ("senior", "staff", "principal", "lead"))

    if max_years is not None:
        if max_years > 15:
            add_issue(
                "unrealistic_experience",
                "high",
                f"Requires {max_years}+ years of experience, which may be unrealistic for most technologies.",
                "Verify whether the stated years of experience are genuinely required for the role.",
                15,
            )
        if (is_entry or is_junior) and max_years >= 5:
            add_issue(
                "contradictory_requirements",
                "high",
                f"Entry-level/junior title or wording conflicts with {max_years}+ years of required experience.",
                "Align the job title and experience expectation (e.g. 0–2 years for entry-level/junior roles).",
                15,
            )
        if is_senior and max_years <= 1:
            add_issue(
                "contradictory_requirements",
                "medium",
                f"Senior/lead title conflicts with only {max_years} year(s) of experience.",
                "Confirm whether the title should be mid-level or adjust the experience range.",
                10,
            )
        if not issues or all(i["category"] not in ("unrealistic_experience", "contradictory_requirements") for i in issues):
            strengths.append(f"Experience requirement ({max_years}+ yrs) aligns with role wording.")
    elif not exp_text:
        suggestions.append("Specify expected experience range (e.g. '2–4 years') to improve candidate self-filtering.")

    # 5. Ambiguous/vague wording
    vague_hits = []
    for pattern, tip in _VAGUE_PATTERNS:
        if re.search(pattern, desc_clean, re.IGNORECASE):
            vague_hits.append((pattern, tip))
    if vague_hits:
        add_issue(
            "ambiguous_wording",
            "low",
            f"Found {len(vague_hits)} potentially vague phrase(s) in the description.",
            vague_hits[0][1],
            min(10, 3 * len(vague_hits)),
        )

    # 6. Potentially exclusionary/biased language
    excl_hits = []
    for pattern, label, tip in _EXCLUSIONARY_PATTERNS:
        if re.search(pattern, combined, re.IGNORECASE):
            excl_hits.append((label, tip))
    if excl_hits:
        labels = ", ".join(h[0] for h in excl_hits)
        add_issue(
            "exclusionary_language",
            "medium",
            f"Potentially exclusionary or biased phrasing detected: {labels}.",
            excl_hits[0][1],
            min(15, 5 * len(excl_hits)),
        )
    else:
        strengths.append("No exclusionary buzzwords detected by rule-based check.")

    score = max(0, min(100, 100 - deductions))
    return {
        "quality_score": score,
        "issue_count": len(issues),
        "duplicate_skills": list(dict.fromkeys(duplicates)),
        "issues": issues,
        "suggestions": list(dict.fromkeys(suggestions)),
        "strengths": strengths,
        "methodology": "deterministic_rule_based_jd_analyzer",
        "human_review_required": True,
    }


class AdvancedIntelligenceService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.membership_repo = OrganizationMembershipRepository(session)
        self.lifecycle = ApplicationLifecycleService(session)

    async def _authorize_job_staff(self, job_id: uuid.UUID, actor: User) -> Job:
        job = await self.session.get(Job, job_id)
        if not job:
            raise NotFoundError("Job not found")

        user_roles = {ur.role.name for ur in (actor.roles or [])}
        if "super_admin" in user_roles or job.recruiter_id == actor.id:
            return job

        if job.organization_id:
            membership = await self.membership_repo.get_active_membership(actor.id, job.organization_id)
            if membership and membership.role in ORG_STAFF_ROLES:
                return job

        raise ForbiddenError("You do not have permission to access this job")

    async def rediscover_candidates(
        self,
        job_id: uuid.UUID,
        actor: User,
        limit: int = 15,
    ) -> dict[str, Any]:
        """Find previously registered candidates matching a job without duplicates.

        Strictly excludes:
        - Candidates who already applied to this job.
        - Staff-only accounts belonging to other organizations.
        """
        job = await self._authorize_job_staff(job_id, actor)
        limit = max(1, min(limit, 50))

        # Candidates who already applied to this job
        applied_ids = set((await self.session.execute(
            select(JobApplication.candidate_id).where(JobApplication.job_id == job_id)
        )).scalars().all())

        # Users who have an active candidate role and active account
        cand_rows = (await self.session.execute(
            select(User, CandidateProfile)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .outerjoin(CandidateProfile, CandidateProfile.user_id == User.id)
            .where(Role.name == "candidate", User.is_active.is_(True))
        )).all()

        # Staff belonging to other organizations (do not surface restricted cross-org staff)
        other_org_staff: set[uuid.UUID] = set()
        if job.organization_id:
            other_org_staff = set((await self.session.execute(
                select(OrganizationMembership.user_id).where(
                    OrganizationMembership.organization_id != job.organization_id,
                    OrganizationMembership.role.in_(ORG_STAFF_ROLES),
                )
            )).scalars().all())

        seen_candidates: set[uuid.UUID] = set()
        eligible_pairs: list[tuple[User, CandidateProfile | None]] = []
        for user, profile in cand_rows:
            if user.id in seen_candidates or user.id in applied_ids or user.id in other_org_staff:
                continue
            seen_candidates.add(user.id)
            eligible_pairs.append((user, profile))

        profile_ids = [p.id for _, p in eligible_pairs if p is not None]
        skills_by_profile: dict[uuid.UUID, list[str]] = {}
        if profile_ids:
            skill_rows = (await self.session.execute(
                select(CandidateSkill.profile_id, Skill.name)
                .join(Skill, Skill.id == CandidateSkill.skill_id)
                .where(CandidateSkill.profile_id.in_(profile_ids))
            )).all()
            for pid, sname in skill_rows:
                skills_by_profile.setdefault(pid, []).append(str(sname))

        req_skills = [str(s) for s in (job.required_skills or []) if str(s).strip()]
        pref_skills = [str(s) for s in (job.preferred_skills or []) if str(s).strip()]

        matches: list[dict[str, Any]] = []
        for user, profile in eligible_pairs:
            cand_skills = skills_by_profile.get(profile.id, []) if profile else []
            if not cand_skills:
                continue
            detailed = MatchingEngine.calculate_skill_match_detailed(
                cand_skills, req_skills, pref_skills,
            )
            score = int(round(float(detailed.get("score", 0))))
            matched_req = list(detailed.get("matched_required") or [])
            matched_pref = list(detailed.get("matched_preferred") or [])
            missing_req = list(detailed.get("missing_required") or [])
            if score <= 0 and not matched_req and not matched_pref:
                continue

            reasons: list[str] = []
            if matched_req:
                reasons.append(f"Matches {len(matched_req)}/{len(req_skills)} required skill(s): {', '.join(matched_req[:5])}")
            if matched_pref:
                reasons.append(f"Matches preferred skill(s): {', '.join(matched_pref[:3])}")
            if detailed.get("transferable"):
                reasons.append(f"Has {len(detailed['transferable'])} transferable related skill(s).")

            matches.append({
                "candidate_id": str(user.id),
                "full_name": user.full_name,
                "headline": profile.current_role if profile else None,
                "location": profile.location if profile else None,
                "total_experience_years": float(getattr(profile, "years_of_experience", 0) or 0) if profile else None,
                "match_score": score,
                "matched_required_skills": matched_req,
                "matched_preferred_skills": matched_pref,
                "missing_required_skills": missing_req,
                "reasons": reasons,
            })

        matches.sort(key=lambda m: (m["match_score"], len(m["matched_required_skills"])), reverse=True)
        return {
            "job_id": str(job.id),
            "job_title": job.title,
            "total_evaluated": len(eligible_pairs),
            "matches_found": len(matches),
            "candidates": matches[:limit],
            "methodology": "MatchingEngine.calculate_skill_match_detailed (verified profile skills only)",
            "privacy_note": "Excludes already-applied candidates and staff accounts restricted to other organizations.",
        }

    async def build_decision_report(
        self,
        application_id: uuid.UUID,
        actor: User,
    ) -> dict[str, Any]:
        """Build a source-attributed human decision-support report for one application."""
        app, job = await self.lifecycle.authorize_staff_access(application_id, actor)

        candidate = await self.session.get(User, app.candidate_id)

        # 1. Resume screening record
        screening = (await self.session.execute(
            select(ScreeningResult).where(ScreeningResult.application_id == application_id)
        )).scalar_one_or_none()
        if screening is None:
            screening = (await self.session.execute(
                select(ScreeningResult).where(
                    ScreeningResult.job_id == job.id,
                    ScreeningResult.candidate_id == app.candidate_id,
                )
            )).scalar_one_or_none()

        # 2. Assessments linked to this application or candidate+job
        attempts = (await self.session.execute(
            select(CandidateAssessment).where(
                CandidateAssessment.application_id == application_id
            ).order_by(CandidateAssessment.created_at.desc())
        )).scalars().all()
        attempt_ids = [a.id for a in attempts]
        results_by_attempt: dict[uuid.UUID, AssessmentResult] = {}
        if attempt_ids:
            ar_rows = (await self.session.execute(
                select(AssessmentResult).where(AssessmentResult.attempt_id.in_(attempt_ids))
            )).scalars().all()
            results_by_attempt = {ar.attempt_id: ar for ar in ar_rows}

        # 3. Interviews (recruiter & HR stages) + scorecards
        interviews = (await self.session.execute(
            select(Interview).where(Interview.application_id == application_id)
            .order_by(Interview.created_at.asc())
        )).scalars().all()
        iv_ids = [iv.id for iv in interviews]
        scorecards_by_iv: dict[uuid.UUID, InterviewScorecard] = {}
        if iv_ids:
            sc_rows = (await self.session.execute(
                select(InterviewScorecard).where(InterviewScorecard.interview_id.in_(iv_ids))
            )).scalars().all()
            scorecards_by_iv = {sc.interview_id: sc for sc in sc_rows}

        missing_evidence: list[str] = []
        strengths: list[dict[str, str]] = []
        development_areas: list[dict[str, str]] = []
        sources: list[dict[str, Any]] = []

        # Screening section
        screening_section: dict[str, Any] | None = None
        if screening:
            matched = list(screening.matched_skills or [])
            missing = list(screening.missing_required_skills or [])
            screening_section = {
                "overall_match_score": screening.overall_match_score,
                "skills_match_score": screening.skill_match_score,
                "experience_match_score": screening.experience_match_score,
                "education_match_score": screening.education_match_score,
                "matched_skills": matched,
                "missing_required_skills": missing,
                "recommendation": screening.recommendation,
                "source_id": str(screening.id),
            }
            sources.append({
                "source_type": "screening_result",
                "source_id": str(screening.id),
                "summary": f"Screening overall match score: {screening.overall_match_score}/100",
            })
            if matched:
                strengths.append({
                    "point": f"Matched {len(matched)} skill(s): {', '.join(str(s) for s in matched[:6])}",
                    "source": f"screening_result:{screening.id}",
                })
            if missing:
                development_areas.append({
                    "point": f"Missing required skill(s): {', '.join(str(s) for s in missing[:6])}",
                    "source": f"screening_result:{screening.id}",
                })
        else:
            missing_evidence.append("No resume screening result recorded for this application.")

        # Assessments section
        assessment_items: list[dict[str, Any]] = []
        completed_assessments = 0
        for att in attempts:
            res = results_by_attempt.get(att.id)
            if res:
                completed_assessments += 1
                sources.append({
                    "source_type": "assessment_result",
                    "source_id": str(res.id),
                    "summary": f"Assessment score: {res.overall_score}/100 ({res.readiness_level})",
                })
                if res.strong_skills:
                    strengths.append({
                        "point": f"Strong assessment skills: {', '.join(str(s) for s in res.strong_skills[:5])}",
                        "source": f"assessment_result:{res.id}",
                    })
                if res.weak_skills:
                    development_areas.append({
                        "point": f"Assessment focus areas: {', '.join(str(s) for s in res.weak_skills[:5])}",
                        "source": f"assessment_result:{res.id}",
                    })
            assessment_items.append({
                "attempt_id": str(att.id),
                "status": att.status,
                "attempt_number": att.attempt_number,
                "submitted_at": att.submitted_at.isoformat() if att.submitted_at else None,
                "overall_score": res.overall_score if res else None,
                "accuracy": res.accuracy if res else None,
                "readiness_level": res.readiness_level if res else None,
                "recommendation": res.recommendation if res else None,
            })
        if completed_assessments == 0:
            missing_evidence.append("No completed technical assessment result recorded.")

        # Interviews section (recruiter & HR separated)
        recruiter_interviews: list[dict[str, Any]] = []
        hr_interviews: list[dict[str, Any]] = []
        has_recruiter_feedback = False
        has_hr_feedback = False

        for iv in interviews:
            sc = scorecards_by_iv.get(iv.id)
            entry = {
                "interview_id": str(iv.id),
                "stage": iv.stage,
                "status": iv.status,
                "scheduled_at": iv.scheduled_at.isoformat() if iv.scheduled_at else None,
                "completed_at": iv.completed_at.isoformat() if iv.completed_at else None,
                "scorecard": (
                    {
                        "scorecard_id": str(sc.id),
                        "overall_score": sc.overall_score,
                        "technical_skills": sc.technical_skills,
                        "communication": sc.communication,
                        "problem_solving": sc.problem_solving,
                        "recommendation": sc.recommendation,
                        "notes_present": bool(sc.recruiter_notes),
                    }
                    if sc
                    else None
                ),
            }
            if sc:
                sources.append({
                    "source_type": f"interview_scorecard_{iv.stage}",
                    "source_id": str(sc.id),
                    "summary": f"{iv.stage.upper()} interview scorecard: {sc.overall_score}/100 ({sc.recommendation})",
                })
                if iv.stage == "hr":
                    has_hr_feedback = True
                else:
                    has_recruiter_feedback = True
            if iv.stage == "hr":
                hr_interviews.append(entry)
            else:
                recruiter_interviews.append(entry)

        if not has_recruiter_feedback:
            missing_evidence.append("No recruiter interview scorecard/feedback recorded.")
        if not has_hr_feedback:
            missing_evidence.append("No HR interview scorecard/feedback recorded.")

        return {
            "application_id": str(app.id),
            "job_id": str(job.id),
            "job_title": job.title,
            "candidate_id": str(app.candidate_id),
            "candidate_name": candidate.full_name if candidate else None,
            "current_status": app.status,
            "screening": screening_section,
            "assessments": assessment_items,
            "recruiter_interviews": recruiter_interviews,
            "hr_interviews": hr_interviews,
            "strengths": strengths,
            "development_areas": development_areas,
            "missing_evidence": missing_evidence,
            "sources": sources,
            "human_decision_required": True,
            "disclaimer": (
                "This report aggregates recorded evidence for human decision-support only. "
                "It does not automatically hire, reject, or infer traits not present in stored records."
            ),
        }
