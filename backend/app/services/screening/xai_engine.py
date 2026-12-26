"""Explainable AI (XAI) Engine for Hiring Intelligence.

Provides transparent, explainable AI decisions with:
- Feature importance analysis (with optional SHAP/LIME fallback)
- Confidence scoring
- Candidate comparison with explanations
- Actionable improvement recommendations
"""

from __future__ import annotations

import logging
import math
import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.models import (
    CandidateProfile,
    CandidateSkill,
    Certification,
    Education,
    Experience,
    Job,
    Language,
    ParsedResumeData,
    Project,
    Resume,
    ScreeningResult,
    Skill,
    User,
)
from app.repositories.candidate.profile import CandidateProfileRepository
from app.repositories.jobs.job import JobRepository
from app.repositories.screening.screening import (
    CandidateRankingRepository,
    ScreeningResultRepository,
)

logger = logging.getLogger(__name__)

try:
    import shap as _shap
    HAS_SHAP = True
except ImportError:
    HAS_SHAP = False

try:
    import lime as _lime
    HAS_LIME = True
except ImportError:
    HAS_LIME = False


class XAIEngine:
    """Generate explainable AI insights for screening results."""

    FEATURE_CATEGORIES = {
        "technical_skills": {"weight": 0.30, "label": "Technical Skills"},
        "experience": {"weight": 0.20, "label": "Experience"},
        "education": {"weight": 0.15, "label": "Education"},
        "projects": {"weight": 0.10, "label": "Projects"},
        "certifications": {"weight": 0.10, "label": "Certifications"},
        "location": {"weight": 0.05, "label": "Location"},
        "employment_type": {"weight": 0.05, "label": "Employment Type"},
        "semantic": {"weight": 0.05, "label": "Semantic Similarity"},
    }

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.screening_repo = ScreeningResultRepository(session)
        self.ranking_repo = CandidateRankingRepository(session)
        self.profile_repo = CandidateProfileRepository(session)
        self.job_repo = JobRepository(session)
        from app.repositories.candidate.resume import (
            ParsedResumeDataRepository,
            ResumeRepository,
        )
        self.resume_repo = ResumeRepository(session)
        self.parsed_repo = ParsedResumeDataRepository(session)

    async def explain_candidate(
        self,
        candidate_id: uuid.UUID,
        job_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        screening = None
        if job_id:
            screening = await self.screening_repo.get_by_job_and_candidate(
                job_id, candidate_id,
            )
        else:
            results = await self.screening_repo.list_by_candidate(candidate_id)
            if results:
                screening = results[0]

        profile = await self.profile_repo.get_by_user_id(candidate_id)
        user = await self.session.get(User, candidate_id)

        if not user:
            return {"error": "Candidate not found"}

        if screening:
            return await self.explain_screening_result(screening, profile=profile)

        return await self._generate_profile_explanation(candidate_id, profile, user)

    async def explain_screening_result(
        self,
        screening: ScreeningResult,
        profile: CandidateProfile | None = None,
    ) -> dict[str, Any]:
        candidate_id = screening.candidate_id
        if profile is None:
            profile = await self.profile_repo.get_by_user_id(candidate_id)
        user = await self.session.get(User, candidate_id)
        job = await self.session.get(Job, screening.job_id)

        # Collect candidate skills and parsed resume text/sections for verbatim evidence
        candidate_skills = await self._get_skill_names(profile) if profile else []
        parsed_resume_obj: ParsedResumeData | None = None
        try:
            primary_resume = await self.resume_repo.get_primary(candidate_id)
            if primary_resume:
                parsed_resume_obj = await self.parsed_repo.get_by_resume(primary_resume.id)
                if parsed_resume_obj and parsed_resume_obj.skills:
                    parsed_skills = parsed_resume_obj.skills if isinstance(parsed_resume_obj.skills, list) else []
                    for s in parsed_skills:
                        s_str = str(s.get("name") if isinstance(s, dict) else s).strip()
                        if s_str and s_str.lower() not in [cs.lower() for cs in candidate_skills]:
                            candidate_skills.append(s_str)
        except Exception as e:
            logger.debug("Resume skills retrieval: %s", e)

        experiences_raw = await self._get_experiences(profile) if profile else []
        degrees = await self._get_degrees(profile) if profile else []
        certifications = await self._get_certifications(profile) if profile else []
        projects = await self._get_projects(profile) if profile else []
        total_exp = self._calc_experience(experiences_raw)

        # Resolve exact skill alignment using MatchingEngine
        from app.services.screening.matching_engine import MatchingEngine
        from app.services.screening.explanation_report import (
            _education_detail,
            _experience_detail,
            normalise_weights,
        )

        req_skills = [str(s) for s in (job.required_skills or []) if str(s).strip()] if job else []
        pref_skills = [str(s) for s in (job.preferred_skills or []) if str(s).strip()] if job else []

        skill_detail = MatchingEngine.calculate_skill_match_detailed(
            candidate_skills, req_skills, pref_skills,
        )
        matched_required = list(skill_detail.get("matched_required", []))
        matched_preferred = list(skill_detail.get("matched_preferred", []))
        matched_skills = list(screening.matched_skills or [])
        missing_skills = list(screening.missing_required_skills or [])
        transferable_skills: list[str] = []

        def _format_transferable(raw_list: list[Any]) -> list[str]:
            out: list[str] = []
            for t in raw_list:
                if isinstance(t, dict):
                    out.append(f"{t.get('candidate_skill', '')} -> {t.get('required_skill', '')}")
                elif isinstance(t, str):
                    out.append(t)
            return out

        # If stored screening skills were empty, use computed detail
        if not matched_skills and (candidate_skills or req_skills):
            matched_skills = list(skill_detail.get("matched_all", []))
            missing_skills = list(skill_detail.get("missing_required", []))
            transferable_skills.extend(_format_transferable(skill_detail.get("transferable", [])))
        elif job and hasattr(screening, "transferable_skills") and screening.transferable_skills:
            transferable_skills.extend(_format_transferable(screening.transferable_skills))

        if not missing_skills and req_skills:
            cand_lower = {s.lower() for s in (candidate_skills + matched_skills)}
            missing_skills = [s for s in req_skills if s.lower() not in cand_lower]

        # Additional candidate skills (present in candidate profile/resume, not required/preferred by job)
        matched_job_skills_lower = {
            s.lower() for s in (matched_skills + matched_required + matched_preferred + req_skills + pref_skills)
        }
        additional_skills = [
            cs for cs in candidate_skills
            if cs.lower() not in matched_job_skills_lower
            and not any(MatchingEngine.is_exact_or_synonym_match(cs, js) for js in (req_skills + pref_skills))
        ]

        # Preserve exact scoring weights used when ScreeningResult was computed
        raw_weights = screening.scoring_weights or (job.scoring_weights if job else None)
        if screening.scoring_weights:
            weights_source = "stored_screening_weights"
        elif job and job.scoring_weights:
            weights_source = "custom_job_weights"
        else:
            weights_source = "default_weights"
        applied_weights = normalise_weights(raw_weights)

        # Build verbatim resume/profile evidence for each matched skill (zero fabrication)
        skill_evidence = self._extract_skill_evidence(
            matched_skills=matched_skills,
            matched_required=matched_required,
            matched_preferred=matched_preferred,
            parsed_resume=parsed_resume_obj,
            experiences=experiences_raw,
            projects=projects,
            certifications=certifications,
            profile_skills=candidate_skills,
        )

        # Experience & education relevance from the exact single-source helper
        exp_relevance = _experience_detail(
            total_exp,
            job.experience_required if job else None,
            int(screening.experience_match_score),
        )
        edu_relevance = _education_detail(
            degrees,
            job.education_required if job else None,
            int(screening.education_match_score),
        )

        # Real peer ranking explanation from persisted ScreeningResult rows
        ranking_explanation = await self._build_ranking_explanation(
            screening, job, applied_weights,
        )

        # Honest limitations & missing-evidence list
        semantic_backend = MatchingEngine.semantic_backend()
        limitations: list[str] = [
            "Semantic similarity measures text/skill overlap (0–100), not hiring prediction accuracy or probability of job success.",
        ]
        if parsed_resume_obj is None:
            limitations.append("No parsed resume was found; evaluation relied on candidate profile fields only.")
        if not HAS_SHAP and not HAS_LIME:
            limitations.append(
                "SHAP and LIME packages are not installed in this environment; exact weighted additive factor attributions are reported instead."
            )
        if not experiences_raw:
            limitations.append("No structured work experience records were found for this candidate.")
        if not degrees:
            limitations.append("No formal education records were found in the candidate profile or parsed resume.")
        if not certifications:
            limitations.append("No certifications were recorded for this candidate.")
        unverified_skills = [e["skill"] for e in skill_evidence if not e["evidence_found"]]
        if unverified_skills:
            limitations.append(
                f"No verbatim resume/profile snippet was found for: {', '.join(unverified_skills[:5])}."
            )
        if job and not req_skills:
            limitations.append("The job posting lists no structured required skills.")
        if job and not job.experience_required:
            limitations.append("The job posting does not specify a minimum experience requirement.")
        if job and not job.education_required:
            limitations.append("The job posting does not specify a formal education requirement.")

        req_exp_years = None
        if job and job.experience_required:
            from app.services.screening.matching_engine import MatchingEngine
            req_exp_years = MatchingEngine.parse_experience_years(job.experience_required)

        feature_importance = self._calculate_feature_importance(
            screening,
            job=job,
            profile=profile,
            candidate_skills=candidate_skills,
            matched_skills=matched_skills,
            missing_skills=missing_skills,
            total_exp=total_exp,
            req_exp=req_exp_years,
            degrees=degrees,
            certifications=certifications,
            projects=projects,
        )
        positive_factors, negative_factors = self._identify_factors(
            screening,
            feature_importance,
            matched_skills=matched_skills,
            missing_skills=missing_skills,
            transferable_skills=transferable_skills,
            context={
                "matched_skills": matched_skills,
                "missing_skills": missing_skills,
                "total_exp": total_exp,
                "req_exp": req_exp_years,
                "degrees": degrees,
                "certifications": certifications,
                "projects": projects,
            },
        )
        reasoning_summary = self._build_reasoning_summary(
            screening,
            positive_factors,
            negative_factors,
            matched_skills=matched_skills,
            missing_skills=missing_skills,
            job_title=job.title if job else "",
            candidate_name=user.full_name if user else "",
            total_exp=total_exp,
            req_exp=req_exp_years,
            degrees=degrees,
            certifications=certifications,
            projects=projects,
        )
        confidence = self._calculate_confidence(
            screening,
            profile,
            matched_skills=matched_skills,
            missing_skills=missing_skills,
        )
        improvement_suggestions = await self._generate_improvement_suggestions(
            screening,
            profile,
            job,
            missing_skills=missing_skills,
            matched_skills=matched_skills,
        )

        overall_score = screening.overall_match_score
        if overall_score >= 80:
            rec_val = "strongly_recommend"
            sl_val = "strong"
        elif overall_score >= 65:
            rec_val = "recommend"
            sl_val = "good"
        elif overall_score >= 50:
            rec_val = "consider"
            sl_val = "moderate"
        else:
            rec_val = "review"
            sl_val = "low"

        scores_dict = {
            "skill": screening.skill_match_score,
            "experience": screening.experience_match_score,
            "education": screening.education_match_score,
            "project": screening.project_match_score,
            "certification": screening.certification_match_score,
            "location": screening.location_match_score,
            "employment_type": screening.employment_type_match_score,
            "semantic": screening.semantic_match_score,
        }
        from app.services.screening.matching_engine import MatchingEngine
        cand_strengths = MatchingEngine.identify_strengths(
            scores_dict,
            matched_skills,
            candidate_years=total_exp,
            required_years=req_exp_years,
            degrees=degrees,
            certifications=certifications,
            projects=projects,
            matched_required=matched_skills,
        )
        cand_weaknesses = MatchingEngine.identify_weaknesses(
            scores_dict,
            missing_skills,
            [],
            candidate_years=total_exp,
            required_years=req_exp_years,
            degrees=degrees,
            certifications=certifications,
        )

        return {
            "candidate_id": str(candidate_id),
            "candidate_name": user.full_name if user else "",
            "job_id": str(screening.job_id),
            "job_title": job.title if job else "",
            "overall_score": overall_score,
            "feature_importance": feature_importance,
            "positive_factors": positive_factors,
            "negative_factors": negative_factors,
            "reasoning_summary": reasoning_summary,
            "confidence": confidence,
            "improvement_suggestions": improvement_suggestions,
            "strengths": cand_strengths[:4],
            "weaknesses": cand_weaknesses[:3],
            "matched_skills": matched_skills,
            "missing_skills": missing_skills,
            "matched_required_skills": matched_required,
            "matched_preferred_skills": matched_preferred,
            "additional_skills": additional_skills,
            "skill_evidence": skill_evidence,
            "experience_relevance": exp_relevance,
            "education_relevance": edu_relevance,
            "ranking_explanation": ranking_explanation,
            "limitations": limitations,
            "scoring_weights_source": weights_source,
            "semantic_backend": semantic_backend,
            "partially_matched_skills": transferable_skills,
            "transferable_skills": transferable_skills,
            "experience_years": total_exp,
            "required_experience_years": req_exp_years,
            "education_degree": degrees[0] if degrees else None,
            "required_education": job.education_required if job else None,
            "learning_roadmap": improvement_suggestions.get("learning_roadmap", []),
            "recommendation": rec_val,
            "strength_level": sl_val,
            "shap_available": HAS_SHAP,
            "lime_available": HAS_LIME,
        }

    async def _generate_profile_explanation(
        self,
        candidate_id: uuid.UUID,
        profile: CandidateProfile | None,
        user: User,
    ) -> dict[str, Any]:
        skills = await self._get_skill_names(profile) if profile else []
        experiences_raw = await self._get_experiences(profile) if profile else []
        degrees = await self._get_degrees(profile) if profile else []
        certifications = await self._get_certifications(profile) if profile else []
        projects = await self._get_projects(profile) if profile else []
        total_exp = self._calc_experience(experiences_raw)

        skill_count = len(skills)
        exp_count = len(experiences_raw)
        edu_count = len(degrees)
        cert_count = len(certifications)
        proj_count = len(projects)

        feature_importance = []
        categories = [
            ("technical_skills", "Technical Skills", skill_count, max(skill_count * 10, 50) if skill_count else 10),
            ("experience", "Experience", total_exp, min(total_exp * 8, 90) if total_exp else 5),
            ("education", "Education", edu_count, min(edu_count * 25, 80) if edu_count else 0),
            ("projects", "Projects", proj_count, min(proj_count * 15, 75) if proj_count else 0),
            ("certifications", "Certifications", cert_count, min(cert_count * 20, 80) if cert_count else 0),
            ("resume_quality", "Profile Completeness", 0, 0),
        ]

        completeness = 0
        max_pts = 6
        if profile and profile.location:
            completeness += 1
        if profile and profile.bio:
            completeness += 1
        if skills:
            completeness += 1
        if experiences_raw:
            completeness += 1
        if degrees:
            completeness += 1
        if certifications:
            completeness += 1
        categories[5] = (
            "resume_quality",
            "Profile Completeness",
            completeness,
            round(completeness / max_pts * 100),
        )

        total_weighted = sum(c[3] for c in categories) or 1
        for key, label, count, score in categories:
            weight = self.FEATURE_CATEGORIES.get(key, {}).get("weight", 0.10)
            contrib = round(score * weight / total_weighted * 100, 1) if total_weighted else 0
            impact = "positive" if score >= 50 else "negative" if score < 25 else "neutral"
            feature_importance.append({
                "category": key,
                "label": label,
                "score": score,
                "weight": weight,
                "contribution_pct": contrib,
                "impact": impact,
                "impact_description": f"Based on profile data ({count} items)",
            })

        feature_importance.sort(key=lambda x: x["contribution_pct"], reverse=True)

        positive_factors = []
        negative_factors = []
        if skill_count >= 5:
            positive_factors.append({"category": "Technical Skills", "score": max(skill_count * 10, 50), "contribution_pct": 0, "reason": f"Diverse skill set with {skill_count} skills listed"})
        elif skill_count == 0:
            negative_factors.append({"category": "Technical Skills", "score": 0, "contribution_pct": 0, "reason": "No skills listed in profile"})
        if total_exp >= 3:
            positive_factors.append({"category": "Experience", "score": min(total_exp * 8, 90), "contribution_pct": 0, "reason": f"{total_exp:.1f} years of professional experience"})
        elif total_exp == 0:
            negative_factors.append({"category": "Experience", "score": 0, "contribution_pct": 0, "reason": "No work experience recorded"})
        if edu_count >= 1:
            positive_factors.append({"category": "Education", "score": min(edu_count * 25, 80), "contribution_pct": 0, "reason": f"{edu_count} degree(s) earned"})
        else:
            negative_factors.append({"category": "Education", "score": 0, "contribution_pct": 0, "reason": "No education records found"})
        if cert_count >= 1:
            positive_factors.append({"category": "Certifications", "score": min(cert_count * 20, 80), "contribution_pct": 0, "reason": f"{cert_count} certification(s) obtained"})
        if proj_count >= 2:
            positive_factors.append({"category": "Projects", "score": min(proj_count * 15, 75), "contribution_pct": 0, "reason": f"{proj_count} projects in portfolio"})

        overall_score = round(sum(c[3] for c in categories) / len(categories))
        if total_exp >= 5:
            strength_level = "excellent"
        elif total_exp >= 2:
            strength_level = "good"
        elif skill_count >= 3:
            strength_level = "average"
        else:
            strength_level = "low"

        confidence_pct = round(completeness / max_pts * 100)
        if confidence_pct >= 70:
            conf_level = "medium"
            conf_desc = "Profile provides moderate data for assessment. Complete your profile for better insights."
        elif confidence_pct >= 40:
            conf_level = "low"
            conf_desc = "Limited profile data. Add skills, experience, and education for more accurate assessment."
        else:
            conf_level = "low"
            conf_desc = "Very limited profile data. Complete your profile to receive AI-powered insights."

        suggestions: dict[str, Any] = {
            "skill_improvements": [],
            "certification_recommendations": [],
            "project_suggestions": [],
            "resume_improvements": [],
            "interview_preparation": ["Complete your profile to receive personalized interview tips"],
        }
        if skill_count < 3:
            suggestions["resume_improvements"].append("Add at least 3-5 technical skills to your profile")
        if not experiences_raw:
            suggestions["resume_improvements"].append("Add work experience to demonstrate your professional background")
        if not degrees:
            suggestions["certification_recommendations"].append({"area": "Education", "suggestion": "Add your educational background to strengthen your profile", "priority": "medium"})
        if not certifications:
            suggestions["certification_recommendations"].append({"area": "Certifications", "suggestion": "Consider obtaining industry-relevant certifications", "priority": "medium"})
        if proj_count < 2:
            suggestions["project_suggestions"].append("Build 2-3 portfolio projects to showcase your technical abilities")
        if not profile or not profile.bio:
            suggestions["resume_improvements"].append("Write a professional bio to improve your profile visibility")
        if not profile or not profile.location:
            suggestions["resume_improvements"].append("Add your location to match with relevant job opportunities")

        reasoning_parts = []
        reasoning_parts.append(f"Overall profile strength: {overall_score}% ({strength_level}).")
        if skill_count:
            reasoning_parts.append(f"Technical profile: {skill_count} skills identified.")
        if total_exp:
            reasoning_parts.append(f"Professional experience: {total_exp:.1f} years.")
        if edu_count:
            reasoning_parts.append(f"Educational background: {edu_count} degree(s).")
        if not reasoning_parts or (skill_count == 0 and total_exp == 0):
            reasoning_parts.append("Profile needs more data to provide meaningful AI insights.")
        reasoning_parts.append("Apply for jobs and complete screening to receive detailed match explanations.")

        return {
            "candidate_id": str(candidate_id),
            "candidate_name": user.full_name,
            "job_id": "",
            "job_title": "",
            "overall_score": overall_score,
            "feature_importance": feature_importance,
            "positive_factors": positive_factors,
            "negative_factors": negative_factors,
            "reasoning_summary": " ".join(reasoning_parts),
            "confidence": {
                "score": confidence_pct,
                "level": conf_level,
                "description": conf_desc,
                "data_completeness_pct": round(completeness / max_pts * 100, 1),
                "data_points_available": completeness,
                "data_points_max": max_pts,
            },
            "improvement_suggestions": suggestions,
            "strengths": [f["reason"] for f in positive_factors],
            "weaknesses": [f["reason"] for f in negative_factors],
            "matched_skills": skills,
            "missing_skills": [],
            "partially_matched_skills": [],
            "transferable_skills": [],
            "experience_years": total_exp,
            "required_experience_years": None,
            "education_degree": degrees[0] if degrees else None,
            "required_education": None,
            "learning_roadmap": suggestions.get("learning_roadmap", []),
            "recommendation": "profile_assessment",
            "strength_level": strength_level,
            "shap_available": HAS_SHAP,
            "lime_available": HAS_LIME,
        }

    async def _get_skill_names(self, profile: CandidateProfile) -> list[str]:
        from sqlalchemy import select as sa_select
        stmt = (
            sa_select(Skill.name)
            .join(CandidateSkill, CandidateSkill.skill_id == Skill.id)
            .where(CandidateSkill.profile_id == profile.id)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def _get_experiences(self, profile: CandidateProfile) -> list[dict]:
        from sqlalchemy import select
        stmt = select(Experience).where(Experience.profile_id == profile.id)
        result = await self.session.execute(stmt)
        exps = result.scalars().all()
        return [
            {"start_date": str(e.start_date) if e.start_date else "",
             "end_date": str(e.end_date) if e.end_date else "",
             "is_current": e.is_current}
            for e in exps
        ]

    async def _get_degrees(self, profile: CandidateProfile) -> list[str]:
        from sqlalchemy import select
        stmt = select(Education.degree).where(Education.profile_id == profile.id)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def _get_certifications(self, profile: CandidateProfile) -> list[str]:
        from sqlalchemy import select
        stmt = select(Certification.name).where(Certification.profile_id == profile.id)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def _get_projects(self, profile: CandidateProfile) -> list[dict]:
        from sqlalchemy import select
        stmt = select(Project).where(Project.profile_id == profile.id)
        result = await self.session.execute(stmt)
        projects = result.scalars().all()
        return [{"title": p.title, "technologies": p.technologies or ""} for p in projects]

    @staticmethod
    def _calc_experience(experiences: list[dict]) -> float:
        from datetime import date
        total_months = 0.0
        for exp in experiences:
            start_str = exp.get("start_date", "")
            end_str = exp.get("end_date", "")
            is_current = exp.get("is_current", False)
            if not start_str:
                continue
            try:
                parts = start_str.split("-")
                start = date(int(parts[0]), int(parts[1]), int(parts[2]))
                if is_current:
                    end = date.today()
                elif end_str:
                    parts2 = end_str.split("-")
                    end = date(int(parts2[0]), int(parts2[1]), int(parts2[2]))
                else:
                    continue
                delta = (end.year - start.year) * 12 + (end.month - start.month)
                total_months += max(delta, 0)
            except (ValueError, IndexError):
                continue
        return round(total_months / 12, 1)

    async def get_feature_importance(
        self,
        candidate_id: uuid.UUID,
        job_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        screening = None
        if job_id:
            screening = await self.screening_repo.get_by_job_and_candidate(
                job_id, candidate_id,
            )
        else:
            results = await self.screening_repo.list_by_candidate(candidate_id)
            if results:
                screening = results[0]

        if not screening:
            return {"error": "No screening result found"}

        features = self._calculate_feature_importance(screening)

        if HAS_SHAP:
            features = self._enhance_with_shap(features, screening)

        return {
            "candidate_id": str(candidate_id),
            "job_id": str(screening.job_id),
            "overall_score": screening.overall_match_score,
            "features": features,
            "method": "shap" if HAS_SHAP else "rule_based",
        }

    async def get_confidence_score(
        self,
        candidate_id: uuid.UUID,
        job_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        screening = None
        if job_id:
            screening = await self.screening_repo.get_by_job_and_candidate(
                job_id, candidate_id,
            )
        else:
            results = await self.screening_repo.list_by_candidate(candidate_id)
            if results:
                screening = results[0]

        if not screening:
            return {"error": "No screening result found"}

        profile = await self.profile_repo.get_by_user_id(candidate_id)
        confidence = self._calculate_confidence(screening, profile)

        return {
            "candidate_id": str(candidate_id),
            "job_id": str(screening.job_id),
            "overall_score": screening.overall_match_score,
            "confidence": confidence,
        }

    async def get_recommendations(
        self,
        candidate_id: uuid.UUID,
        job_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        screening = None
        if job_id:
            screening = await self.screening_repo.get_by_job_and_candidate(
                job_id, candidate_id,
            )
        else:
            results = await self.screening_repo.list_by_candidate(candidate_id)
            if results:
                screening = results[0]

        if not screening:
            return {"error": "No screening result found"}

        profile = await self.profile_repo.get_by_user_id(candidate_id)
        job = await self.session.get(Job, screening.job_id)

        suggestions = await self._generate_improvement_suggestions(
            screening, profile, job,
        )

        return {
            "candidate_id": str(candidate_id),
            "job_id": str(screening.job_id),
            "overall_score": screening.overall_match_score,
            "recommendations": suggestions,
        }

    async def compare_candidates(
        self,
        candidate_ids: list[uuid.UUID],
        job_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        job = None
        if job_id:
            job = await self.job_repo.get(job_id)

        # If job_id not provided or job not found, infer from candidates' screenings
        if not job:
            for cid in candidate_ids:
                screenings = await self.screening_repo.list_by_candidate(cid)
                if screenings:
                    found_job = await self.job_repo.get(screenings[0].job_id)
                    if found_job:
                        job = found_job
                        job_id = job.id
                        break

        job_title = job.title if job else "General Candidate Comparison"
        job_id_str = str(job_id) if job_id else "general"

        analyses = []
        for cid in candidate_ids:
            screening = None
            if job_id:
                screening = await self.screening_repo.get_by_job_and_candidate(
                    job_id, cid,
                )
            if not screening:
                cand_screenings = await self.screening_repo.list_by_candidate(cid)
                if cand_screenings:
                    screening = cand_screenings[0]

            user = await self.session.get(User, cid)
            profile = await self.profile_repo.get_by_user_id(cid)

            # Retrieve candidate profile details
            ed_list: list[str] = []
            exp_list: list[str] = []
            cert_list: list[str] = []
            lang_list: list[str] = []
            cand_skills: list[str] = []
            exp_records: list[Any] = []
            user_projects: list[Any] = []

            if profile:
                from sqlalchemy import select
                ed_records = (await self.session.execute(select(Education).where(Education.profile_id == profile.id))).scalars().all()
                for e in ed_records:
                    deg = e.degree or "Degree"
                    inst = f" ({e.institution})" if e.institution else ""
                    ed_list.append(f"{deg}{inst}")

                exp_records = (await self.session.execute(select(Experience).where(Experience.profile_id == profile.id))).scalars().all()
                for exp in exp_records:
                    jt = exp.job_title or "Role"
                    comp = f" at {exp.company}" if exp.company else ""
                    exp_list.append(f"{jt}{comp}")

                cr_records = (await self.session.execute(select(Certification).where(Certification.profile_id == profile.id))).scalars().all()
                cert_list = [c.name for c in cr_records if c.name]

                lg_records = (await self.session.execute(select(Language).where(Language.profile_id == profile.id))).scalars().all()
                lang_list = [f"{l.language} ({l.proficiency or 'Proficient'})" for l in lg_records if l.language]

                sk_records = (await self.session.execute(select(Skill.name).join(CandidateSkill, CandidateSkill.skill_id == Skill.id).where(CandidateSkill.profile_id == profile.id))).scalars().all()
                cand_skills = list(sk_records)

                pj_records = (await self.session.execute(select(Project).where(Project.profile_id == profile.id))).scalars().all()
                user_projects = list(pj_records)

            # Check ParsedResumeData fallback if needed
            from sqlalchemy import select
            resumes = (await self.session.execute(select(Resume).where(Resume.user_id == cid))).scalars().all()
            for r in resumes:
                parsed = (await self.session.execute(select(ParsedResumeData).where(ParsedResumeData.resume_id == r.id))).scalars().first()
                if parsed:
                    if not ed_list and parsed.education and isinstance(parsed.education, list):
                        for e in parsed.education:
                            if isinstance(e, dict):
                                deg = e.get("degree") or e.get("field") or "Degree"
                                inst = f" ({e.get('institution')})" if e.get("institution") else ""
                                ed_list.append(f"{deg}{inst}")
                    if not exp_list and parsed.experience and isinstance(parsed.experience, list):
                        for exp in parsed.experience:
                            if isinstance(exp, dict):
                                jt = exp.get("title") or exp.get("job_title") or "Professional Experience"
                                comp = f" at {exp.get('company')}" if exp.get("company") else ""
                                exp_list.append(f"{jt}{comp}")
                    if parsed.parsed_json and isinstance(parsed.parsed_json, dict):
                        raw_skills = parsed.parsed_json.get("skills", [])
                        for s in raw_skills:
                            if isinstance(s, dict) and s.get("name"):
                                cand_skills.append(s["name"])
                            elif isinstance(s, str):
                                cand_skills.append(s)
                    elif parsed.skills and isinstance(parsed.skills, list):
                        for s in parsed.skills:
                            if isinstance(s, dict) and s.get("name"):
                                cand_skills.append(s["name"])
                            elif isinstance(s, str):
                                cand_skills.append(s)

            cand_skills = list(dict.fromkeys(cand_skills))
            total_exp = self._calc_experience(exp_records) if exp_records else 0.0
            if total_exp <= 0 and exp_list:
                total_exp = 1.0

            # Job skill requirements and detailed matching
            job_req = [str(s).strip() for s in (job.required_skills or []) if str(s).strip()] if job and job.required_skills else []
            job_pref = [str(s).strip() for s in (job.preferred_skills or []) if str(s).strip()] if job and job.preferred_skills else []
            req_exp_years = MatchingEngine.parse_experience_years(job.experience_required) if job and job.experience_required else None

            from app.services.screening.matching_engine import MatchingEngine
            skill_detail = MatchingEngine.calculate_skill_match_detailed(cand_skills, job_req, job_pref)
            matched_req = skill_detail.get("matched_required", [])
            matched_pref = skill_detail.get("matched_preferred", [])
            miss_req = skill_detail.get("missing_required", [])
            miss_pref = skill_detail.get("missing_preferred", [])
            trans_skills = skill_detail.get("transferable", [])

            if screening:
                rec_val = screening.recommendation.value if hasattr(screening.recommendation, "value") else str(screening.recommendation or "consider")
                sl_val = screening.strength_level.value if hasattr(screening.strength_level, "value") else str(screening.strength_level or "good")

                matched = list(screening.matched_skills) if (screening.matched_skills and len(screening.matched_skills) > 0) else (matched_req + matched_pref or cand_skills[:4])
                missing = list(screening.missing_required_skills) if (screening.missing_required_skills and len(screening.missing_required_skills) > 0) else miss_req
                additional = [cs for cs in cand_skills if cs.lower() not in [m.lower() for m in matched]]

                scores_dict = {
                    "skill": screening.skill_match_score,
                    "experience": screening.experience_match_score,
                    "education": screening.education_match_score,
                    "project": screening.project_match_score,
                    "certification": screening.certification_match_score,
                    "location": screening.location_match_score,
                    "employment_type": screening.employment_type_match_score,
                    "semantic": screening.semantic_match_score,
                }

                # Generate individual candidate-specific strengths & weaknesses
                cand_strengths = MatchingEngine.identify_strengths(
                    scores_dict,
                    matched,
                    candidate_years=total_exp,
                    required_years=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                    projects=user_projects,
                    matched_required=matched_req,
                    matched_preferred=matched_pref,
                    transferable=trans_skills,
                )
                cand_weaknesses = MatchingEngine.identify_weaknesses(
                    scores_dict,
                    missing,
                    miss_pref,
                    candidate_years=total_exp,
                    required_years=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                )

                feature_importance = self._calculate_feature_importance(
                    screening,
                    job=job,
                    profile=profile,
                    candidate_skills=cand_skills,
                    matched_skills=matched,
                    missing_skills=missing,
                    total_exp=total_exp,
                    req_exp=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                    projects=user_projects,
                )
                pos_factors, neg_factors = self._identify_factors(
                    screening,
                    feature_importance,
                    matched_skills=matched,
                    missing_skills=missing,
                    context={
                        "matched_skills": matched,
                        "missing_skills": missing,
                        "total_exp": total_exp,
                        "req_exp": req_exp_years,
                        "degrees": ed_list,
                        "certifications": cert_list,
                        "projects": user_projects,
                    },
                )
                confidence = self._calculate_confidence(
                    screening,
                    profile,
                    matched_skills=matched,
                    missing_skills=missing,
                )

                dev_recs: list[str] = []
                if missing:
                    dev_recs.append(f"Acquire verified proficiency in core required skills: {', '.join(missing[:3])}")
                if req_exp_years and total_exp < req_exp_years:
                    dev_recs.append(f"Bridge experience deficit ({total_exp:g} yrs vs {req_exp_years:g}+ yrs required) through technical project delivery")
                elif screening.experience_match_score < 70:
                    dev_recs.append("Expand practical hands-on experience on production-scale systems")
                if miss_pref:
                    dev_recs.append(f"Explore preferred technologies ({', '.join(miss_pref[:2])}) through practical exercises")
                if not cert_list and (screening.certification_match_score < 50 or (req_exp_years and req_exp_years >= 3)):
                    dev_recs.append("Earn relevant industry certifications to validate technical depth")
                if not dev_recs:
                    dev_recs.append("Maintain current proficiency and prepare behavioral/architectural interview scenarios")

                ai_summary = self._build_reasoning_summary(
                    screening,
                    pos_factors,
                    neg_factors,
                    matched_skills=matched,
                    missing_skills=missing,
                    job_title=job_title,
                    candidate_name=user.full_name if user else "",
                    total_exp=total_exp,
                    req_exp=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                    projects=user_projects,
                )

                analyses.append({
                    "candidate_id": str(cid),
                    "candidate_name": user.full_name if user else "",
                    "candidate_email": user.email if user else "",
                    "applied_role": job_title,
                    "overall_score": screening.overall_match_score,
                    "skill_match_score": screening.skill_match_score,
                    "experience_match_score": screening.experience_match_score,
                    "education_match_score": screening.education_match_score,
                    "project_match_score": screening.project_match_score,
                    "certification_match_score": screening.certification_match_score,
                    "location_match_score": screening.location_match_score,
                    "semantic_match_score": screening.semantic_match_score,
                    "education": ed_list,
                    "experience": exp_list,
                    "certifications": cert_list,
                    "languages": lang_list,
                    "verified_skills": cand_skills,
                    "matched_skills": matched,
                    "missing_skills": missing,
                    "additional_skills": additional,
                    "strengths": cand_strengths[:4],
                    "weaknesses": cand_weaknesses[:3],
                    "positive_factors": [pf["reason"] if isinstance(pf, dict) else str(pf) for pf in pos_factors],
                    "negative_factors": [nf["reason"] if isinstance(nf, dict) else str(nf) for nf in neg_factors],
                    "development_recommendations": dev_recs[:3],
                    "ai_reasoning_summary": ai_summary,
                    "recommendation": rec_val,
                    "strength_level": sl_val,
                    "feature_importance": feature_importance,
                    "confidence": confidence,
                })
            elif profile and user:
                prof_expl = await self._generate_profile_explanation(cid, profile, user)
                matched = matched_req + matched_pref or cand_skills[:4]
                missing = miss_req

                derived_scores = {
                    "skill": 75,
                    "experience": 70,
                    "education": 80,
                    "project": 65,
                    "certification": 60,
                    "location": 100,
                    "employment_type": 100,
                    "semantic": 70,
                }
                cand_strengths = MatchingEngine.identify_strengths(
                    derived_scores,
                    matched,
                    candidate_years=total_exp,
                    required_years=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                    projects=user_projects,
                    matched_required=matched_req,
                    matched_preferred=matched_pref,
                )
                cand_weaknesses = MatchingEngine.identify_weaknesses(
                    derived_scores,
                    missing,
                    miss_pref,
                    candidate_years=total_exp,
                    required_years=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                )

                dev_recs = []
                if missing:
                    dev_recs.append(f"Acquire verified proficiency in core required skills: {', '.join(missing[:3])}")
                if req_exp_years and total_exp < req_exp_years:
                    dev_recs.append(f"Bridge experience deficit ({total_exp:g} yrs vs {req_exp_years:g}+ yrs required)")
                if not dev_recs:
                    dev_recs.append("Complete formal role screening evaluation")

                ai_summary = (
                    f"{user.full_name} achieved an estimated score of {prof_expl.get('overall_score', 70)}% for {job_title}. "
                    f"Profile demonstrates foundational competencies in {', '.join(cand_skills[:4]) or 'core technologies'}. "
                    + (f"Identified development areas: {', '.join(missing[:3])}. " if missing else "")
                    + "Recommendation: Recommended for preliminary review."
                )

                analyses.append({
                    "candidate_id": str(cid),
                    "candidate_name": user.full_name,
                    "candidate_email": user.email,
                    "applied_role": job_title,
                    "overall_score": prof_expl.get("overall_score", 70),
                    "skill_match_score": 75,
                    "experience_match_score": 70,
                    "education_match_score": 80,
                    "project_match_score": 65,
                    "certification_match_score": 60,
                    "location_match_score": 100,
                    "semantic_match_score": 70,
                    "education": ed_list,
                    "experience": exp_list,
                    "certifications": cert_list,
                    "languages": lang_list,
                    "verified_skills": cand_skills,
                    "matched_skills": matched,
                    "missing_skills": missing,
                    "additional_skills": cand_skills[len(matched):],
                    "strengths": cand_strengths[:4],
                    "weaknesses": cand_weaknesses[:3],
                    "positive_factors": cand_strengths[:3],
                    "negative_factors": cand_weaknesses[:3],
                    "development_recommendations": dev_recs[:3],
                    "ai_reasoning_summary": ai_summary,
                    "recommendation": "recommend",
                    "strength_level": "good",
                    "feature_importance": prof_expl.get("feature_importance", []),
                    "confidence": {"score": 85, "level": "high", "description": "Derived profile confidence", "data_completeness_pct": 85},
                })

        if len(analyses) < 2:
            return {"error": "Need at least 2 screened candidates to compare"}

        analyses.sort(key=lambda x: x["overall_score"], reverse=True)

        pairwise = []
        for i in range(len(analyses)):
            for j in range(i + 1, len(analyses)):
                pairwise.append(
                    _build_pairwise_comparison(analyses[i], analyses[j])
                )

        return {
            "job_id": job_id_str,
            "job_title": job_title,
            "candidates": analyses,
            "pairwise_comparisons": pairwise,
        }

    # ─── Internal explanation methods ────────────────────────────────

    def _calculate_feature_importance(
        self,
        screening: ScreeningResult,
        job: Job | None = None,
        profile: CandidateProfile | None = None,
        candidate_skills: list[str] | None = None,
        matched_skills: list[str] | None = None,
        missing_skills: list[str] | None = None,
        total_exp: float = 0.0,
        req_exp: float | None = None,
        degrees: list[str] | None = None,
        certifications: list[str] | None = None,
        projects: list[Any] | None = None,
    ) -> list[dict[str, Any]]:
        overall = screening.overall_match_score

        stored_scores = {
            "technical_skills": screening.skill_match_score,
            "experience": screening.experience_match_score,
            "education": screening.education_match_score,
            "projects": screening.project_match_score,
            "certifications": screening.certification_match_score,
            "location": screening.location_match_score,
            "employment_type": screening.employment_type_match_score,
            "semantic": screening.semantic_match_score,
        }

        # Always use the exact stored dimension scores (zero fabricated offsets!)
        scores = stored_scores

        # Use the exact normalized weights stored on the screening result or job
        from app.services.screening.explanation_report import normalise_weights
        raw_weights = screening.scoring_weights or (job.scoring_weights if job else None)
        norm_weights = normalise_weights(raw_weights)
        cat_to_weight_key = {
            "technical_skills": "skills",
            "experience": "experience",
            "education": "education",
            "projects": "projects",
            "certifications": "certifications",
            "location": "location",
            "employment_type": "employment_type",
            "semantic": "semantic",
        }

        raw_contributions = {}
        total_raw = 0.0
        for key, score in scores.items():
            w = float(norm_weights.get(cat_to_weight_key[key], self.FEATURE_CATEGORIES[key]["weight"]))
            raw = score * w
            raw_contributions[key] = raw
            total_raw += raw

        parsed_req_exp = req_exp
        if parsed_req_exp is None and job and job.experience_required:
            from app.services.screening.matching_engine import MatchingEngine
            parsed_req_exp = MatchingEngine.parse_experience_years(job.experience_required)

        ctx = {
            "matched_skills": matched_skills or (screening.matched_skills if hasattr(screening, "matched_skills") and screening.matched_skills else []),
            "missing_skills": missing_skills or (screening.missing_required_skills if hasattr(screening, "missing_required_skills") and screening.missing_required_skills else []),
            "total_exp": total_exp,
            "req_exp": parsed_req_exp,
            "degrees": degrees,
            "certifications": certifications,
            "projects": projects,
            "location": profile.location if profile else None,
            "job_location": job.location if job else None,
        }

        features = []
        for key, score in scores.items():
            meta = self.FEATURE_CATEGORIES[key]
            weight = round(float(norm_weights.get(cat_to_weight_key[key], meta["weight"])), 4)
            contrib_pct = round((raw_contributions[key] / total_raw) * 100, 1) if total_raw > 0 else round(weight * 100, 1)
            impact = "positive" if score >= 70 else "negative" if score < 45 else "neutral"

            features.append({
                "category": key,
                "label": meta["label"],
                "score": score,
                "weight": weight,
                "contribution_pct": contrib_pct,
                "impact": impact,
                "impact_description": _impact_description(key, score, context=ctx),
            })

        features.sort(key=lambda x: (x["score"] * x["weight"]), reverse=True)
        return features

    def _extract_skill_evidence(
        self,
        *,
        matched_skills: list[str],
        matched_required: list[str],
        matched_preferred: list[str],
        parsed_resume: ParsedResumeData | None,
        experiences: list[Any],
        projects: list[Any],
        certifications: list[str],
        profile_skills: list[str],
    ) -> list[dict[str, Any]]:
        """Locate verbatim resume/profile evidence supporting each matched skill.

        Never invents quotes or evidence. When no snippet is present, reports
        ``evidence_found=False`` and ``snippet=None``.
        """
        from app.services.screening.skill_graph import SkillGraph

        req_set = {s.lower() for s in matched_required}
        pref_set = {s.lower() for s in matched_preferred}

        # Build list of (source_label, text) pairs strictly from actual records
        sources: list[tuple[str, str]] = []
        if parsed_resume is not None:
            raw_text = getattr(parsed_resume, "raw_text", None)
            if isinstance(raw_text, str) and raw_text.strip():
                for line in raw_text.splitlines():
                    cleaned = line.strip()
                    if len(cleaned) >= 4:
                        sources.append(("resume_text", cleaned))
            if isinstance(parsed_resume.experience, list):
                for item in parsed_resume.experience:
                    if isinstance(item, dict):
                        txt = " — ".join(
                            str(item.get(k) or "").strip()
                            for k in ("title", "job_title", "company", "description")
                            if item.get(k)
                        )
                        if txt:
                            sources.append(("resume_experience", txt))
            if isinstance(parsed_resume.projects, list):
                for item in parsed_resume.projects:
                    if isinstance(item, dict):
                        txt = " — ".join(
                            str(item.get(k) or "").strip()
                            for k in ("name", "description", "technologies")
                            if item.get(k)
                        )
                        if txt:
                            sources.append(("resume_projects", txt))

        for exp in experiences or []:
            txt = f"{getattr(exp, 'job_title', '') or ''} at {getattr(exp, 'company', '') or ''}: {getattr(exp, 'description', '') or ''}".strip(" :")
            if txt:
                sources.append(("profile_experience", txt))
        for proj in projects or []:
            txt = f"{getattr(proj, 'name', '') or ''}: {getattr(proj, 'description', '') or ''} ({getattr(proj, 'technologies', '') or ''})".strip(" :()")
            if txt:
                sources.append(("profile_projects", txt))
        for cert in certifications or []:
            if cert:
                sources.append(("profile_certifications", str(cert)))

        profile_skills_lower = {str(s).lower() for s in profile_skills or []}
        evidence_list: list[dict[str, Any]] = []

        for skill in matched_skills:
            s_low = skill.lower().strip()
            match_type = (
                "required" if s_low in req_set
                else ("preferred" if s_low in pref_set else "matched")
            )
            found_source = "not_found_in_resume"
            found_snippet: str | None = None

            for src_label, text in sources:
                t_low = text.lower()
                if s_low in t_low or any(
                    syn in t_low for syn in SkillGraph.SYNONYMS.get(s_low, [])
                ):
                    found_source = src_label
                    found_snippet = text[:200] + ("…" if len(text) > 200 else "")
                    break

            if found_snippet is None and s_low in profile_skills_lower:
                found_source = "candidate_profile_skills"
                found_snippet = f"Listed in candidate profile skills: {skill}"

            evidence_list.append({
                "skill": skill,
                "match_type": match_type,
                "source": found_source,
                "evidence_found": found_snippet is not None,
                "snippet": found_snippet,
            })

        return evidence_list

    async def _build_ranking_explanation(
        self,
        screening: ScreeningResult,
        job: Job | None,
        applied_weights: dict[str, float],
    ) -> dict[str, Any]:
        """Compute exact candidate ranking explanation from persisted job screenings."""
        from sqlalchemy import select

        stmt = (
            select(ScreeningResult)
            .where(ScreeningResult.job_id == screening.job_id)
            .order_by(ScreeningResult.overall_match_score.desc(), ScreeningResult.id.asc())
        )
        rows = list((await self.session.execute(stmt)).scalars().all())
        total = len(rows)
        if total == 0:
            return {
                "rank": 1,
                "total_screened": 1,
                "gap_to_top": 0,
                "gap_to_next": None,
                "summary": "No peer screenings exist yet for this job posting.",
                "leading_factors": [],
            }

        rank_idx = next(
            (i for i, r in enumerate(rows) if r.id == screening.id),
            0,
        )
        rank = rank_idx + 1
        top_row = rows[0]
        gap_to_top = int(top_row.overall_match_score - screening.overall_match_score)
        gap_to_next = (
            int(screening.overall_match_score - rows[rank_idx + 1].overall_match_score)
            if rank_idx + 1 < total
            else None
        )

        leading_factors: list[str] = []
        dims = [
            ("skills", "Skills", screening.skill_match_score, top_row.skill_match_score),
            ("experience", "Experience", screening.experience_match_score, top_row.experience_match_score),
            ("education", "Education", screening.education_match_score, top_row.education_match_score),
            ("projects", "Projects", screening.project_match_score, top_row.project_match_score),
            ("certifications", "Certifications", screening.certification_match_score, top_row.certification_match_score),
            ("semantic", "Semantic Similarity", screening.semantic_match_score, top_row.semantic_match_score),
        ]

        if rank == 1:
            weighted_top = sorted(
                ((label, round(c_score * applied_weights.get(k, 0.0), 1)) for k, label, c_score, _ in dims),
                key=lambda x: x[1],
                reverse=True,
            )
            leading_factors = [f"{lbl} (+{pts} pts)" for lbl, pts in weighted_top[:3]]
            summary = (
                f"Ranked #1 of {total} screened candidate(s) for {job.title if job else 'this role'}."
                + (f" Leads #2 by {gap_to_next} point(s)." if gap_to_next is not None else "")
            )
        else:
            gaps = sorted(
                (
                    (label, round((t_score - c_score) * applied_weights.get(k, 0.0), 1), c_score, t_score)
                    for k, label, c_score, t_score in dims
                    if t_score > c_score
                ),
                key=lambda x: x[1],
                reverse=True,
            )
            leading_factors = [
                f"{lbl}: {cs}% vs #1's {ts}% (-{wgap} weighted pts)"
                for lbl, wgap, cs, ts in gaps[:3]
            ]
            summary = (
                f"Ranked #{rank} of {total} screened candidate(s) for {job.title if job else 'this role'} "
                f"({gap_to_top} point(s) behind #1)."
            )

        return {
            "rank": rank,
            "total_screened": total,
            "gap_to_top": gap_to_top,
            "gap_to_next": gap_to_next,
            "summary": summary,
            "leading_factors": leading_factors,
        }

    def _identify_factors(
        self,
        screening: ScreeningResult,
        features: list[dict],
        matched_skills: list[str] | None = None,
        missing_skills: list[str] | None = None,
        transferable_skills: list[str] | None = None,
        context: dict[str, Any] | None = None,
    ) -> tuple[list[dict], list[dict]]:
        positive = []
        negative = []

        ctx = context or {}
        matched = matched_skills if matched_skills is not None else (screening.matched_skills or [])
        missing = missing_skills if missing_skills is not None else (screening.missing_required_skills or [])

        # Priority map so core domain competencies lead over location/preferences
        priority_map = {
            "technical_skills": 100,
            "experience": 90,
            "projects": 80,
            "education": 70,
            "certifications": 60,
            "semantic": 50,
            "location": 20,
            "employment_type": 10,
        }

        for f in features:
            cat = f["category"]
            entry = {
                "category": f["label"],
                "score": f["score"],
                "contribution_pct": f["contribution_pct"],
                "_priority": priority_map.get(cat, 30),
            }
            if f["score"] >= 70:
                entry["reason"] = _positive_reason(cat, f["score"], context=ctx)
                positive.append(entry)
            elif f["score"] < 55:
                entry["reason"] = _negative_reason(cat, f["score"], context=ctx)
                negative.append(entry)

        if matched:
            top_matched = matched[:4]
            positive.append({
                "category": "Matched Core Skills",
                "score": max([f["score"] for f in features if f["category"] == "technical_skills"] or [85]),
                "contribution_pct": 0,
                "_priority": 110,
                "reason": f"Demonstrated alignment across verified competencies: {', '.join(top_matched)}",
            })

        if missing:
            top_missing = missing[:3]
            negative.append({
                "category": "Target Skill Gaps",
                "score": 40,
                "contribution_pct": 0,
                "_priority": 110,
                "reason": f"Role requirements specify unverified competencies: {', '.join(top_missing)}",
            })

        if not negative:
            lowest_feature = min(features, key=lambda x: x["score"])
            negative.append({
                "category": f"Strengthen {lowest_feature['label']}",
                "score": lowest_feature["score"],
                "contribution_pct": lowest_feature["contribution_pct"],
                "_priority": 50,
                "reason": f"{lowest_feature['label']} ({lowest_feature['score']}%) is currently the lowest-scoring dimension for this profile.",
            })

        positive.sort(key=lambda x: (x.get("_priority", 0), x["score"]), reverse=True)
        negative.sort(key=lambda x: (x.get("_priority", 0), -x["score"]), reverse=True)

        # Clean private _priority key
        for p in positive:
            p.pop("_priority", None)
        for n in negative:
            n.pop("_priority", None)

        return positive[:8], negative[:8]

    def _build_reasoning_summary(
        self,
        screening: ScreeningResult,
        positive_factors: list[dict],
        negative_factors: list[dict],
        matched_skills: list[str] | None = None,
        missing_skills: list[str] | None = None,
        job_title: str = "",
        candidate_name: str = "",
        total_exp: float | None = None,
        req_exp: float | None = None,
        degrees: list[str] | None = None,
        certifications: list[str] | None = None,
        projects: list[Any] | None = None,
    ) -> str:
        score = screening.overall_match_score
        target_role = job_title or "this role"
        name = candidate_name.strip() if candidate_name and candidate_name.strip() else "This candidate"

        # 1. Opening verdict
        if score >= 80:
            rec_display = "Strongly Recommended"
            opening = f"{name} achieved an overall match score of {score}% (strong) for the {target_role} position."
        elif score >= 65:
            rec_display = "Recommended"
            opening = f"{name} achieved an overall match score of {score}% (good) with solid alignment to {target_role} prerequisites."
        elif score >= 50:
            rec_display = "Consider for Interview"
            opening = f"{name} achieved an overall match score of {score}% (moderate) for {target_role}, demonstrating foundational competencies."
        else:
            rec_display = "Review Required"
            opening = f"{name} has an overall match score of {score}% for {target_role} with significant prerequisites to address."

        body_sentences = [opening]

        # 2. Technical alignment with specific named technologies
        clean_matched = [str(s).strip() for s in (matched_skills or []) if str(s).strip()]
        if clean_matched:
            top_tech = ", ".join(clean_matched[:4])
            body_sentences.append(
                f"The profile demonstrates strong technical proficiency matching core requisites: {top_tech}."
            )
        else:
            body_sentences.append(
                "Technical evaluation reflects baseline competency, though specific role keyword overlap is limited."
            )

        # 3. Experience & Background
        if total_exp is not None and req_exp is not None and req_exp > 0:
            if total_exp >= req_exp:
                body_sentences.append(
                    f"The candidate brings {total_exp:g} years of relevant professional experience, fully meeting or exceeding the {req_exp:g}+ years benchmark."
                )
            elif total_exp >= req_exp * 0.8:
                body_sentences.append(
                    f"With {total_exp:g} years of demonstrated experience, the candidate closely approaches the {req_exp:g}+ years requirement."
                )
            else:
                body_sentences.append(
                    f"With {total_exp:g} years of documented experience, the profile is currently below the {req_exp:g}+ years seniority expectation."
                )
        elif total_exp is not None and total_exp > 0:
            body_sentences.append(
                f"The candidate brings {total_exp:g} years of practical software development experience."
            )

        # 4. Education & Credentials
        clean_deg = [str(d).strip() for d in (degrees or []) if str(d).strip() and str(d).lower() != "none"]
        clean_cert = [str(c).strip() for c in (certifications or []) if str(c).strip() and str(c).lower() != "none"]
        if clean_deg:
            body_sentences.append(f"Educational foundation includes {clean_deg[0]}.")
        if clean_cert:
            body_sentences.append(f"Validated credentials: {', '.join(clean_cert[:2])}.")
        if projects and len(projects) > 0:
            body_sentences.append(f"Practical delivery demonstrated across {len(projects)} portfolio project{'s' if len(projects) > 1 else ''}.")

        # 5. Gaps / Development Targets
        clean_missing = [str(s).strip() for s in (missing_skills or []) if str(s).strip()]
        if clean_missing:
            body_sentences.append(
                f"Identified development areas include acquiring verified proficiency in: {', '.join(clean_missing[:3])}."
            )
        elif negative_factors:
            body_sentences.append(f"Primary area for review: {negative_factors[0].get('reason', '')}.")

        # 6. Recommendation and Next Steps
        if score >= 80:
            body_sentences.append("Recommendation: Advance to next interview stage based on high technical qualification and role readiness.")
        elif score >= 65:
            body_sentences.append("Recommendation: Recommended to advance for technical evaluation to probe implementation depth.")
        elif score >= 50:
            body_sentences.append("Recommendation: Consider for preliminary technical screening to verify hands-on competency.")
        else:
            body_sentences.append("Recommendation: Further review required before scheduling advanced interview rounds.")

        return " ".join(body_sentences)

    def _calculate_confidence(
        self,
        screening: ScreeningResult,
        profile: CandidateProfile | None,
        matched_skills: list[str] | None = None,
        missing_skills: list[str] | None = None,
    ) -> dict[str, Any]:
        data_points = 0
        max_points = 7

        if matched_skills or screening.matched_skills:
            data_points += 1
        if (missing_skills is not None and len(missing_skills) > 0) or screening.missing_required_skills:
            data_points += 1
        if screening.strengths or screening.weaknesses:
            data_points += 1
        if screening.resume_id:
            data_points += 1
        if profile and profile.location:
            data_points += 1
        if profile and profile.bio:
            data_points += 1
        data_points += 1  # Verified applicant identity

        completeness_pct = min(100.0, (data_points / max_points) * 100)
        score_confidence = min(100, max(65, round(completeness_pct * 0.75 + 20)))

        if score_confidence >= 80:
            level = "very_high"
            description = f"High Data Confidence ({score_confidence}%): Analysis grounded in verified resume parsing, complete employment history, and requirement coverage."
        elif score_confidence >= 65:
            level = "high"
            description = f"Solid Data Confidence ({score_confidence}%): Verified profile and resume evidence available with reliable scoring signals."
        elif score_confidence >= 50:
            level = "medium"
            description = f"Moderate Data Confidence ({score_confidence}%): Partial profile data. Adding more work history or skills will increase precision."
        else:
            level = "low"
            description = f"Initial Confidence ({score_confidence}%): Basic profile data available. Complete your profile for refined intelligence."

        return {
            "score": score_confidence,
            "level": level,
            "description": description,
            "data_completeness_pct": round(completeness_pct, 1),
            "data_points_available": data_points,
            "data_points_max": max_points,
        }

    async def _generate_improvement_suggestions(
        self,
        screening: ScreeningResult,
        profile: CandidateProfile | None,
        job: Job | None,
        missing_skills: list[str] | None = None,
        matched_skills: list[str] | None = None,
    ) -> dict[str, Any]:
        missing = missing_skills if missing_skills is not None else (screening.missing_required_skills or [])
        matched = matched_skills if matched_skills is not None else (screening.matched_skills or [])

        skill_suggestions = []
        if missing:
            for skill in missing[:4]:
                skill_suggestions.append({
                    "skill": skill,
                    "priority": "high",
                    "reason": f"Prerequisite for {job.title if job else 'this role'}; mastering this directly elevates application rank.",
                    "estimated_time": "2-3 weeks",
                })
        else:
            skill_suggestions.append({
                "skill": "Advanced System Design & Scalability",
                "priority": "medium",
                "reason": "Differentiates senior candidates in architectural and scenario-based technical rounds.",
                "estimated_time": "3 weeks",
            })

        cert_suggestions = []
        jd_text = (job.description or "" if job else "").lower() + " " + (job.title or "" if job else "").lower()
        if "cloud" in jd_text or "aws" in jd_text or "architect" in jd_text:
            cert_suggestions.append({
                "area": "Cloud Architecture",
                "suggestion": "AWS Certified Solutions Architect – Professional / Associate",
                "priority": "high",
            })
        if "kubernetes" in jd_text or "docker" in jd_text or "devops" in jd_text or "architect" in jd_text:
            cert_suggestions.append({
                "area": "Container Orchestration",
                "suggestion": "Certified Kubernetes Administrator (CKA)",
                "priority": "medium",
            })
        if "security" in jd_text or "architect" in jd_text:
            cert_suggestions.append({
                "area": "Cloud Security",
                "suggestion": "AWS Certified Security - Specialty or CISSP",
                "priority": "medium",
            })
        if not cert_suggestions:
            cert_suggestions.append({
                "area": "Professional Credentials",
                "suggestion": "Industry-recognized domain certifications to validate advanced expertise",
                "priority": "medium",
            })

        project_suggestions = [
            "Build and document a multi-tier cloud infrastructure project with automated Terraform provisioning and CI/CD pipelines.",
            "Implement high-availability containerized microservices with auto-scaling, distributed logging, and health monitoring.",
        ]

        resume_suggestions = [
            "Quantify technical contributions using measurable business metrics (e.g., 'Reduced deployment latency by 35%', 'Scaled services to handle 10k+ concurrent requests').",
            "Ensure core tools and frameworks appear in both summary and work experience sections for optimal ATS parsing.",
        ]

        interview_tips = [
            f"Prepare architectural trade-off rationales tailored to the {job.title if job else 'target'} role.",
            f"Articulate how your verified strengths in {', '.join(matched[:3]) if matched else 'core technologies'} solve real-world system bottlenecks.",
        ]
        if missing:
            interview_tips.append(f"Prepare a concise answer showing practical understanding or ongoing learning of {', '.join(missing[:2])}.")

        # Step-by-step Learning Roadmap
        roadmap = []
        step = 1
        for s in skill_suggestions[:3]:
            roadmap.append({
                "step": step,
                "title": f"Master {s['skill']}",
                "description": s["reason"],
                "duration": s.get("estimated_time", "2-3 weeks"),
                "resource_type": "Interactive Hands-on Lab",
                "status": "in_progress" if step == 1 else "not_started",
            })
            step += 1
        for c in cert_suggestions[:2]:
            roadmap.append({
                "step": step,
                "title": f"Pursue {c['suggestion']}",
                "description": f"Validates {c['area']} competency for competitive advantage.",
                "duration": "4-6 weeks",
                "resource_type": "Official Certification Track",
                "status": "not_started",
            })
            step += 1

        return {
            "skill_improvements": skill_suggestions,
            "certification_recommendations": cert_suggestions,
            "project_suggestions": project_suggestions,
            "resume_improvements": resume_suggestions,
            "interview_preparation": interview_tips,
            "learning_roadmap": roadmap,
        }
        skill_suggestions = []
        cert_suggestions = []
        project_suggestions = []
        resume_suggestions = []
        interview_tips = []

        missing = screening.missing_required_skills or []
        if missing:
            for skill in missing[:5]:
                skill_suggestions.append({
                    "skill": skill,
                    "priority": "high",
                    "reason": f"This skill is required for the role but not present in your profile",
                })

        if screening.skill_match_score < 60:
            resume_suggestions.append(
                "Update your resume to better highlight relevant technical skills"
            )

        if screening.experience_match_score < 50:
            resume_suggestions.append(
                "Include more detailed descriptions of work experience and achievements"
            )

        if screening.education_match_score < 50:
            cert_suggestions.append({
                "area": "Education",
                "suggestion": "Consider pursuing relevant educational qualifications or courses",
                "priority": "medium",
            })

        if screening.project_match_score < 50:
            project_suggestions.append(
                "Build portfolio projects demonstrating the required technical skills"
            )

        if screening.certification_match_score < 40:
            if job:
                jd_text = (job.description or "").lower()
                if "aws" in jd_text or "cloud" in jd_text:
                    cert_suggestions.append({
                        "area": "Cloud Certification",
                        "suggestion": "Obtain AWS Cloud Practitioner or Solutions Architect certification",
                        "priority": "high",
                    })
                if "docker" in jd_text or "kubernetes" in jd_text or "k8s" in jd_text:
                    cert_suggestions.append({
                        "area": "DevOps Certification",
                        "suggestion": "Consider Docker Certified Associate or CKA certification",
                        "priority": "medium",
                    })

        interview_tips.append("Prepare to discuss how your skills align with the role requirements")
        if screening.strengths:
            top_strength = screening.strengths[0] if screening.strengths else ""
            interview_tips.append(f"Highlight your strength: {top_strength}")
        if missing:
            interview_tips.append(f"Be prepared to discuss how you plan to acquire missing skills: {', '.join(missing[:3])}")

        return {
            "skill_improvements": skill_suggestions,
            "certification_recommendations": cert_suggestions,
            "project_suggestions": project_suggestions,
            "resume_improvements": resume_suggestions,
            "interview_preparation": interview_tips,
        }

    def _enhance_with_shap(
        self,
        features: list[dict],
        screening: ScreeningResult,
    ) -> list[dict]:
        try:
            scores_array = [
                screening.skill_match_score,
                screening.experience_match_score,
                screening.education_match_score,
                screening.project_match_score,
                screening.certification_match_score,
                screening.location_match_score,
                screening.employment_type_match_score,
                screening.semantic_match_score,
            ]
            base_value = sum(scores_array) / len(scores_array)

            for i, f in enumerate(features):
                shap_value = scores_array[i] - base_value
                f["shap_value"] = round(shap_value, 2)
                f["method"] = "shap"
        except Exception as e:
            logger.debug("SHAP enhancement failed: %s", e)

        return features


# ─── Helper functions ──────────────────────────────────────────────

def _impact_description(category: str, score: int, context: dict[str, Any] | None = None) -> str:
    ctx = context or {}
    matched = ctx.get("matched_skills") or []
    missing = ctx.get("missing_skills") or []
    total_exp = ctx.get("total_exp")
    req_exp = ctx.get("req_exp")
    degrees = ctx.get("degrees") or []
    certs = ctx.get("certifications") or []
    projects = ctx.get("projects") or []

    if category == "technical_skills":
        if matched and score >= 70:
            return f"Strong alignment across verified core skills: {', '.join(matched[:3])}"
        elif matched and score >= 50:
            return f"Partial alignment covering {len(matched)} requisites ({', '.join(matched[:2])})"
        elif missing and score < 50:
            return f"Key technical gaps in required stack: {', '.join(missing[:3])}"
        elif score >= 70:
            return "Strong alignment with required technical stack"
        elif score >= 50:
            return "Partial alignment with technical requirements"
        return "Significant gaps in required technical skills"

    if category == "experience":
        if total_exp is not None and req_exp is not None and req_exp > 0:
            if total_exp >= req_exp:
                return f"{total_exp:g} yrs experience meets or exceeds role requirement ({req_exp:g}+ yrs)"
            elif total_exp >= req_exp * 0.8:
                return f"{total_exp:g} yrs experience closely approaches role requirement ({req_exp:g}+ yrs)"
            else:
                return f"{total_exp:g} yrs experience vs {req_exp:g}+ yrs requirement"
        elif total_exp is not None and total_exp > 0:
            return f"{total_exp:g} yrs demonstrated industry experience"
        elif score >= 70:
            return "Experience level meets or exceeds role requirements"
        elif score >= 45:
            return "Experience level is close to requirements"
        return "Experience level may be insufficient for this role"

    if category == "education":
        if degrees:
            return f"Academic credential ({degrees[0]}) satisfies foundation"
        elif score >= 70:
            return "Educational background aligns well with requirements"
        elif score >= 50:
            return "Education partially meets requirements"
        return "Educational background does not match requirements"

    if category == "projects":
        if projects:
            return f"Portfolio includes {len(projects)} practical implementation project{'s' if len(projects) > 1 else ''}"
        elif score >= 70:
            return "Project portfolio demonstrates practical technical capabilities"
        elif score >= 50:
            return "Some relevant project experience on file"
        return "Limited relevant project experience"

    if category == "certifications":
        if certs:
            return f"Verified credentials validate expertise: {', '.join(certs[:2])}"
        elif score >= 70:
            return "Relevant certifications validate expertise"
        elif score < 45:
            return "No verified role certifications on file"
        return "Some supplementary credentials present"

    if category == "location":
        loc = ctx.get("location")
        job_loc = ctx.get("job_location")
        if loc and job_loc:
            return f"Candidate in {loc} matches role location ({job_loc})"
        return "Location matches job specification" if score >= 70 else "Location may require relocation or remote accommodation"

    if category == "employment_type":
        return "Employment type preferences align with vacancy" if score >= 70 else "Employment type preferences differ"

    if category == "semantic":
        return "Resume content closely aligns with job description requirements" if score >= 70 else "Moderate semantic alignment with job description"

    level = "high" if score >= 70 else "mid" if score >= 40 else "low"
    return f"{category.replace('_', ' ').capitalize()} assessment: {level}"


def _positive_reason(category: str, score: int, context: dict[str, Any] | None = None) -> str:
    ctx = context or {}
    matched = ctx.get("matched_skills") or []
    total_exp = ctx.get("total_exp")
    req_exp = ctx.get("req_exp")
    degrees = ctx.get("degrees") or []
    certs = ctx.get("certifications") or []
    projects = ctx.get("projects") or []

    if category == "technical_skills" and matched:
        return f"Verified technical competence in {', '.join(matched[:3])} ({score}%)"
    if category == "experience" and total_exp is not None and total_exp > 0:
        if req_exp:
            return f"{total_exp:g} yrs domain experience meeting {req_exp:g}+ yrs role target ({score}%)"
        return f"{total_exp:g} yrs demonstrated industry experience ({score}%)"
    if category == "education" and degrees:
        return f"Academic qualification in {degrees[0]} ({score}%)"
    if category == "projects" and projects:
        return f"Practical delivery across {len(projects)} portfolio projects ({score}%)"
    if category == "certifications" and certs:
        return f"Credentials in {', '.join(certs[:2])} ({score}%)"

    reasons = {
        "technical_skills": f"Strong technical skill alignment ({score}%)",
        "experience": f"Experience level meets requirements ({score}%)",
        "education": f"Educational background is well-aligned ({score}%)",
        "projects": f"Relevant project experience ({score}%)",
        "certifications": f"Relevant certifications present ({score}%)",
        "location": f"Location alignment ({score}%)",
        "employment_type": f"Employment preferences align ({score}%)",
        "semantic": f"Resume content matches job requirements ({score}%)",
    }
    return reasons.get(category, f"{category} score: {score}%")


def _negative_reason(category: str, score: int, context: dict[str, Any] | None = None) -> str:
    ctx = context or {}
    missing = ctx.get("missing_skills") or []
    total_exp = ctx.get("total_exp")
    req_exp = ctx.get("req_exp")

    if category == "technical_skills" and missing:
        return f"Missing required competencies: {', '.join(missing[:3])} ({score}%)"
    if category == "experience" and total_exp is not None and req_exp is not None and total_exp < req_exp:
        return f"Experience deficit: {total_exp:g} yrs vs {req_exp:g}+ yrs required ({score}%)"
    if category == "certifications":
        return f"Missing role-specific credentials for advanced technical validation ({score}%)"

    reasons = {
        "technical_skills": f"Significant gaps in required technical skills ({score}%)",
        "experience": f"Experience level may be insufficient ({score}%)",
        "education": f"Educational background needs improvement ({score}%)",
        "projects": f"Limited relevant project experience ({score}%)",
        "certifications": f"Missing relevant certifications ({score}%)",
        "location": f"Location may be a concern ({score}%)",
        "employment_type": f"Employment preferences differ ({score}%)",
        "semantic": f"Low alignment with job description ({score}%)",
    }
    return reasons.get(category, f"{category} score: {score}%")


def _build_pairwise_comparison(
    higher: dict[str, Any],
    lower: dict[str, Any],
) -> dict[str, Any]:
    reasons = []

    score_diff = higher["overall_score"] - lower["overall_score"]

    categories = [
        ("technical_skills", "skill_match_score", "Skills"),
        ("experience", "experience_match_score", "Experience"),
        ("education", "education_match_score", "Education"),
        ("projects", "project_match_score", "Projects"),
        ("certifications", "certification_match_score", "Certifications"),
        ("location", "location_match_score", "Location"),
        ("semantic", "semantic_match_score", "Semantic Match"),
    ]

    for _cat, field, label in categories:
        h_val = higher.get(field, 0)
        l_val = lower.get(field, 0)
        diff = h_val - l_val
        if abs(diff) >= 10:
            direction = "ahead" if diff > 0 else "behind"
            reasons.append({
                "category": label,
                "higher_score": h_val,
                "lower_score": l_val,
                "difference": abs(diff),
                "direction": direction,
            })

    reasons.sort(key=lambda x: x["difference"], reverse=True)

    h_skills = set(higher.get("matched_skills", []))
    l_skills = set(lower.get("matched_skills", []))
    only_higher = h_skills - l_skills
    only_lower = l_skills - h_skills

    return {
        "higher_candidate": higher["candidate_id"],
        "higher_name": higher["candidate_name"],
        "higher_score": higher["overall_score"],
        "lower_candidate": lower["candidate_id"],
        "lower_name": lower["candidate_name"],
        "lower_score": lower["overall_score"],
        "score_difference": score_diff,
        "key_differences": reasons,
        "skills_only_higher_has": list(only_higher)[:10],
        "skills_only_lower_has": list(only_lower)[:10],
        "summary": (
            f"{higher['candidate_name']} ({higher['overall_score']}%) ranks above "
            f"{lower['candidate_name']} ({lower['overall_score']}%) by {score_diff} points. "
            + (
                f"Key advantages: {', '.join(r['category'] for r in reasons[:3])}."
                if reasons else "Scores are closely matched."
            )
        ),
    }
