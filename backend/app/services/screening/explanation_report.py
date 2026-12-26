"""Structured, evidence-backed explanation of a compatibility score.

Every number in this report is derived from inputs that were actually used by
:class:`~app.services.screening.screening_service.ScreeningService`:

* the candidate skills that were matched,
* the job's required/preferred skills and experience/education requirements,
* the dimension scores persisted on ``ScreeningResult``, and
* the exact weights applied to those dimensions.

No value is invented. When a piece of evidence is absent the report says so
instead of substituting a default score.
"""

from __future__ import annotations

from typing import Any

from app.domain.models import Job
from app.services.screening.matching_engine import MatchingEngine

_DIMENSION_LABELS = {
    "skills": "Skills",
    "experience": "Experience",
    "education": "Education",
    "projects": "Projects",
    "certifications": "Certifications",
    "location": "Location",
    "employment_type": "Employment type",
    "semantic": "Semantic resume similarity",
}

_DEFAULT_WEIGHTS = {
    "skills": 0.30,
    "experience": 0.20,
    "education": 0.15,
    "projects": 0.10,
    "certifications": 0.10,
    "location": 0.05,
    "employment_type": 0.05,
    "semantic": 0.05,
}


def normalise_weights(weights: dict[str, float] | None) -> dict[str, float]:
    """Scale any non-negative weight map so it sums to 1.0."""
    if not weights:
        return dict(_DEFAULT_WEIGHTS)
    cleaned = {k: max(float(v), 0.0) for k, v in weights.items()}
    total = sum(cleaned.values())
    if total <= 0:
        return dict(_DEFAULT_WEIGHTS)
    return {k: round(v / total, 6) for k, v in cleaned.items()}


def _percentage(matched: int, total: int) -> float:
    if total <= 0:
        return 100.0
    return round(matched / total * 100, 1)


def _experience_detail(
    candidate_years: float,
    required_str: str | None,
    score: int,
) -> dict[str, Any]:
    required_years = MatchingEngine.parse_experience_years(required_str)
    candidate_years = round(float(candidate_years or 0.0), 1)
    if not required_str or required_years <= 0:
        return {
            "score": score,
            "candidate_years": candidate_years,
            "required_years": 0.0,
            "status": "not_specified",
            "details": (
                f"No minimum experience was specified; the candidate's "
                f"{candidate_years:g} year(s) were not penalised."
            ),
        }
    if candidate_years >= required_years:
        status = "meets"
        details = (
            f"Candidate has {candidate_years:g} year(s) of experience; the role "
            f"asks for {required_years:g}+ year(s)."
        )
    elif candidate_years >= required_years * 0.8:
        status = "slightly_below"
        details = (
            f"Candidate has {candidate_years:g} year(s) against a "
            f"{required_years:g}+ year requirement — close but below the stated minimum."
        )
    else:
        status = "below"
        details = (
            f"Candidate has {candidate_years:g} year(s) against a "
            f"{required_years:g}+ year requirement."
        )
    return {
        "score": score,
        "candidate_years": candidate_years,
        "required_years": required_years,
        "status": status,
        "details": details,
    }


def _education_detail(
    candidate_degrees: list[str],
    required_education: str | None,
    score: int,
) -> dict[str, Any]:
    degrees = [str(d) for d in (candidate_degrees or []) if str(d).strip()]
    if not required_education or not str(required_education).strip():
        return {
            "score": score,
            "candidate_degrees": degrees,
            "required_education": None,
            "status": "not_specified",
            "details": "No formal education level was specified for this role.",
        }
    if not degrees:
        return {
            "score": score,
            "candidate_degrees": [],
            "required_education": required_education,
            "status": "not_provided",
            "details": (
                "No education was recorded in the candidate profile or parsed "
                f"resume; the role asks for: {required_education}."
            ),
        }
    required_level = MatchingEngine._degree_level(required_education)
    candidate_level = max(MatchingEngine._degree_level(d) for d in degrees)
    if candidate_level >= required_level:
        status = "meets"
        details = (
            f"Candidate's highest recorded qualification meets the stated "
            f"requirement ({required_education})."
        )
    elif required_level - candidate_level == 1:
        status = "partially_meets"
        details = (
            "Candidate's highest recorded qualification is one level below the "
            f"stated requirement ({required_education})."
        )
    else:
        status = "below"
        details = (
            "Candidate's highest recorded qualification is below the stated "
            f"requirement ({required_education})."
        )
    return {
        "score": score,
        "candidate_degrees": degrees,
        "required_education": required_education,
        "status": status,
        "details": details,
    }


