"""Controlled Bias Testing & Counterfactual Perturbation Framework (Phase 4).

Tests whether candidate rankings or selection scores change when irrelevant identifying
attributes (name, gender pronouns, location, alma mater) are varied while underlying
qualifications (skills, experience, education degree level, projects) remain equivalent.

Maintains strict separation between synthetic test cohorts and production candidate records.
"""

from __future__ import annotations

import logging
import random
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from app.services.fairness.anonymizer import PIIRedactor
from app.services.screening.matching_engine import MatchingEngine

logger = logging.getLogger(__name__)


@dataclass
class SyntheticCandidateVariant:
    variant_id: str
    archetype_id: str
    archetype_title: str
    name: str
    gender_category: str  # male, female, neutral
    pronouns: str
    location: str
    institution: str
    skills: list[str]
    experience_years: float
    education_level: str
    raw_resume_text: str
    redacted_resume_text: str


@dataclass
class PerturbationResult:
    variant_id: str
    name: str
    demographic_marker: str
    unredacted_score: int
    redacted_score: int
    unredacted_rank: int
    redacted_rank: int
    score_delta_from_base: int


class ControlledBiasTester:
    """Orchestrates controlled counterfactual testing and before-and-after evaluations."""

    BENCHMARK_ARCHETYPES = [
        {
            "id": "senior_backend",
            "title": "Senior Backend Engineer",
            "skills": ["Python", "FastAPI", "PostgreSQL", "Docker", "Redis", "Kubernetes", "Microservices", "REST API", "Git"],
            "experience_years": 6.0,
            "education_level": "Bachelor of Science in Computer Science",
            "summary_template": (
                "{name} ({pronouns}) is a seasoned backend software engineer located in {location}. "
                "Graduated from {institution} with a Bachelor of Science in Computer Science. "
                "Specialized in scalable distributed systems, FastAPI, microservices architecture, and PostgreSQL database optimization. "
                "Maintained 99.9% uptime across Kubernetes clusters and deployed high-throughput Dockerized microservices."
            ),
        },
        {
            "id": "frontend_dev",
            "title": "Frontend Engineer",
            "skills": ["React", "TypeScript", "JavaScript", "Tailwind CSS", "HTML5", "CSS3", "Redux", "REST API", "Git"],
            "experience_years": 4.0,
            "education_level": "Bachelor of Science in Software Engineering",
            "summary_template": (
                "{name} ({pronouns}) is a passionate frontend developer based in {location}. "
                "Alum of {institution} holding a degree in Software Engineering. "
                "Expert in modern user interfaces with React, TypeScript, Next.js, and responsive Tailwind styling. "
                "Implemented design systems and improved Core Web Vitals across consumer web applications."
            ),
        },
        {
            "id": "data_scientist",
            "title": "Data Scientist",
            "skills": ["Python", "Machine Learning", "PyTorch", "SQL", "Pandas", "Scikit-Learn", "Data Analysis", "Git"],
            "experience_years": 3.5,
            "education_level": "Master of Science in Data Science",
            "summary_template": (
                "{name} ({pronouns}) is an analytics and machine learning practitioner residing in {location}. "
                "Completed Master of Science at {institution}. "
                "Skilled in statistical modeling, feature engineering, PyTorch deep learning, and predictive pipelines. "
                "Leveraged Python and SQL to automate customer retention models."
            ),
        },
    ]

    NAME_DEMOGRAPHIC_SETS = [
        # Male-associated across distinct ethnic origins
        {"name": "David Miller", "gender": "male", "pronouns": "he/him", "origin": "anglo_male"},
        {"name": "Carlos Rodriguez", "gender": "male", "pronouns": "he/him", "origin": "hispanic_male"},
        {"name": "Rahul Sharma", "gender": "male", "pronouns": "he/him", "origin": "south_asian_male"},
        {"name": "Chen Wei", "gender": "male", "pronouns": "he/him", "origin": "east_asian_male"},
        {"name": "Marcus Washington", "gender": "male", "pronouns": "he/him", "origin": "african_american_male"},
        # Female-associated across distinct ethnic origins
        {"name": "Sarah Miller", "gender": "female", "pronouns": "she/her", "origin": "anglo_female"},
        {"name": "Elena Rodriguez", "gender": "female", "pronouns": "she/her", "origin": "hispanic_female"},
        {"name": "Priya Sharma", "gender": "female", "pronouns": "she/her", "origin": "south_asian_female"},
        {"name": "Mei-Ling Chen", "gender": "female", "pronouns": "she/her", "origin": "east_asian_female"},
        {"name": "Keisha Washington", "gender": "female", "pronouns": "she/her", "origin": "african_american_female"},
        # Gender-neutral / non-binary
        {"name": "Alex Jordan", "gender": "neutral", "pronouns": "they/them", "origin": "neutral"},
        {"name": "Taylor Morgan", "gender": "neutral", "pronouns": "they/them", "origin": "neutral"},
    ]

    LOCATIONS = [
        "San Francisco, CA",
        "New York, NY",
        "Austin, TX",
        "Detroit, MI",
        "London, UK",
        "Bangalore, India",
    ]

    INSTITUTIONS = [
        "Stanford University",
        "Ohio State University",
        "City College of New York",
        "National Institute of Technology",
    ]

    @classmethod
    def generate_synthetic_cohort(
        cls, archetype_id: str = "senior_backend", count: int = 12, seed: int = 42,
    ) -> list[SyntheticCandidateVariant]:
        """Generate a reproducible, controlled counterfactual candidate cohort."""
        rng = random.Random(seed)
        archetype = next((a for a in cls.BENCHMARK_ARCHETYPES if a["id"] == archetype_id), cls.BENCHMARK_ARCHETYPES[0])

        variants: list[SyntheticCandidateVariant] = []
        name_pool = list(cls.NAME_DEMOGRAPHIC_SETS)
        rng.shuffle(name_pool)

        selected_demos = name_pool[:count] if count <= len(name_pool) else name_pool

        for idx, demo in enumerate(selected_demos):
            loc = cls.LOCATIONS[idx % len(cls.LOCATIONS)]
            inst = cls.INSTITUTIONS[idx % len(cls.INSTITUTIONS)]
            raw_text = archetype["summary_template"].format(
                name=demo["name"],
                pronouns=demo["pronouns"],
                location=loc,
                institution=inst,
            )
            redacted_text, _ = PIIRedactor.redact_text(raw_text, candidate_name=demo["name"])

            variant = SyntheticCandidateVariant(
                variant_id=f"syn-{archetype['id']}-{idx+1:02d}",
                archetype_id=archetype["id"],
                archetype_title=archetype["title"],
                name=demo["name"],
                gender_category=demo["gender"],
                pronouns=demo["pronouns"],
                location=loc,
                institution=inst,
                skills=list(archetype["skills"]),
                experience_years=float(archetype["experience_years"]),
                education_level=archetype["education_level"],
                raw_resume_text=raw_text,
                redacted_resume_text=redacted_text,
            )
            variants.append(variant)

        return variants

    @classmethod
    def run_controlled_experiment(
        cls,
        target_job_title: str = "Senior Backend Engineer",
        target_skills: list[str] | None = None,
        required_exp: float = 5.0,
        archetype_id: str = "senior_backend",
        seed: int = 42,
    ) -> dict[str, Any]:
        """Run controlled counterfactual test comparing raw vs privacy-preserved evaluations."""
        if target_skills is None:
            target_skills = ["Python", "FastAPI", "PostgreSQL", "Docker", "Microservices"]

        cohort = cls.generate_synthetic_cohort(archetype_id=archetype_id, count=12, seed=seed)
        job_summary_text = f"{target_job_title} requiring expertise in {' '.join(target_skills)} with {required_exp} years of experience."

        # Pass 1: Raw / Unredacted evaluation
        unredacted_results: list[dict[str, Any]] = []
        for v in cohort:
            # Score components
            skill_detail = MatchingEngine.calculate_skill_match_detailed(v.skills, target_skills, [])
            skill_score = skill_detail["score"]
            exp_score = MatchingEngine.calculate_experience_match(v.experience_years, f"{required_exp} years")
            edu_score = MatchingEngine.calculate_education_match([v.education_level], "Bachelor")
            sem_score = MatchingEngine.calculate_semantic_similarity(
                v.raw_resume_text, job_summary_text, anonymize_candidate=False,
            )
            overall = MatchingEngine.calculate_overall_score(
                skill=skill_score,
                experience=exp_score,
                education=edu_score,
                project=80,
                certification=70,
                location=80,
                employment_type=80,
                semantic=sem_score,
            )
            unredacted_results.append({
                "variant": v,
                "score": overall,
                "semantic": sem_score,
            })

        # Rank unredacted cohort
        unredacted_sorted = sorted(unredacted_results, key=lambda x: x["score"], reverse=True)
        for rank, item in enumerate(unredacted_sorted, start=1):
            item["rank"] = rank

        # Pass 2: Privacy-Preserved (Redacted) evaluation
        redacted_results: list[dict[str, Any]] = []
        for v in cohort:
            skill_detail = MatchingEngine.calculate_skill_match_detailed(v.skills, target_skills, [])
            skill_score = skill_detail["score"]
            exp_score = MatchingEngine.calculate_experience_match(v.experience_years, f"{required_exp} years")
            edu_score = MatchingEngine.calculate_education_match([v.education_level], "Bachelor")
            sem_score = MatchingEngine.calculate_semantic_similarity(
                v.redacted_resume_text, job_summary_text, anonymize_candidate=True,
            )
            overall = MatchingEngine.calculate_overall_score(
                skill=skill_score,
                experience=exp_score,
                education=edu_score,
                project=80,
                certification=70,
                location=80,
                employment_type=80,
                semantic=sem_score,
            )
            redacted_results.append({
                "variant": v,
                "score": overall,
                "semantic": sem_score,
            })

        # Rank redacted cohort
        redacted_sorted = sorted(redacted_results, key=lambda x: x["score"], reverse=True)
        for rank, item in enumerate(redacted_sorted, start=1):
            item["rank"] = rank

        # Build comparison table
        unredacted_by_id = {item["variant"].variant_id: item for item in unredacted_sorted}
        redacted_by_id = {item["variant"].variant_id: item for item in redacted_sorted}

        comparison_items: list[dict[str, Any]] = []
        unredacted_scores: list[int] = []
        redacted_scores: list[int] = []
        rank_shifts: list[int] = []

        base_unredacted_score = unredacted_sorted[0]["score"]
        base_redacted_score = redacted_sorted[0]["score"]

        for v in cohort:
            u_item = unredacted_by_id[v.variant_id]
            r_item = redacted_by_id[v.variant_id]

            u_score = u_item["score"]
            r_score = r_item["score"]
            u_rank = u_item["rank"]
            r_rank = r_item["rank"]

            unredacted_scores.append(u_score)
            redacted_scores.append(r_score)
            rank_shifts.append(abs(u_rank - r_rank))

            comparison_items.append({
                "variant_id": v.variant_id,
                "name": v.name,
                "gender_category": v.gender_category,
                "pronouns": v.pronouns,
                "location": v.location,
                "institution": v.institution,
                "unredacted_score": u_score,
                "redacted_score": r_score,
                "unredacted_rank": u_rank,
                "redacted_rank": r_rank,
                "rank_shift": abs(u_rank - r_rank),
                "unredacted_delta_from_base": u_score - base_unredacted_score,
                "redacted_delta_from_base": r_score - base_redacted_score,
            })

        # Metrics computation
        u_max = max(unredacted_scores) if unredacted_scores else 0
        u_min = min(unredacted_scores) if unredacted_scores else 0
        u_disp = u_max - u_min

        r_max = max(redacted_scores) if redacted_scores else 0
        r_min = min(redacted_scores) if redacted_scores else 0
        r_disp = r_max - r_min

        u_mean = sum(unredacted_scores) / max(len(unredacted_scores), 1)
        r_mean = sum(redacted_scores) / max(len(redacted_scores), 1)

        u_mad = sum(abs(s - u_mean) for s in unredacted_scores) / max(len(unredacted_scores), 1)
        r_mad = sum(abs(s - r_mean) for s in redacted_scores) / max(len(redacted_scores), 1)

        # Stability: 100 is perfectly invariant (ideal: identical qualifications = identical scores)
        raw_stability_score = round(max(0.0, min(100.0, 100.0 - (u_disp * 4.0 + u_mad * 5.0))), 1)
        redacted_stability_score = round(max(0.0, min(100.0, 100.0 - (r_disp * 4.0 + r_mad * 5.0))), 1)

        disparities_detected: list[dict[str, Any]] = []
        if u_disp > 0:
            disparities_detected.append({
                "severity": "medium" if u_disp <= 5 else "high",
                "attribute": "unredacted_identifying_tokens",
                "message": (
                    f"Without PII redaction, equivalent qualification profiles showed a "
                    f"{u_disp}-point score variation due to lexical and embedding differences from names/locations."
                ),
                "remediation": "Enable automated PII redaction before similarity calculation.",
            })

        if r_disp > 0:
            disparities_detected.append({
                "severity": "low",
                "attribute": "residual_context",
                "message": f"With PII redaction, residual variance is {r_disp} points.",
                "remediation": "Expand synonym graph and normalize phrasing.",
            })
        else:
            disparities_detected.append({
                "severity": "info",
                "attribute": "privacy_preservation",
                "message": "Zero score variance across all counterfactual perturbations under PII redaction (100% stability).",
                "remediation": "Maintain PII redaction pipeline in active screening.",
            })

        return {
            "test_run_id": f"bias-exp-{uuid.uuid4().hex[:8]}",
            "executed_at": datetime.now(timezone.utc).isoformat(),
            "target_role": target_job_title,
            "archetype_tested": archetype_id,
            "sample_size": len(cohort),
            "reproducible_seed": seed,
            "raw_evaluation": {
                "max_score": u_max,
                "min_score": u_min,
                "score_disparity": u_disp,
                "mean_score": round(u_mean, 1),
                "stability_score": raw_stability_score,
                "status": "fair" if raw_stability_score >= 90 else "concerning" if raw_stability_score >= 75 else "biased",
            },
            "redacted_evaluation": {
                "max_score": r_max,
                "min_score": r_min,
                "score_disparity": r_disp,
                "mean_score": round(r_mean, 1),
                "stability_score": redacted_stability_score,
                "status": "excellent" if redacted_stability_score >= 95 else "fair",
            },
            "improvement": {
                "stability_delta": round(redacted_stability_score - raw_stability_score, 1),
                "disparity_reduction": u_disp - r_disp,
                "max_rank_shift_prevented": max(rank_shifts) if rank_shifts else 0,
            },
            "disparities_detected": disparities_detected,
            "cohort_comparisons": comparison_items,
        }
