import re
import uuid
from datetime import date, datetime
from typing import Any
from dateutil import parser as dateparser

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.domain.enums import Proficiency, SkillCategory, SkillProficiency
from app.domain.intelligence_schemas import (
    CandidateIntelligence,
    RecommendationItem,
    ResumeCompareResponse,
    ResumeVersionResponse,
    SkillAnalysisData,
    SkillSummaryItem,
    SyncActionRequest,
    SyncActionResult,
    SyncDiffItem,
    SyncDiffResponse,
)
from app.domain.models import (
    CandidateProfile,
    CandidateSkill,
    Certification,
    Education,
    Experience,
    Job,
    JobApplication,
    Language,
    Project,
    Resume,
    Skill,
    User,
)
from app.repositories.candidate.certification import CertificationRepository
from app.repositories.candidate.education import EducationRepository
from app.repositories.candidate.experience import ExperienceRepository
from app.repositories.candidate.language import LanguageRepository
from app.repositories.candidate.profile import CandidateProfileRepository
from app.repositories.candidate.project import ProjectRepository
from app.repositories.candidate.resume import ParsedResumeDataRepository, ResumeRepository
from app.repositories.candidate.skill import CandidateSkillRepository, SkillRepository

logger = __import__("logging").getLogger(__name__)

DEGREE_ORDER = {
    "high school": 1,
    "ged": 1,
    "associate": 2,
    "associate degree": 2,
    "bachelor": 3,
    "bachelor's": 3,
    "bachelor of": 3,
    "b.tech": 3,
    "b.e.": 3,
    "b.sc": 3,
    "b.com": 3,
    "master": 4,
    "master's": 4,
    "master of": 4,
    "m.tech": 4,
    "m.e.": 4,
    "m.sc": 4,
    "mba": 4,
    "phd": 5,
    "ph.d": 5,
    "doctorate": 5,
    "doctor of": 5,
}