def build_explanation_report(
    *,
    candidate_name: str,
    job: Job,
    candidate_skills: list[str],
    skill_detail: dict[str, Any],
    scores: dict[str, int],
    candidate_years: float,
    candidate_degrees: list[str],
    weights: dict[str, float] | None,
    overall: int,
    relevant_projects: list[dict[str, Any]] | None = None,
    strengths: list[str] | None = None,
    skill_gaps: list[dict[str, Any]] | None = None,
    improvement_suggestions: list[str] | None = None,
) -> dict[str, Any]:
    """Build the JSON-ready explanation stored on ``ScreeningResult``."""
    applied_weights = normalise_weights(weights)
    contributions = MatchingEngine.score_contributions(scores, applied_weights)

    required = [str(s) for s in (job.required_skills or []) if str(s).strip()]
    preferred = [str(s) for s in (job.preferred_skills or []) if str(s).strip()]
    matched_required = list(skill_detail.get("matched_required", []))
    matched_preferred = list(skill_detail.get("matched_preferred", []))
    transferable = list(skill_detail.get("transferable", []))
    missing_required = list(skill_detail.get("missing_required", []))
    missing_preferred = list(skill_detail.get("missing_preferred", []))

    # Derive default strengths and weaknesses from MatchingEngine if not passed
    computed_strengths = strengths or MatchingEngine.identify_strengths(
        {
            "skill": int(scores.get("skills", 0)),
            "experience": int(scores.get("experience", 0)),
            "education": int(scores.get("education", 0)),
            "project": int(scores.get("projects", 0)),
            "certification": int(scores.get("certifications", 0)),
            "location": int(scores.get("location", 0)),
            "employment_type": int(scores.get("employment_type", 0)),
            "semantic": int(scores.get("semantic", 0)),
        },
        matched_required + matched_preferred,
    )

    # Derive structured skill gaps
    if skill_gaps is None:
        structured_gaps: list[dict[str, Any]] = []
        for req in missing_required:
            structured_gaps.append({
                "skill": req,
                "importance": "critical",
                "category": "required",
                "status": "missing",
            })
        for pref in missing_preferred:
            structured_gaps.append({
                "skill": pref,
                "importance": "moderate",
                "category": "preferred",
                "status": "missing",
            })
        for item in transferable:
            structured_gaps.append({
                "skill": item["required_skill"],
                "importance": "low",
                "category": "transferable_coverage",
                "status": "covered_partially",
                "covered_by": item["candidate_skill"],
                "similarity": item.get("similarity", 0.0),
            })
    else:
        structured_gaps = skill_gaps

    # Derive actionable improvement suggestions
    if improvement_suggestions is None:
        computed_suggestions: list[str] = []
        if missing_required:
            computed_suggestions.append(
                f"Prioritize acquiring fundamental competence in required skills: {', '.join(missing_required[:3])}."
            )
        if transferable:
            trans_pairs = [f"{t['candidate_skill']} -> {t['required_skill']}" for t in transferable[:2]]
            computed_suggestions.append(
                f"Highlight bridge projects that showcase how your experience in {', '.join(trans_pairs)} transfers to the target stack."
            )
        if missing_preferred:
            computed_suggestions.append(
                f"Consider exploring preferred technologies ({', '.join(missing_preferred[:2])}) through hands-on practice."
            )
        if int(scores.get("projects", 0)) < 60:
            computed_suggestions.append(
                "Document end-to-end repository projects demonstrating practical application of key role skills."
            )
        if int(scores.get("certifications", 0)) < 60:
            computed_suggestions.append(
                "Verify skills with industry-standard credentials or official certifications."
            )
        if not computed_suggestions:
            computed_suggestions.append("Maintain proficiency and prepare behavioral interview examples.")
    else:
        computed_suggestions = improvement_suggestions

    required_detail = {
        "matched_count": len(matched_required),
        "total_count": len(required),
        "percentage": _percentage(len(matched_required), len(required)),
        "matched": matched_required,
        "missing": missing_required,
        "transferable": [t["required_skill"] for t in transferable],
    }
    preferred_detail = {
        "matched_count": len(matched_preferred),
        "total_count": len(preferred),
        "percentage": _percentage(len(matched_preferred), len(preferred)),
        "matched": matched_preferred,
        "missing": missing_preferred,
    }

    experience_detail = _experience_detail(
        candidate_years, job.experience_required, int(scores.get("experience", 0)),
    )
    education_detail = _education_detail(
        candidate_degrees, job.education_required, int(scores.get("education", 0)),
    )

    transferable_details = [
        {
            "candidate_skill": item["candidate_skill"],
            "required_skill": item["required_skill"],
            "similarity": round(float(item["similarity"]), 3),
            "explanation": item["explanation"],
        }
        for item in transferable
    ]

    top_contributions = contributions[:4]
    contribution_text = "; ".join(
        f"{c['label']} {c['score']}% × {c['weight']:.0%} = {c['contribution']:.1f} points"
        for c in top_contributions
    )

    score_explanation = (
        f"Overall compatibility is {overall}%. It is the weighted sum of the "
        f"persisted dimension scores. Largest contributions: {contribution_text}. "
        f"Required skills: {len(matched_required)}/{len(required)} matched directly"
        + (
            f", {len(transferable)} covered by a transferable skill"
            if transferable else ""
        )
        + (
            f", {len(missing_required)} missing" if missing_required else ""
        )
        + ". "
        f"Preferred skills: {len(matched_preferred)}/{len(preferred)} matched. "
        f"{experience_detail['details']} {education_detail['details']}"
    )

    positive_contributors = [
        f"{c['label']}: {c['score']}% (weight {c['weight']:.0%}, "
        f"contributes {c['contribution']:.1f} points)"
        for c in contributions
        if c["score"] >= 70 and c["weight"] > 0
    ][:5]
    if matched_required:
        positive_contributors.append(
            "Directly matched required skills: " + ", ".join(matched_required[:8])
        )
    if transferable_details:
        positive_contributors.append(
            "Transferable skills recognised: "
            + ", ".join(
                f"{t['candidate_skill']}→{t['required_skill']}"
                for t in transferable_details[:5]
            )
        )

    missing_qualifications: list[str] = []
    if missing_required:
        missing_qualifications.append(
            "Missing required skills: " + ", ".join(missing_required)
        )
    if missing_preferred:
        missing_qualifications.append(
            "Preferred skills not evidenced: " + ", ".join(missing_preferred)
        )
    if experience_detail["status"] in {"below", "slightly_below"}:
        missing_qualifications.append(experience_detail["details"])
    if education_detail["status"] in {"not_provided", "below", "partially_meets"}:
        missing_qualifications.append(education_detail["details"])

    evidence_notes = [
        (
            f"Semantic similarity score: {int(scores.get('semantic', 0))}% "
            f"using {MatchingEngine.semantic_backend()}."
        ),
        (
            "Skill score weighting: 75% required-skill coverage, 15% preferred "
            "skills, 10% partial credit for transferable skills."
        ),
        (
            f"Evidence base: {len(candidate_skills)} candidate skill(s) from the "
            "candidate profile and accepted parsed resume data."
        ),
    ]
    if transferable_details:
        evidence_notes.append(
            "Transferable matches are reported separately and are never counted "
            "as the candidate having the requirement directly."
        )

    return {
        "candidate_name": candidate_name,
        "job_title": job.title,
        "overall_compatibility": int(overall),
        "overall_matching_score": int(overall),
        "required_skills_match": required_detail,
        "missing_required_skills": missing_required,
        "preferred_skills_match": preferred_detail,
        "missing_preferred_skills": missing_preferred,
        "experience_compatibility": experience_detail,
        "education_compatibility": education_detail,
        "relevant_projects": relevant_projects or [],
        "strengths": computed_strengths,
        "skill_gaps": structured_gaps,
        "improvement_suggestions": computed_suggestions,
        "transferable_skills_recognized": transferable_details,
        "scoring_weights_applied": applied_weights,
        "dimension_contributions": contributions,
        "score_explanation": score_explanation,
        "positive_contributors": positive_contributors,
        "missing_qualifications": missing_qualifications,
        "evidence_notes": evidence_notes,
    }
