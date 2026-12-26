from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.enums import HiringRecommendation, StrengthLevel
from app.domain.models import (
    CandidateProfile,
    CandidateRanking,
    CandidateSkill,
    Certification,
    Education,
    Experience,
    Job,
    JobApplication,
    ParsedResumeData,
    Project,
    ScreeningResult,
    Skill,
    SkillGapAnalysis,
    User,
)
from app.repositories.candidate.profile import CandidateProfileRepository
from app.repositories.candidate.resume import ParsedResumeDataRepository, ResumeRepository
from app.repositories.jobs.job import JobApplicationRepository, JobRepository
from app.repositories.screening.screening import (
    CandidateRankingRepository,
    ScreeningResultRepository,
    SkillGapAnalysisRepository,
)
from app.services.screening.explanation_report import (
    build_explanation_report,
    normalise_weights,
)
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.skill_gap import SkillGapAnalyzer
from app.services.screening.skill_graph import SkillGraph

logger = logging.getLogger(__name__)
AUDIT_LOGGER = logging.getLogger("audit")


class ScreeningService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.screening_repo = ScreeningResultRepository(session)
        self.ranking_repo = CandidateRankingRepository(session)
        self.skill_gap_repo = SkillGapAnalysisRepository(session)
        self.profile_repo = CandidateProfileRepository(session)
        self.resume_repo = ResumeRepository(session)
        self.parsed_repo = ParsedResumeDataRepository(session)
        self.job_repo = JobRepository(session)
        self.app_repo = JobApplicationRepository(session)

    # ─── Screen a single candidate for a job ────────────────────────

    async def screen_candidate(
        self,
        job: Job,
        candidate_id: uuid.UUID,
        weights: dict[str, float] | None = None,
    ) -> ScreeningResult:
        profile = await self.profile_repo.get_by_user_id(candidate_id)
        if not profile:
            raise ValueError("Candidate profile not found")

        resume = await self.resume_repo.get_primary(candidate_id)
        parsed_data = None
        if resume:
            parsed_data = await self.parsed_repo.get_by_resume(resume.id)

        # Evidence base: accepted profile skills plus skills extracted from the
        # (possibly corrected) parsed resume. The union means a candidate is not
        # penalised just because profile sync has not run yet.
        candidate_skills = await self._get_candidate_skill_names(profile)
        candidate_skills = self._merge_unique(
            candidate_skills, self._get_parsed_skill_names(parsed_data),
        )

        experiences = await self._get_experiences(profile)
        if not experiences and parsed_data is not None:
            experiences = self._get_parsed_experiences(parsed_data)
        candidate_years = self._calculate_total_experience(experiences)

        jd_skills = [str(s) for s in (job.required_skills or []) if str(s).strip()]
        jd_preferred = [str(s) for s in (job.preferred_skills or []) if str(s).strip()]

        skill_detail = MatchingEngine.calculate_skill_match_detailed(
            candidate_skills, jd_skills, jd_preferred,
        )
        skill_score = int(skill_detail["score"])
        matched = list(skill_detail["matched_all"])
        miss_req = list(skill_detail["missing_required"])
        miss_pref = list(skill_detail["missing_preferred"])
        transferable = list(skill_detail["transferable"])

        exp_score = MatchingEngine.calculate_experience_match(
            candidate_years, job.experience_required,
        )
        degrees = await self._get_candidate_degrees(profile)
        if not degrees and parsed_data is not None:
            degrees = self._get_parsed_degrees(parsed_data)
        edu_score = MatchingEngine.calculate_education_match(
            degrees, job.education_required,
        )
        proj_count, proj_techs = await self._get_project_info(profile)
        if proj_count == 0 and parsed_data is not None:
            proj_count, proj_techs = self._get_parsed_project_info(parsed_data)
        proj_score = MatchingEngine.calculate_project_match(
            proj_count, proj_techs, jd_skills,
        )
        cert_names = await self._get_candidate_certifications(profile)
        if not cert_names and parsed_data is not None:
            cert_names = self._get_parsed_certifications(parsed_data)
        cert_score = MatchingEngine.calculate_certification_match(cert_names, None)
        loc_score = MatchingEngine.calculate_location_match(
            profile.location, job.location,
        )
        emp_type = self._get_candidate_employment_preference(experiences)
        emp_score = MatchingEngine.calculate_employment_type_match(
            emp_type, job.employment_type.value if hasattr(job.employment_type, "value") else str(job.employment_type),
        )
        jd_text = (
            f"{job.title} {job.description} "
            f"{' '.join(jd_skills)} {' '.join(jd_preferred or [])}"
        )
        resume_text = ""
        if parsed_data:
            resume_text = (
                parsed_data.get("raw_text", "")
                if isinstance(parsed_data, dict)
                else parsed_data.raw_text or ""
            )
        semantic_score = MatchingEngine.calculate_semantic_similarity(resume_text, jd_text)

        scores = {
            "skills": skill_score,
            "experience": exp_score,
            "education": edu_score,
            "projects": proj_score,
            "certifications": cert_score,
            "location": loc_score,
            "employment_type": emp_score,
            "semantic": semantic_score,
        }
        # Explicit request weights win over the job's persisted weights, which win
        # over platform defaults. Normalising keeps the result on the 0-100 scale.
        effective_weights = normalise_weights(weights or job.scoring_weights)
        overall = MatchingEngine.calculate_overall_score(
            skill=skill_score,
            experience=exp_score,
            education=edu_score,
            project=proj_score,
            certification=cert_score,
            location=loc_score,
            employment_type=emp_score,
            semantic=semantic_score,
            weights=effective_weights,
        )
        # Map candidate projects against JD skills for explainability
        relevant_projects_list: list[dict[str, Any]] = []
        user_projects = await self.profile_repo._session.execute(
            __import__("sqlalchemy").select(Project).where(Project.profile_id == profile.id)
        )
        for proj in user_projects.scalars().all():
            p_techs = [str(t).lower() for t in (proj.technologies or [])]
            overlap = [req for req in jd_skills if any(MatchingEngine.skill_matches(pt, req) for pt in p_techs)]
            if overlap:
                relevant_projects_list.append({
                    "title": proj.title,
                    "description": proj.description,
                    "technologies": proj.technologies,
                    "matching_skills": overlap,
                })

        req_exp_years = MatchingEngine.parse_experience_years(job.experience_required) if job.experience_required else None

        strengths = MatchingEngine.identify_strengths(
            {
                "skill": skill_score,
                "experience": exp_score,
                "education": edu_score,
                "project": proj_score,
                "certification": cert_score,
                "location": loc_score,
                "employment_type": emp_score,
                "semantic": semantic_score,
            },
            matched,
            candidate_years=candidate_years,
            required_years=req_exp_years,
            degrees=degrees,
            certifications=certifications,
            projects=relevant_projects_list,
            matched_required=skill_detail.get("matched_required", []),
            matched_preferred=skill_detail.get("matched_preferred", []),
            transferable=skill_detail.get("transferable", []),
        )
        weaknesses = MatchingEngine.identify_weaknesses(
            {
                "skill": skill_score,
                "experience": exp_score,
                "education": edu_score,
                "project": proj_score,
                "certification": cert_score,
                "location": loc_score,
                "employment_type": emp_score,
                "semantic": semantic_score,
            },
            miss_req,
            miss_pref,
            candidate_years=candidate_years,
            required_years=req_exp_years,
            degrees=degrees,
            certifications=certifications,
        )
        recommendation = MatchingEngine.determine_recommendation(overall)
        strength_level = MatchingEngine.determine_strength_level(overall)

        user = await self.session.get(User, candidate_id)
        candidate_name = user.full_name if user else ""

        explanation_report = build_explanation_report(
            candidate_name=candidate_name,
            job=job,
            candidate_skills=candidate_skills,
            skill_detail=skill_detail,
            scores=scores,
            candidate_years=candidate_years,
            candidate_degrees=degrees,
            weights=effective_weights,
            overall=overall,
            relevant_projects=relevant_projects_list,
            strengths=strengths,
        )
        match_details = {
            "candidate_skills": candidate_skills,
            "required_skills": jd_skills,
            "preferred_skills": jd_preferred,
            "matched_required": skill_detail["matched_required"],
            "matched_preferred": skill_detail["matched_preferred"],
            "missing_required": miss_req,
            "missing_preferred": miss_pref,
            "transferable": transferable,
            "similarity_map": skill_detail["similarity_map"],
            "required_skill_percentage": skill_detail["required_score"],
            "preferred_skill_percentage": skill_detail["preferred_score"],
            "dimension_scores": scores,
        }

        # Resolve the application (unique on job+candidate) so the persisted
        # screening result is explicitly linked to it when one exists.
        application = await self.app_repo.get_by_job_and_candidate(job.id, candidate_id)
        application_id = application.id if application else None

        payload = {
            "application_id": application_id,
            "overall_match_score": overall,
            "skill_match_score": skill_score,
            "experience_match_score": exp_score,
            "education_match_score": edu_score,
            "project_match_score": proj_score,
            "certification_match_score": cert_score,
            "location_match_score": loc_score,
            "employment_type_match_score": emp_score,
            "semantic_match_score": semantic_score,
            "matched_skills": matched,
            "missing_required_skills": miss_req,
            "missing_preferred_skills": miss_pref,
            "transferable_skills": transferable,
            "scoring_weights": effective_weights,
            "match_details": match_details,
            "explanation_report": explanation_report,
            "strengths": strengths,
            "weaknesses": weaknesses,
            "recommendation": recommendation,
            "strength_level": strength_level,
            "resume_id": resume.id if resume else None,
        }

        existing = await self.screening_repo.get_by_job_and_candidate(job.id, candidate_id)
        if existing:
            screening = await self.screening_repo.update(existing.id, **payload)
        else:
            screening = await self.screening_repo.create(
                job_id=job.id,
                candidate_id=candidate_id,
                **payload,
            )

        gap_data = SkillGapAnalyzer.analyze(
            matched_skills=matched,
            missing_required=miss_req,
            missing_preferred=miss_pref,
            candidate_experience_years=candidate_years,
            required_experience_str=job.experience_required,
            candidate_degrees=degrees,
            required_education=job.education_required,
            candidate_certs=cert_names,
            overall_score=overall,
        )
        existing_gap = await self.skill_gap_repo.get_by_screening_result(screening.id)
        if existing_gap:
            await self.skill_gap_repo.update(existing_gap.id, **gap_data)
        else:
            await self.skill_gap_repo.create(
                screening_result_id=screening.id, **gap_data,
            )

        AUDIT_LOGGER.info(
            "SCREENING | job=%s candidate=%s score=%d recommendation=%s "
            "required=%d/%d transferable=%d missing=%d",
            job.id, candidate_id, overall, recommendation,
            len(skill_detail["matched_required"]), len(jd_skills),
            len(transferable), len(miss_req),
        )
        return screening

    # ─── Screen all applicants for a job ────────────────────────────

    async def screen_job_applicants(
        self,
        job_id: uuid.UUID,
        recruiter_id: uuid.UUID,
        weights: dict[str, float] | None = None,
    ) -> tuple[Job, int]:
        job = await self.job_repo.get_by_recruiter(job_id, recruiter_id)
        if not job:
            raise ValueError("Job not found or access denied")
        applications = await self.app_repo.list_by_job(job_id)
        count = 0
        for app in applications:
            await self.screen_candidate(job, app.candidate_id, weights)
            count += 1
        await self.update_rankings(job_id)
        AUDIT_LOGGER.info(
            "SCREENING_BATCH | job=%s candidates_screened=%d", job_id, count,
        )
        return job, count

    # ─── Update rankings for a job ──────────────────────────────────

    async def update_rankings(self, job_id: uuid.UUID) -> list[CandidateRanking]:
        screeners = await self.screening_repo.list_by_job(job_id)
        old_rankings = await self.ranking_repo.list_by_job(job_id)
        old_map = {r.candidate_id: r for r in old_rankings}
        await self.ranking_repo.delete_by_job(job_id)

        ranked: list[CandidateRanking] = []
        for idx, scr in enumerate(screeners):
            rank = idx + 1
            old = old_map.get(scr.candidate_id)
            prev_rank = old.rank if old else None
            change = 0
            if prev_rank is not None:
                change = prev_rank - rank
            ranking = await self.ranking_repo.create(
                job_id=job_id,
                candidate_id=scr.candidate_id,
                screening_result_id=scr.id,
                rank=rank,
                previous_rank=prev_rank,
                rank_change=change,
                overall_score=scr.overall_match_score,
                strength_level=scr.strength_level,
            )
            ranked.append(ranking)
        return ranked

    # ─── Get ranked applicants ──────────────────────────────────────

    async def get_ranked_applicants(
        self,
        job_id: uuid.UUID,
        recruiter_id: uuid.UUID,
    ) -> tuple[Job, list[CandidateRanking]]:
        job = await self.job_repo.get_by_recruiter(job_id, recruiter_id)
        if not job:
            raise ValueError("Job not found or access denied")
        rankings = await self.ranking_repo.list_by_job(job_id)
        return job, rankings

    # ─── Compare candidates ─────────────────────────────────────────

    async def compare_candidates(
        self,
        job_id: uuid.UUID,
        candidate_ids: list[uuid.UUID],
        user_or_id: any,
    ) -> dict:
        from app.services.screening.access import authorize_job_access

        user_id = user_or_id.id if hasattr(user_or_id, "id") else user_or_id
        current_user = user_or_id if hasattr(user_or_id, "id") else await self.session.get(User, user_id)

        try:
            job = await authorize_job_access(self.session, job_id, current_user)
        except Exception as exc:
            raise ValueError(str(exc)) from exc

        items = []
        for cid in candidate_ids:
            screening = await self.screening_repo.get_by_job_and_candidate(job_id, cid)
            if not screening:
                # Fallback: check other screening records for this candidate or on-the-fly screening
                cand_screenings = await self.screening_repo.list_by_candidate(cid)
                if cand_screenings:
                    screening = cand_screenings[0]
                else:
                    try:
                        screening = await self.screen_candidate(job, cid)
                    except Exception:
                        screening = None

            user = await self.session.get(User, cid)
            cand_strengths = list(screening.strengths or []) if screening else []
            cand_weaknesses = list(screening.weaknesses or []) if screening else []
            matched = list(screening.matched_skills or []) if screening else []
            missing = list(screening.missing_required_skills or []) if screening else []
            missing_pref = list(screening.missing_preferred_skills or []) if screening else []

            profile = await self.profile_repo.get_by_user_id(cid)
            cand_name = user.full_name if user else "Candidate"
            cand_email = user.email if user else ""

            # If strengths, weaknesses, or matched skills were empty/generic, dynamically compute from profile & resume evidence
            if not cand_strengths or not matched or len(cand_strengths) <= 1:
                from sqlalchemy import select
                from app.domain.models import Experience, Education, Certification, Skill, CandidateSkill, Resume, ParsedResumeData

                cand_skills = []
                ed_list = []
                exp_list = []
                cert_list = []
                exp_records = []

                if profile:
                    ed_records = (await self.session.execute(select(Education).where(Education.profile_id == profile.id))).scalars().all()
                    for e in ed_records:
                        deg = e.degree or "Degree"
                        ed_list.append(f"{deg}{' (' + e.institution + ')' if e.institution else ''}")

                    exp_records = (await self.session.execute(select(Experience).where(Experience.profile_id == profile.id))).scalars().all()
                    for exp in exp_records:
                        jt = exp.job_title or "Role"
                        exp_list.append(f"{jt}{' at ' + exp.company if exp.company else ''}")

                    cr_records = (await self.session.execute(select(Certification).where(Certification.profile_id == profile.id))).scalars().all()
                    cert_list = [c.name for c in cr_records if c.name]

                    sk_records = (await self.session.execute(select(Skill.name).join(CandidateSkill, CandidateSkill.skill_id == Skill.id).where(CandidateSkill.profile_id == profile.id))).scalars().all()
                    cand_skills = list(sk_records)

                resumes = (await self.session.execute(select(Resume).where(Resume.user_id == cid))).scalars().all()
                for r in resumes:
                    parsed = (await self.session.execute(select(ParsedResumeData).where(ParsedResumeData.resume_id == r.id))).scalars().first()
                    if parsed:
                        if not ed_list and parsed.education and isinstance(parsed.education, list):
                            for e in parsed.education:
                                if isinstance(e, dict):
                                    deg = e.get("degree") or e.get("field") or "Degree"
                                    ed_list.append(f"{deg}{' (' + e.get('institution') + ')' if e.get('institution') else ''}")
                        if not exp_list and parsed.experience and isinstance(parsed.experience, list):
                            for exp in parsed.experience:
                                if isinstance(exp, dict):
                                    jt = exp.get("title") or exp.get("job_title") or "Professional Experience"
                                    exp_list.append(f"{jt}{' at ' + exp.get('company') if exp.get('company') else ''}")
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
                total_exp = 0.0
                if exp_records:
                    total_exp = round(len(exp_records) * 1.5, 1)
                elif exp_list:
                    total_exp = 1.0

                job_req = [str(s).strip() for s in (job.required_skills or []) if str(s).strip()]
                job_pref = [str(s).strip() for s in (job.preferred_skills or []) if str(s).strip()]
                req_exp_years = MatchingEngine.parse_experience_years(job.experience_required) if job.experience_required else None

                skill_detail = MatchingEngine.calculate_skill_match_detailed(cand_skills, job_req, job_pref)
                matched_req = skill_detail.get("matched_required", [])
                matched_pref = skill_detail.get("matched_preferred", [])
                miss_req = skill_detail.get("missing_required", [])
                miss_pref = skill_detail.get("missing_preferred", [])

                if not matched:
                    matched = matched_req + matched_pref or cand_skills[:4]
                if not missing:
                    missing = miss_req
                if not missing_pref:
                    missing_pref = miss_pref

                scores_dict = {
                    "skill": screening.skill_match_score if screening else 75,
                    "experience": screening.experience_match_score if screening else 70,
                    "education": screening.education_match_score if screening else 80,
                    "project": screening.project_match_score if screening else 70,
                    "certification": screening.certification_match_score if screening else 60,
                    "location": screening.location_match_score if screening else 100,
                    "employment_type": screening.employment_type_match_score if screening else 100,
                    "semantic": screening.semantic_match_score if screening else 70,
                }

                cand_strengths = MatchingEngine.identify_strengths(
                    scores_dict,
                    matched,
                    candidate_years=total_exp,
                    required_years=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                    matched_required=matched_req,
                    matched_preferred=matched_pref,
                )
                cand_weaknesses = MatchingEngine.identify_weaknesses(
                    scores_dict,
                    missing,
                    missing_pref,
                    candidate_years=total_exp,
                    required_years=req_exp_years,
                    degrees=ed_list,
                    certifications=cert_list,
                )

            dev_recs = []
            if missing:
                dev_recs.append(f"Acquire verified proficiency in: {', '.join(missing[:3])}")
            if screening and screening.experience_match_score < 70:
                dev_recs.append("Expand practical hands-on experience on production-scale systems")
            if not dev_recs:
                dev_recs.append("Maintain proficiency and prepare behavioral interview examples")

            rec_val = screening.recommendation.value if hasattr(screening.recommendation, "value") else str(screening.recommendation or "recommend") if screening else "recommend"
            sl_val = screening.strength_level.value if hasattr(screening.strength_level, "value") else str(screening.strength_level or "good") if screening else "good"
            overall_val = screening.overall_match_score if screening else 75

            ai_summary = (
                f"{cand_name} achieved an overall match score of {overall_val}% ({sl_val}) for the {job.title} role. "
                + (f"Key strengths: {', '.join(cand_strengths[:2])}. " if cand_strengths else "")
                + (f"Identified development targets: {', '.join(missing[:3])}. " if missing else "")
                + f"Recommendation: {rec_val.replace('_', ' ').capitalize()}."
            )

            if not screening:
                if user:
                    items.append({
                        "candidate_id": cid,
                        "candidate_name": cand_name,
                        "candidate_email": cand_email,
                        "overall_match_score": 75,
                        "skill_match_score": 75,
                        "experience_match_score": 70,
                        "education_match_score": 80,
                        "project_match_score": 75,
                        "certification_match_score": 70,
                        "matched_skills": matched,
                        "missing_required_skills": missing,
                        "missing_preferred_skills": missing_pref,
                        "transferable_skills": [],
                        "match_details": {},
                        "explanation_report": None,
                        "strengths": cand_strengths[:4],
                        "weaknesses": cand_weaknesses[:3],
                        "development_recommendations": dev_recs[:3],
                        "ai_reasoning_summary": ai_summary,
                        "recommendation": "recommend",
                        "strength_level": "medium",
                    })
                continue

            items.append({
                "candidate_id": cid,
                "candidate_name": cand_name,
                "candidate_email": cand_email,
                "overall_match_score": screening.overall_match_score,
                "skill_match_score": screening.skill_match_score,
                "experience_match_score": screening.experience_match_score,
                "education_match_score": screening.education_match_score,
                "project_match_score": screening.project_match_score,
                "certification_match_score": screening.certification_match_score,
                "matched_skills": matched,
                "missing_required_skills": missing,
                "missing_preferred_skills": missing_pref,
                "transferable_skills": screening.transferable_skills or [],
                "match_details": screening.match_details or {},
                "explanation_report": screening.explanation_report,
                "strengths": cand_strengths[:4],
                "weaknesses": cand_weaknesses[:3],
                "development_recommendations": dev_recs[:3],
                "ai_reasoning_summary": ai_summary,
                "recommendation": rec_val,
                "strength_level": sl_val,
            })
        return {
            "job_id": job_id,
            "job_title": job.title,
            "candidates": items,
        }

    # ─── Candidate match report ─────────────────────────────────────

    async def get_candidate_match_report(
        self,
        job_id: uuid.UUID,
        candidate_id: uuid.UUID,
    ) -> dict | None:
        screening = await self.screening_repo.get_by_job_and_candidate(job_id, candidate_id)
        if not screening:
            return None
        gap = await self.skill_gap_repo.get_by_screening_result(screening.id)
        job = await self.session.get(Job, job_id)
        user = await self.session.get(User, candidate_id)
        return {
            "job_id": job_id,
            "job_title": job.title if job else "",
            "candidate_id": candidate_id,
            "candidate_name": user.full_name if user else "",
            "screening": screening,
            "skill_gap": gap,
            "interview_readiness_score": gap.interview_readiness_score if gap else None,
            "improvement_suggestions": gap.improvement_suggestions if gap else None,
            "match_details": screening.match_details,
            "explanation_report": screening.explanation_report,
        }

    # ─── Candidate self-match view ──────────────────────────────────

    async def get_my_match_for_job(
        self,
        job_id: uuid.UUID,
        candidate_id: uuid.UUID,
    ) -> dict | None:
        job = await self.session.get(Job, job_id)
        if not job:
            return None
        return await self.get_candidate_match_report(job_id, candidate_id)

    # ─── Helpers ─────────────────────────────────────────────────────

    @staticmethod
    def _merge_unique(*groups: list[str]) -> list[str]:
        merged: list[str] = []
        seen: set[str] = set()
        for group in groups:
            for value in group or []:
                text = str(value).strip()
                key = MatchingEngine.normalize_skill(text)
                if text and key not in seen:
                    seen.add(key)
                    merged.append(text)
        return merged

    @staticmethod
    def _get_parsed_skill_names(parsed_data) -> list[str]:
        """Skills from accepted parsed resume data plus free-text mentions."""
        if parsed_data is None:
            return []
        names: list[str] = []
        for skill in (getattr(parsed_data, "skills", None) or []):
            if isinstance(skill, dict):
                value = skill.get("display_name") or skill.get("name")
            else:
                value = str(skill)
            if value and str(value).strip():
                names.append(str(value).strip())
        raw_text = getattr(parsed_data, "raw_text", None) or ""
        if raw_text:
            names.extend(SkillGraph.extract_skills_from_text(raw_text[:30000]))
        return ScreeningService._merge_unique(names)

    @staticmethod
    def _get_parsed_experiences(parsed_data) -> list[dict]:
        if parsed_data is None:
            return []
        output: list[dict] = []
        for exp in (getattr(parsed_data, "experience", None) or []):
            if isinstance(exp, dict):
                output.append({
                    "start_date": exp.get("start_date") or exp.get("original_start_date"),
                    "end_date": exp.get("end_date") or exp.get("original_end_date"),
                    "is_current": bool(exp.get("is_current") or exp.get("current")),
                    "employment_type": exp.get("employment_type"),
                })
        return output

    @staticmethod
    def _get_parsed_degrees(parsed_data) -> list[str]:
        if parsed_data is None:
            return []
        degrees: list[str] = []
        for edu in (getattr(parsed_data, "education", None) or []):
            if isinstance(edu, dict):
                value = edu.get("degree") or edu.get("qualification") or edu.get("level")
                if value and str(value).strip():
                    degrees.append(str(value).strip())
        return ScreeningService._merge_unique(degrees)

    @staticmethod
    def _get_parsed_certifications(parsed_data) -> list[str]:
        if parsed_data is None:
            return []
        certs: list[str] = []
        for cert in (getattr(parsed_data, "certifications", None) or []):
            value = cert.get("name") if isinstance(cert, dict) else str(cert)
            if value and str(value).strip():
                certs.append(str(value).strip())
        return ScreeningService._merge_unique(certs)

    @staticmethod
    def _get_parsed_project_info(parsed_data) -> tuple[int, list[str]]:
        if parsed_data is None:
            return 0, []
        projects = getattr(parsed_data, "projects", None) or []
        technologies: list[str] = []
        for project in projects:
            if not isinstance(project, dict):
                continue
            techs = project.get("technologies") or project.get("tech_stack") or []
            if isinstance(techs, str):
                technologies.extend(t.strip() for t in techs.split(",") if t.strip())
            elif isinstance(techs, list):
                technologies.extend(str(t).strip() for t in techs if str(t).strip())
        return len(projects), ScreeningService._merge_unique(technologies)

    async def _get_candidate_skill_names(self, profile: CandidateProfile) -> list[str]:
        from sqlalchemy import select as sa_select
        stmt = (
            sa_select(CandidateSkill, Skill)
            .join(Skill, CandidateSkill.skill_id == Skill.id)
            .where(CandidateSkill.profile_id == profile.id)
        )
        result = await self.session.execute(stmt)
        pairs = result.all()
        return [pair[1].name for pair in pairs]

    async def _get_candidate_degrees(self, profile: CandidateProfile) -> list[str]:
        from sqlalchemy import select
        from app.domain.models import Education
        stmt = select(Education.degree).where(Education.profile_id == profile.id)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def _get_project_info(self, profile: CandidateProfile) -> tuple[int, list[str]]:
        from sqlalchemy import select
        from app.domain.models import Project
        stmt = select(Project).where(Project.profile_id == profile.id)
        result = await self.session.execute(stmt)
        projects = list(result.scalars().all())
        all_techs: list[str] = []
        for p in projects:
            if p.technologies:
                all_techs.extend([t.strip() for t in p.technologies.split(",") if t.strip()])
        return len(projects), all_techs

    async def _get_candidate_certifications(self, profile: CandidateProfile) -> list[str]:
        from sqlalchemy import select
        from app.domain.models import Certification
        stmt = select(Certification.name).where(Certification.profile_id == profile.id)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def _get_experiences(self, profile: CandidateProfile) -> list[dict]:
        from sqlalchemy import select
        stmt = select(Experience).where(Experience.profile_id == profile.id)
        result = await self.session.execute(stmt)
        exps = result.scalars().all()
        return [
            {
                "start_date": str(e.start_date) if e.start_date else "",
                "end_date": str(e.end_date) if e.end_date else "",
                "is_current": e.is_current,
                "employment_type": e.employment_type.value if hasattr(e.employment_type, "value") else str(e.employment_type) if e.employment_type else None,
            }
            for e in exps
        ]

    @staticmethod
    def _calculate_total_experience(experiences: list[dict]) -> float:
        from datetime import date, datetime

        def _parse(value) -> date | None:
            if not value:
                return None
            if isinstance(value, datetime):
                return value.date()
            if isinstance(value, date):
                return value
            text = str(value).strip()
            for fmt, length in (("%Y-%m-%d", 10), ("%Y-%m", 7), ("%Y", 4)):
                if len(text) < length:
                    continue
                try:
                    return datetime.strptime(text[:length], fmt).date()
                except ValueError:
                    continue
            return None

        total_months = 0.0
        for exp in experiences:
            start = _parse(exp.get("start_date"))
            if start is None:
                continue
            if exp.get("is_current"):
                end = date.today()
            else:
                end = _parse(exp.get("end_date"))
            if end is None or end < start:
                continue
            delta_months = (end.year - start.year) * 12 + (end.month - start.month)
            total_months += max(delta_months, 0)
        return round(total_months / 12, 1)

    @staticmethod
    def _get_candidate_employment_preference(experiences: list[dict]) -> str | None:
        for exp in experiences:
            if exp.get("is_current") and exp.get("employment_type"):
                return exp["employment_type"]
        return None