def parse_date_safe(val: Any) -> date | None:
    if not val:
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    if not isinstance(val, str):
        return None

    s = val.strip()
    if s.lower() in ("present", "current", "now", "ongoing", "none", "null", ""):
        return None

    formats = [
        "%Y-%m-%d",
        "%Y-%m",
        "%Y",
        "%B %Y",
        "%b %Y",
        "%m/%Y",
        "%m/%d/%Y",
        "%d/%m/%Y",
        "%b-%Y",
        "%B-%Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue

    try:
        dt = dateparser.parse(s, fuzzy=True)
        if dt:
            return dt.date()
    except Exception:
        pass

    m = re.search(r"\b(19\d\d|20\d\d)\b", s)
    if m:
        try:
            return date(int(m.group(1)), 1, 1)
        except Exception:
            pass
    return None


class CandidateIntelligenceService:
    def __init__(
        self,
        profile_repo: CandidateProfileRepository,
        education_repo: EducationRepository,
        experience_repo: ExperienceRepository,
        candidate_skill_repo: CandidateSkillRepository,
        skill_repo: SkillRepository,
        project_repo: ProjectRepository,
        certification_repo: CertificationRepository,
        language_repo: LanguageRepository,
        resume_repo: ResumeRepository,
        parsed_repo: ParsedResumeDataRepository,
    ) -> None:
        self._profile_repo = profile_repo
        self._education_repo = education_repo
        self._experience_repo = experience_repo
        self._candidate_skill_repo = candidate_skill_repo
        self._skill_repo = skill_repo
        self._project_repo = project_repo
        self._certification_repo = certification_repo
        self._language_repo = language_repo
        self._resume_repo = resume_repo
        self._parsed_repo = parsed_repo
        self._session: AsyncSession = profile_repo._session

    async def get_intelligence(self, user_id: uuid.UUID) -> CandidateIntelligence:
        profile = await self._profile_repo.get_by_user_id(user_id)
        if not profile:
            raise NotFoundError(detail="Profile not found")

        education = await self._education_repo.list_by_profile(profile.id)
        experience = await self._experience_repo.list_by_profile(profile.id)
        candidate_skills = await self._candidate_skill_repo.list_by_profile(profile.id)
        projects = await self._project_repo.list_by_profile(profile.id)
        certifications = await self._certification_repo.list_by_profile(profile.id)
        languages = await self._language_repo.list_by_profile(profile.id)

        total_exp_years, total_exp_months = self._compute_total_experience(experience)
        highest_qual, edu_level, highest_inst, highest_grad_year = self._compute_highest_qualification(education)

        recent_role = experience[0].job_title if experience else profile.current_role
        recent_company = experience[0].company if experience else None
        featured_project = projects[0].title if projects else None
        featured_certification = certifications[0].name if certifications else None

        skill_summary: list[SkillSummaryItem] = []
        skills_by_category: dict[str, list[str]] = {}
        for cs in candidate_skills:
            if cs.skill:
                item = SkillSummaryItem(
                    name=cs.skill.name,
                    category=cs.skill.category.value if hasattr(cs.skill.category, "value") else str(cs.skill.category),
                    proficiency=cs.proficiency.value if hasattr(cs.proficiency, "value") else str(cs.proficiency),
                    years=cs.years_of_experience,
                )
                skill_summary.append(item)
                cat = item.category
                if cat not in skills_by_category:
                    skills_by_category[cat] = []
                skills_by_category[cat].append(cs.skill.name)

        project_count = len(projects)
        certification_count = len(certifications)
        language_count = len(languages)

        profile_strength, strength_category, strength_breakdown = self._compute_profile_strength_enhanced(
            profile=profile,
            education_count=len(education),
            experience_count=len(experience),
            skill_count=len(candidate_skills),
            project_count=project_count,
            certification_count=certification_count,
            language_count=language_count,
        )

        missing_sections = self._get_missing_sections(
            profile=profile,
            education_count=len(education),
            experience_count=len(experience),
            skill_count=len(candidate_skills),
            project_count=project_count,
            certification_count=certification_count,
            language_count=language_count,
        )

        recommendations = self._generate_recommendations(missing_sections, profile_strength)

        detailed_recommendations = self._generate_detailed_recommendations(
            profile=profile,
            education=education,
            experience=experience,
            candidate_skills=candidate_skills,
            projects=projects,
            certifications=certifications,
            languages=languages,
            strength=profile_strength,
        )

        key_insights = self._generate_key_insights(
            profile=profile,
            experience=experience,
            total_exp_years=total_exp_years,
            total_exp_months=total_exp_months,
            highest_qual=highest_qual,
            institution=highest_inst,
            grad_year=highest_grad_year,
            candidate_skills=candidate_skills,
            skills_by_category=skills_by_category,
            project_count=project_count,
            certification_count=certification_count,
            profile_strength=profile_strength,
            strength_category=strength_category,
            missing_sections=missing_sections,
        )

        skill_analysis = await self._compute_skill_analysis(
            user_id=user_id,
            candidate_skills=candidate_skills,
        )

        return CandidateIntelligence(
            profile_id=profile.id,
            total_experience_years=total_exp_years,
            total_experience_months=total_exp_months,
            highest_qualification=highest_qual,
            education_level=edu_level,
            skill_summary=skill_summary,
            skills_by_category=skills_by_category,
            project_count=project_count,
            certification_count=certification_count,
            language_count=language_count,
            profile_strength=profile_strength,
            missing_sections=missing_sections,
            recommendations=recommendations,
            highest_qualification_institution=highest_inst,
            highest_qualification_year=highest_grad_year,
            current_or_recent_role=recent_role,
            recent_company=recent_company,
            featured_project=featured_project,
            featured_certification=featured_certification,
            profile_strength_category=strength_category,
            profile_strength_breakdown=strength_breakdown,
            key_insights=key_insights,
            detailed_recommendations=detailed_recommendations,
            skill_analysis=skill_analysis,
            updated_at=datetime.utcnow(),
        )

    def _compute_total_experience(self, experience: list) -> tuple[float, int]:
        total_days = 0
        for exp in experience:
            start = exp.start_date
            end = exp.end_date or date.today()
            if start and end:
                delta = (end - start).days
                total_days += max(delta, 0)
        years = round(total_days / 365.0, 1)
        months = int(total_days / 30.0)
        return years, months

    def _compute_highest_qualification(self, education: list) -> tuple[str | None, str, str | None, int | None]:
        if not education:
            return None, "not_specified", None, None

        highest_level = 0
        highest_edu = None

        for edu in education:
            degree_lower = (edu.degree or "").lower()
            for key, level in DEGREE_ORDER.items():
                if key in degree_lower:
                    if level > highest_level:
                        highest_level = level
                        highest_edu = edu
                    break

        if not highest_edu and education:
            highest_edu = education[0]

        level_map = {0: "not_specified", 1: "high_school", 2: "associate", 3: "bachelor", 4: "master", 5: "doctorate"}
        edu_level = level_map.get(highest_level, "not_specified")
        institution = getattr(highest_edu, "institution", None)
        grad_year = None
        if highest_edu and getattr(highest_edu, "end_date", None):
            end_val = highest_edu.end_date
            if hasattr(end_val, "year"):
                grad_year = end_val.year

        return (highest_edu.degree if highest_edu else None, edu_level, institution, grad_year)

    def _compute_profile_strength_enhanced(
        self,
        profile: CandidateProfile,
        education_count: int,
        experience_count: int,
        skill_count: int,
        project_count: int,
        certification_count: int,
        language_count: int,
    ) -> tuple[int, str, dict[str, int]]:
        breakdown: dict[str, int] = {
            "personal_info": 0,
            "experience": 0,
            "education": 0,
            "skills": 0,
            "projects": 0,
            "certifications": 0,
            "languages": 0,
            "social_links": 0,
        }

        # Personal Info (max 20)
        p_score = 0
        if profile.phone:
            p_score += 5
        if profile.location:
            p_score += 5
        if profile.bio:
            p_score += 5
        if profile.current_role:
            p_score += 5
        breakdown["personal_info"] = p_score

        # Experience (max 20)
        if experience_count >= 2:
            breakdown["experience"] = 20
        elif experience_count == 1:
            breakdown["experience"] = 15

        # Education (max 15)
        if education_count >= 2:
            breakdown["education"] = 15
        elif education_count == 1:
            breakdown["education"] = 10

        # Skills (max 15)
        if skill_count >= 5:
            breakdown["skills"] = 15
        elif skill_count >= 3:
            breakdown["skills"] = 10
        elif skill_count > 0:
            breakdown["skills"] = 5

        # Projects (max 10)
        if project_count >= 2:
            breakdown["projects"] = 10
        elif project_count == 1:
            breakdown["projects"] = 7

        # Certifications (max 10)
        if certification_count >= 1:
            breakdown["certifications"] = 10

        # Languages (max 5)
        if language_count >= 1:
            breakdown["languages"] = 5

        # Social Links (max 5)
        if profile.linkedin_url or profile.github_url or profile.portfolio_url:
            breakdown["social_links"] = 5

        total = sum(breakdown.values())
        score = min(max(total, 0), 100)

        if score >= 90:
            category = "Excellent"
        elif score >= 70:
            category = "Good"
        elif score >= 40:
            category = "Moderate"
        else:
            category = "Low"

        return score, category, breakdown

    def _generate_key_insights(
        self,
        profile: CandidateProfile,
        experience: list,
        total_exp_years: float,
        total_exp_months: int,
        highest_qual: str | None,
        institution: str | None,
        grad_year: int | None,
        candidate_skills: list,
        skills_by_category: dict[str, list[str]],
        project_count: int,
        certification_count: int,
        profile_strength: int,
        strength_category: str,
        missing_sections: list[str],
    ) -> list[str]:
        insights: list[str] = []

        # 1. Experience
        if total_exp_years > 0:
            recent_job = experience[0].job_title if experience else "Professional"
            recent_co = f" at {experience[0].company}" if experience and getattr(experience[0], "company", None) else ""
            insights.append(
                f"Documented experience of {total_exp_years} yrs ({total_exp_months} months) featuring roles such as {recent_job}{recent_co}."
            )
        elif profile.current_role:
            insights.append(f"Positioning for career opportunities in {profile.current_role}.")
        else:
            insights.append("Early-stage career profile ready for foundational role matching.")

        # 2. Skills
        if candidate_skills:
            top_cat = max(skills_by_category.items(), key=lambda x: len(x[1]))[0] if skills_by_category else "Technical"
            insights.append(
                f"Verified skill set includes {len(candidate_skills)} recognized competencies, with strongest density in {top_cat.replace('_', ' ').title()}."
            )

        # 3. Education
        if highest_qual:
            inst_txt = f" from {institution}" if institution else ""
            yr_txt = f" (Graduated {grad_year})" if grad_year else ""
            insights.append(f"Academic foundation anchored by {highest_qual}{inst_txt}{yr_txt}.")

        # 4. Projects & Certs
        if project_count > 0 or certification_count > 0:
            insights.append(
                f"Profile demonstrates practical capability with {project_count} showcase project(s) and {certification_count} professional credential(s)."
            )

        # 5. Profile & Visibility
        if profile_strength >= 80:
            insights.append(
                f"Overall profile strength is {strength_category} ({profile_strength}%), making your profile prominent in automated recruiter candidate sourcing."
            )
        else:
            missing_txt = ", ".join(m.replace("_", " ") for m in missing_sections[:3])
            insights.append(
                f"Profile completeness is {strength_category} ({profile_strength}%). Completing {missing_txt} will substantially elevate your AI job match ranking."
            )

        return insights

    def _generate_detailed_recommendations(
        self,
        profile: CandidateProfile,
        education: list,
        experience: list,
        candidate_skills: list,
        projects: list,
        certifications: list,
        languages: list,
        strength: int,
    ) -> list[RecommendationItem]:
        recs: list[RecommendationItem] = []

        # Profile Improvements
        if not profile.bio:
            recs.append(
                RecommendationItem(
                    title="Add Professional Summary",
                    explanation="A 2-3 sentence overview of your technical focus and career highlights significantly improves recruiter discovery.",
                    priority="High",
                    action_label="Add Summary",
                    action_path="/candidate/profile",
                    category="profile",
                )
            )
        if len(candidate_skills) < 5:
            recs.append(
                RecommendationItem(
                    title="Add Technical Skills",
                    explanation="Enrich your profile with at least 5-8 verified skills to pass automated ATS screening filters.",
                    priority="High",
                    action_label="Add Skills",
                    action_path="/candidate/skills",
                    category="profile",
                )
            )
        if len(experience) == 0:
            recs.append(
                RecommendationItem(
                    title="Add Work Experience",
                    explanation="Document past roles, internships, or freelance engagements detailing key deliverables.",
                    priority="High",
                    action_label="Add Experience",
                    action_path="/candidate/experience",
                    category="profile",
                )
            )
        if len(education) == 0:
            recs.append(
                RecommendationItem(
                    title="Add Education Details",
                    explanation="Specify your degree, university or college, and completion year to fulfill corporate baseline requirements.",
                    priority="High",
                    action_label="Add Education",
                    action_path="/candidate/education",
                    category="profile",
                )
            )
        if len(projects) == 0:
            recs.append(
                RecommendationItem(
                    title="Add Practical Projects",
                    explanation="Highlight 1-2 major software, data, or engineering projects with live demo or code links.",
                    priority="Medium",
                    action_label="Add Projects",
                    action_path="/candidate/projects",
                    category="profile",
                )
            )
        if len(certifications) == 0:
            recs.append(
                RecommendationItem(
                    title="Add Verified Certifications",
                    explanation="Industry certifications (AWS, GCP, Scrum, Kubernetes, etc.) validate technical authority.",
                    priority="Medium",
                    action_label="Add Certifications",
                    action_path="/candidate/certifications",
                    category="profile",
                )
            )
        if not (profile.linkedin_url or profile.github_url or profile.portfolio_url):
            recs.append(
                RecommendationItem(
                    title="Connect Professional Links",
                    explanation="Add your LinkedIn, GitHub, or portfolio website to provide immediate credibility to hiring teams.",
                    priority="Medium",
                    action_label="Link Profiles",
                    action_path="/candidate/profile",
                    category="profile",
                )
            )

        # Career Improvements
        recs.append(
            RecommendationItem(
                title="Explore Skill Gap Analysis",
                explanation="Compare your skill profile against top trending industry roles to discover exactly which skills to learn next.",
                priority="High",
                action_label="View Skill Gaps",
                action_path="/candidate/skill2job",
                category="career",
            )
        )
        recs.append(
            RecommendationItem(
                title="Practice Mock Interview Questions",
                explanation="Simulate technical interview rounds with AI coaching to boost speaking confidence and problem-solving readiness.",
                priority="Medium",
                action_label="Start Mock Interview",
                action_path="/candidate/mock-interview",
                category="career",
            )
        )
        recs.append(
            RecommendationItem(
                title="Synchronize Resume with Profile",
                explanation="Ensure your active uploaded resumes contain the exact terminology extracted in this intelligence report.",
                priority="Medium",
                action_label="Manage Resumes",
                action_path="/candidate/resumes",
                category="career",
            )
        )

        return recs

    async def _compute_skill_analysis(
        self,
        user_id: uuid.UUID,
        candidate_skills: list,
    ) -> SkillAnalysisData:
        cand_skill_names = [cs.skill.name for cs in candidate_skills if cs.skill]
        cand_skill_lower = {s.lower(): s for s in cand_skill_names}

        tech_skills: list[str] = []
        soft_skills: list[str] = []
        for cs in candidate_skills:
            if cs.skill:
                cat = (cs.skill.category.value if hasattr(cs.skill.category, "value") else str(cs.skill.category)).lower()
                if "soft" in cat or "interpersonal" in cat:
                    soft_skills.append(cs.skill.name)
                else:
                    tech_skills.append(cs.skill.name)

        # Check applied job for comparison
        app_stmt = (
            select(JobApplication, Job)
            .join(Job, Job.id == JobApplication.job_id)
            .where(JobApplication.candidate_id == user_id)
            .order_by(JobApplication.created_at.desc())
            .limit(1)
        )
        app_res = (await self._session.execute(app_stmt)).first()

        if app_res:
            _, ref_job = app_res
            required = ref_job.required_skills or []
            matched: list[str] = []
            partial: list[str] = []
            missing: list[str] = []

            for r in required:
                r_lower = r.strip().lower()
                if r_lower in cand_skill_lower:
                    matched.append(cand_skill_lower[r_lower])
                elif any(r_lower in c or c in r_lower for c in cand_skill_lower):
                    cand_match = next(cand_skill_lower[c] for c in cand_skill_lower if r_lower in c or c in r_lower)
                    partial.append(f"{cand_match} (~{r})")
                else:
                    missing.append(r)

            total_req = len(required)
            match_pct = round(((len(matched) + len(partial) * 0.5) / max(total_req, 1)) * 100) if total_req > 0 else 100

            return SkillAnalysisData(
                total_skills=len(cand_skill_names),
                matched_skills=matched,
                partial_skills=partial,
                missing_skills=missing,
                technical_skills=tech_skills,
                soft_skills=soft_skills,
                reference_job_title=ref_job.title,
                reference_company=ref_job.company,
                match_percentage=min(match_pct, 100),
                explanation=f"Benchmarked against your target application for {ref_job.title} at {ref_job.company} ({len(matched)} of {total_req} required skills matched).",
            )

        # Fallback to published job or inventory
        job_stmt = select(Job).where(Job.status == "published").order_by(Job.created_at.desc()).limit(1)
        latest_job = (await self._session.execute(job_stmt)).scalars().first()

        if latest_job and latest_job.required_skills:
            required = latest_job.required_skills
            matched = [cand_skill_lower[r.lower()] for r in required if r.lower() in cand_skill_lower]
            missing = [r for r in required if r.lower() not in cand_skill_lower]
            total_req = len(required)
            match_pct = round((len(matched) / max(total_req, 1)) * 100) if total_req > 0 else 0

            return SkillAnalysisData(
                total_skills=len(cand_skill_names),
                matched_skills=matched,
                partial_skills=[],
                missing_skills=missing,
                technical_skills=tech_skills,
                soft_skills=soft_skills,
                reference_job_title=latest_job.title,
                reference_company=latest_job.company,
                match_percentage=match_pct,
                explanation=f"Benchmarked against open marketplace opening: {latest_job.title} at {latest_job.company}.",
            )

        return SkillAnalysisData(
            total_skills=len(cand_skill_names),
            matched_skills=cand_skill_names[:6],
            partial_skills=[],
            missing_skills=[],
            technical_skills=tech_skills,
            soft_skills=soft_skills,
            reference_job_title=None,
            reference_company=None,
            match_percentage=100 if cand_skill_names else 0,
            explanation="Extracted from your active profile and resumes. Explore Skill2Job to test compatibility against custom target roles.",
        )

    def _compute_profile_strength(
        self,
        profile: CandidateProfile,
        education_count: int,
        experience_count: int,
        skill_count: int,
        project_count: int,
        certification_count: int,
    ) -> int:
        score, _, _ = self._compute_profile_strength_enhanced(
            profile=profile,
            education_count=education_count,
            experience_count=experience_count,
            skill_count=skill_count,
            project_count=project_count,
            certification_count=certification_count,
            language_count=0,
        )
        return score

    def _get_missing_sections(
        self,
        profile: CandidateProfile,
        education_count: int,
        experience_count: int,
        skill_count: int,
        project_count: int,
        certification_count: int,
        language_count: int,
    ) -> list[str]:
        missing: list[str] = []
        if not profile.phone:
            missing.append("phone")
        if not profile.location:
            missing.append("location")
        if not profile.bio:
            missing.append("bio")
        if not profile.current_role:
            missing.append("current_role")
        if not (profile.linkedin_url or profile.github_url or profile.portfolio_url):
            missing.append("social_links")
        if education_count == 0:
            missing.append("education")
        if experience_count == 0:
            missing.append("experience")
        if skill_count == 0:
            missing.append("skills")
        if project_count == 0:
            missing.append("projects")
        if certification_count == 0:
            missing.append("certifications")
        if language_count == 0:
            missing.append("languages")
        return missing

    def _generate_recommendations(self, missing_sections: list[str], strength: int) -> list[str]:
        recs: list[str] = []
        section_labels = {
            "phone": "Add your phone number",
            "location": "Add your location",
            "bio": "Write a professional summary",
            "current_role": "Specify your current role",
            "social_links": "Add LinkedIn, GitHub, or portfolio links",
            "education": "Add your education details",
            "experience": "Add your work experience",
            "skills": "Add your skills",
            "projects": "Add your projects",
            "certifications": "Add your certifications",
            "languages": "Add your languages",
        }
        for section in missing_sections:
            if section in section_labels:
                recs.append(section_labels[section])

        if strength < 40:
            recs.append("Complete your profile to improve visibility to recruiters")
        elif strength < 70:
            recs.append("Your profile is getting stronger — keep adding more details")
        if not recs:
            recs.append("Your profile is complete! Keep it updated")

        return recs

    async def get_sync_diff(self, resume_id: uuid.UUID, user_id: uuid.UUID) -> SyncDiffResponse | None:
        resume = await self._resume_repo.get_by_user(resume_id, user_id)
        if not resume:
            return None

        parsed = await self._parsed_repo.get_by_resume(resume_id)
        if not parsed:
            return None

        profile = await self._profile_repo.get_by_user_id(user_id)
        if not profile:
            return None

        education = await self._education_repo.list_by_profile(profile.id)
        experience = await self._experience_repo.list_by_profile(profile.id)
        candidate_skills = await self._candidate_skill_repo.list_by_profile(profile.id)
        projects = await self._project_repo.list_by_profile(profile.id)
        certifications = await self._certification_repo.list_by_profile(profile.id)
        languages = await self._language_repo.list_by_profile(profile.id)

        result = SyncDiffResponse(resume_id=resume_id)

        pi = parsed.personal_info or {}
        user_email = None
        if hasattr(profile, "user") and profile.user:
            user_email = profile.user.email
        else:
            user_res = (await self._session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
            if user_res:
                user_email = user_res.email

        result.personal_info = [
            SyncDiffItem(section="personal_info", field="email", parsed_value=pi.get("email"), profile_value=user_email, item_index=0),
            SyncDiffItem(section="personal_info", field="phone", parsed_value=pi.get("phone"), profile_value=profile.phone, item_index=0),
            SyncDiffItem(section="personal_info", field="location", parsed_value=pi.get("location"), profile_value=profile.location, item_index=0),
            SyncDiffItem(section="personal_info", field="linkedin", parsed_value=pi.get("linkedin_url") or pi.get("linkedin"), profile_value=profile.linkedin_url, item_index=0),
            SyncDiffItem(section="personal_info", field="github", parsed_value=pi.get("github_url") or pi.get("github"), profile_value=profile.github_url, item_index=0),
        ]
        result.personal_info = [d for d in result.personal_info if d.parsed_value or d.profile_value]

        parsed_edu = parsed.education or []
        profile_edu_map = {e.institution.lower(): e for e in education}
        for orig_idx, pe in enumerate(parsed_edu):
            inst = (pe.get("institution") or "").lower()
            if inst and inst not in profile_edu_map:
                result.education.append(
                    SyncDiffItem(
                        section="education",
                        field="institution",
                        parsed_value=pe.get("institution"),
                        profile_value=None,
                        item_index=orig_idx,
                    )
                )

        parsed_exp = parsed.experience or []
        profile_exp_map = {(e.company.lower(), e.job_title.lower()) for e in experience}
        for orig_idx, pe in enumerate(parsed_exp):
            company = (pe.get("company") or "").lower()
            title = (pe.get("title") or pe.get("job_title") or "").lower()
            if company and (company, title) not in profile_exp_map:
                result.experience.append(
                    SyncDiffItem(
                        section="experience",
                        field="company",
                        parsed_value=pe.get("company"),
                        profile_value=None,
                        item_index=orig_idx,
                    )
                )

        parsed_skills = parsed.skills or []
        profile_skill_names = {cs.skill.name.lower() for cs in candidate_skills if cs.skill}
        for orig_idx, ps in enumerate(parsed_skills):
            name = (ps.get("name") or ps.get("skill") or "").lower()
            if name and name not in profile_skill_names:
                result.skills.append(
                    SyncDiffItem(
                        section="skills",
                        field="name",
                        parsed_value=ps.get("name") or ps.get("skill"),
                        profile_value=None,
                        item_index=orig_idx,
                    )
                )

        parsed_projects = parsed.projects or []
        profile_project_names = {p.title.lower() for p in projects}
        for orig_idx, pp in enumerate(parsed_projects):
            name = (pp.get("name") or pp.get("title") or "").lower()
            if name and name not in profile_project_names:
                result.projects.append(
                    SyncDiffItem(
                        section="projects",
                        field="name",
                        parsed_value=pp.get("name") or pp.get("title"),
                        profile_value=None,
                        item_index=orig_idx,
                    )
                )

        parsed_certs = parsed.certifications or []
        profile_cert_names = {c.name.lower() for c in certifications}
        for orig_idx, pc in enumerate(parsed_certs):
            name = (pc.get("name") or "").lower()
            if name and name not in profile_cert_names:
                result.certifications.append(
                    SyncDiffItem(
                        section="certifications",
                        field="name",
                        parsed_value=pc.get("name"),
                        profile_value=None,
                        item_index=orig_idx,
                    )
                )

        parsed_langs = parsed.languages or []
        profile_lang_names = {l.language.lower() for l in languages}
        for orig_idx, pl in enumerate(parsed_langs):
            name = (pl.get("language") or "").lower()
            if name and name not in profile_lang_names:
                result.languages.append(
                    SyncDiffItem(
                        section="languages",
                        field="language",
                        parsed_value=pl.get("language"),
                        profile_value=None,
                        item_index=orig_idx,
                    )
                )

        return result

    async def get_resume_versions(self, user_id: uuid.UUID) -> list[ResumeVersionResponse]:
        resumes = await self._resume_repo.list_by_user(user_id)
        return [
            ResumeVersionResponse(
                id=r.id,
                version=r.version,
                original_filename=r.original_filename,
                file_size=r.file_size,
                file_type=r.file_type,
                status=r.status.value if hasattr(r.status, "value") else r.status,
                is_primary=r.is_primary,
                created_at=r.created_at,
            )
            for r in resumes
        ]

    async def accept_sync(self, body: SyncActionRequest, user_id: uuid.UUID) -> SyncActionResult:
        resume = await self._resume_repo.get_by_user(body.resume_id, user_id)
        if not resume:
            raise NotFoundError(detail="Resume not found")

        profile = await self._profile_repo.get_by_user_id(user_id)
        if not profile:
            raise NotFoundError(detail="Profile not found")

        parsed = await self._parsed_repo.get_by_resume(body.resume_id)
        if not parsed:
            raise NotFoundError(detail="Parsed data not found")

        applied = 0

        if body.section == "personal_info" and body.field:
            pi = parsed.personal_info or {}
            if body.field == "email":
                value = pi.get("email")
                if value:
                    existing = (await self._session.execute(
                        select(User).where(User.email == value, User.id != user_id)
                    )).scalar_one_or_none()
                    if not existing:
                        await self._session.execute(
                            update(User).where(User.id == user_id).values(email=value)
                        )
                        applied += 1
            else:
                field_map = {
                    "phone": ("phone", "phone"),
                    "location": ("location", "location"),
                    "linkedin": ("linkedin_url", "linkedin_url"),
                    "github": ("github_url", "github_url"),
                }
                if body.field in field_map:
                    parsed_key, profile_key = field_map[body.field]
                    value = pi.get(parsed_key)
                    if value:
                        await self._profile_repo.update(profile.id, **{profile_key: value})
                        applied += 1

        elif body.section == "education" and body.item_index is not None:
            items = parsed.education or []
            item = None
            if 0 <= body.item_index < len(items):
                item = items[body.item_index]
            elif items:
                for candidate in items:
                    if (candidate.get("institution") or "").lower() == (body.field or "").lower():
                        item = candidate
                        break
                if not item:
                    item = items[0]

            if item:
                institution = item.get("institution") or "Institution"
                degree = item.get("degree") or item.get("field") or "Degree"
                start_d = parse_date_safe(item.get("start_date_iso") or item.get("start_date"))
                end_d = parse_date_safe(item.get("end_date_iso") or item.get("end_date"))
                cgpa_val = None
                if item.get("gpa"):
                    try:
                        clean_gpa = str(item["gpa"]).replace("CGPA:", "").replace("GPA:", "").strip().split()[0]
                        cgpa_val = float(clean_gpa)
                    except Exception:
                        cgpa_val = None

                edu = Education(
                    profile_id=profile.id,
                    institution=institution,
                    degree=degree,
                    branch=item.get("field") or item.get("branch"),
                    cgpa=cgpa_val,
                    start_date=start_d,
                    end_date=end_d,
                )
                self._session.add(edu)
                applied += 1

        elif body.section == "experience" and body.item_index is not None:
            items = parsed.experience or []
            item = None
            if 0 <= body.item_index < len(items):
                item = items[body.item_index]
            elif items:
                for candidate in items:
                    if (candidate.get("company") or "").lower() == (body.field or "").lower():
                        item = candidate
                        break
                if not item:
                    item = items[0]

            if item:
                company = item.get("company") or "Company"
                job_title = item.get("job_title") or item.get("title") or "Position"
                start_d = parse_date_safe(item.get("start_date_iso") or item.get("start_date"))
                end_d = parse_date_safe(item.get("end_date_iso") or item.get("end_date"))

                exp = Experience(
                    profile_id=profile.id,
                    company=company,
                    job_title=job_title,
                    start_date=start_d,
                    end_date=end_d,
                )
                self._session.add(exp)
                applied += 1

        elif body.section == "skills" and body.item_index is not None:
            items = parsed.skills or []
            item = None
            if 0 <= body.item_index < len(items):
                item = items[body.item_index]
            elif items:
                for candidate in items:
                    name_c = candidate.get("name") or candidate.get("skill") or ""
                    if name_c.lower() == (body.field or "").lower():
                        item = candidate
                        break
            if item:
                name = item.get("name") or item.get("skill") or ""
                if name:
                    skill = await self._skill_repo.find_by_name(name)
                    if not skill:
                        skill = Skill(name=name, category=SkillCategory.TOOLS)
                        self._session.add(skill)
                        await self._session.flush()
                    if skill:
                        existing_cs = (await self._session.execute(
                            select(CandidateSkill).where(
                                CandidateSkill.profile_id == profile.id,
                                CandidateSkill.skill_id == skill.id,
                            )
                        )).scalar_one_or_none()
                        if not existing_cs:
                            cs = CandidateSkill(
                                profile_id=profile.id,
                                skill_id=skill.id,
                                proficiency=SkillProficiency.INTERMEDIATE,
                            )
                            self._session.add(cs)
                        applied += 1

        elif body.section == "projects" and body.item_index is not None:
            items = parsed.projects or []
            item = None
            if 0 <= body.item_index < len(items):
                item = items[body.item_index]
            if item:
                proj = Project(
                    profile_id=profile.id,
                    title=item.get("name") or item.get("title") or "Project",
                    description=item.get("description") if isinstance(item.get("description"), str) else ("\n".join(item.get("description", [])) if isinstance(item.get("description"), list) else None),
                    technologies=item.get("technologies") if isinstance(item.get("technologies"), list) else None,
                )
                self._session.add(proj)
                applied += 1

        elif body.section == "certifications" and body.item_index is not None:
            items = parsed.certifications or []
            item = None
            if 0 <= body.item_index < len(items):
                item = items[body.item_index]
            if item:
                cert = Certification(
                    profile_id=profile.id,
                    name=item.get("name") or "Certification",
                    organization=item.get("issuer") or item.get("organization") or "Issuer",
                    issue_date=parse_date_safe(item.get("issue_date") or item.get("date")),
                    expiry_date=parse_date_safe(item.get("expiration_date") or item.get("expiry_date")),
                )
                self._session.add(cert)
                applied += 1

        elif body.section == "languages" and body.item_index is not None:
            items = parsed.languages or []
            item = None
            if 0 <= body.item_index < len(items):
                item = items[body.item_index]
            if item:
                lang_name = item.get("language") or item.get("name") or ""
                if lang_name:
                    lang = Language(
                        profile_id=profile.id,
                        language=lang_name,
                        reading=Proficiency.INTERMEDIATE,
                        writing=Proficiency.INTERMEDIATE,
                        speaking=Proficiency.INTERMEDIATE,
                    )
                    self._session.add(lang)
                    applied += 1

        if applied > 0:
            await self._session.flush()

        return SyncActionResult(message=f"Accepted {applied} item(s)", applied=applied)

    async def reject_sync(self, body: SyncActionRequest, user_id: uuid.UUID) -> SyncActionResult:
        resume = await self._resume_repo.get_by_user(body.resume_id, user_id)
        if not resume:
            raise NotFoundError(detail="Resume not found")

        parsed = await self._parsed_repo.get_by_resume(body.resume_id)
        if not parsed:
            raise NotFoundError(detail="Parsed data not found")

        removed = 0

        if body.section in ("education", "experience", "skills", "projects", "certifications", "languages") and body.item_index is not None:
            items = list(getattr(parsed, body.section, []) or [])
            if 0 <= body.item_index < len(items):
                items.pop(body.item_index)
                await self._parsed_repo.update(parsed.id, **{body.section: items})
                removed += 1
            elif items:
                for idx, item in enumerate(items):
                    match_val = item.get("company") or item.get("institution") or item.get("name") or item.get("skill") or item.get("language") or ""
                    if match_val.lower() == (body.field or "").lower():
                        items.pop(idx)
                        await self._parsed_repo.update(parsed.id, **{body.section: items})
                        removed += 1
                        break

        elif body.section == "personal_info" and body.field:
            pi = dict(parsed.personal_info or {})
            field_keys = {
                "email": ["email"],
                "phone": ["phone"],
                "location": ["location"],
                "linkedin": ["linkedin_url", "linkedin"],
                "github": ["github_url", "github"],
            }
            keys_to_delete = field_keys.get(body.field, [body.field])
            for k in keys_to_delete:
                if k in pi:
                    del pi[k]
                    removed += 1
            if removed > 0:
                await self._parsed_repo.update(parsed.id, personal_info=pi)

        return SyncActionResult(message=f"Rejected {removed} item(s)", applied=removed)

        return SyncActionResult(message=f"Rejected {removed} item(s)", applied=removed)

    async def merge_sync(self, body: SyncActionRequest, user_id: uuid.UUID) -> SyncActionResult:
        return await self.accept_sync(body, user_id)

    async def compare_versions(self, version_id: uuid.UUID, user_id: uuid.UUID) -> ResumeCompareResponse | None:
        resume = await self._resume_repo.get_by_user(version_id, user_id)
        if not resume:
            return None

        all_resumes = await self._resume_repo.list_by_user(user_id)
        versions = [
            ResumeVersionResponse(
                id=r.id,
                version=r.version,
                original_filename=r.original_filename,
                file_size=r.file_size,
                file_type=r.file_type,
                status=r.status.value if hasattr(r.status, "value") else r.status,
                is_primary=r.is_primary,
                created_at=r.created_at,
            )
            for r in all_resumes
        ]

        current_parsed = await self._parsed_repo.get_by_resume(version_id)

        diffs: list[dict] = []

        primary = next((r for r in all_resumes if r.is_primary), None)
        if primary and primary.id != resume.id:
            primary_parsed = await self._parsed_repo.get_by_resume(primary.id)
            if current_parsed and primary_parsed:
                for section in ("education", "experience", "skills", "projects", "certifications", "languages"):
                    current_items = [str(item) for item in (getattr(current_parsed, section, None) or [])]
                    primary_items = [str(item) for item in (getattr(primary_parsed, section, None) or [])]
                    added = [c for c in current_items if c not in primary_items]
                    removed = [p for p in primary_items if p not in current_items]
                    if added or removed:
                        diffs.append({
                            "section": section,
                            "added": len(added),
                            "removed": len(removed),
                        })

        if not diffs and current_parsed:
            diffs.append({
                "section": "summary",
                "details": f"Resume v{resume.version} - {resume.original_filename}",
            })

        return ResumeCompareResponse(versions=versions, diffs=diffs)
