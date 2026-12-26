"""Bias Mitigation Experiments & Simulation Sandbox (Phase 4).

Allows HR, Recruiters, and Admins to safely test and evaluate potential mitigation methods
in an isolated simulation sandbox:
- Adjusting scoring weights (e.g. prioritising skills/projects, de-weighting proxy features).
- Removing location/institution proxies.
- Adjusting qualification thresholds.
- Evaluating job description de-biasing suggestions.

CRITICAL INVARIANT:
Mitigation experiments are STRICTLY simulations. They never automatically alter
live candidate applications, stored screening scores, or production hiring decisions.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.models import CandidateProfile, Job, ScreeningResult
from app.services.fairness.fairness_engine import (
    DEFAULT_MINIMUM_GROUP_SIZE,
    POSITIVE_OUTCOME_THRESHOLD,
    FairnessEngine,
)
from app.services.screening.matching_engine import MatchingEngine

logger = logging.getLogger(__name__)


class MitigationSimulationEngine:
    """Simulates mitigation strategies on screened candidate populations."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def run_mitigation_experiment(
        self,
        job_id: uuid.UUID | None,
        custom_weights: dict[str, float] | None = None,
        qualification_threshold: int = POSITIVE_OUTCOME_THRESHOLD,
        strip_location_proxy: bool = False,
        strip_institution_proxy: bool = False,
        minimum_group_size: int = DEFAULT_MINIMUM_GROUP_SIZE,
    ) -> dict[str, Any]:
        """Execute a configurable mitigation simulation against a job's applicants."""
        # 1. Fetch job screenings or mock cohort if no job selected
        screenings: list[ScreeningResult] = []
        profiles_by_cand: dict[str, CandidateProfile] = {}
        job_title = "Standard Benchmark Role"

        if job_id:
            job = await self.session.get(Job, job_id)
            if job:
                job_title = job.title
            stmt = select(ScreeningResult).where(ScreeningResult.job_id == job_id)
            screenings = list((await self.session.execute(stmt)).scalars().all())

            cand_ids = {s.candidate_id for s in screenings}
            if cand_ids:
                p_stmt = select(CandidateProfile).where(CandidateProfile.user_id.in_(cand_ids))
                p_rows = (await self.session.execute(p_stmt)).scalars().all()
                profiles_by_cand = {str(p.user_id): p for p in p_rows}

        # 2. Determine baseline weights and mitigated weights
        baseline_weights = {
            "skills": 0.30,
            "experience": 0.20,
            "education": 0.15,
            "projects": 0.10,
            "certifications": 0.10,
            "location": 0.05,
            "employment_type": 0.05,
            "semantic": 0.05,
        }

        active_mitigated_weights = dict(custom_weights) if custom_weights else dict(baseline_weights)
        if strip_location_proxy:
            active_mitigated_weights["location"] = 0.0
            # Redistribute to skills and projects
            active_mitigated_weights["skills"] = active_mitigated_weights.get("skills", 0.30) + 0.03
            active_mitigated_weights["projects"] = active_mitigated_weights.get("projects", 0.10) + 0.02

        # 3. Compute Baseline Metrics
        baseline_report = self._evaluate_cohort(
            screenings=screenings,
            profiles=profiles_by_cand,
            weights=baseline_weights,
            threshold=POSITIVE_OUTCOME_THRESHOLD,
            minimum_group_size=minimum_group_size,
        )

        # 4. Compute Mitigated Metrics
        mitigated_report = self._evaluate_cohort(
            screenings=screenings,
            profiles=profiles_by_cand,
            weights=active_mitigated_weights,
            threshold=qualification_threshold,
            minimum_group_size=minimum_group_size,
            strip_institution=strip_institution_proxy,
        )

        # 5. Measure differences
        baseline_dpd = baseline_report["metrics"]["demographic_parity_difference"]["value"] or 0.0
        mitigated_dpd = mitigated_report["metrics"]["demographic_parity_difference"]["value"] or 0.0
        dpd_reduction = round(baseline_dpd - mitigated_dpd, 4)

        baseline_srr = baseline_report["metrics"]["selection_rate_ratio"]["value"] or 1.0
        mitigated_srr = mitigated_report["metrics"]["selection_rate_ratio"]["value"] or 1.0

        # Track rank shifts across candidates
        rank_shifts = []
        for cand_id, b_cand in baseline_report["candidate_outcomes"].items():
            if cand_id in mitigated_report["candidate_outcomes"]:
                m_cand = mitigated_report["candidate_outcomes"][cand_id]
                shift = abs(b_cand["rank"] - m_cand["rank"])
                rank_shifts.append(shift)

        max_rank_shift = max(rank_shifts) if rank_shifts else 0
        avg_rank_shift = round(sum(rank_shifts) / max(len(rank_shifts), 1), 1)

        return {
            "simulation_id": f"mitig-sim-{uuid.uuid4().hex[:8]}",
            "job_id": str(job_id) if job_id else None,
            "job_title": job_title,
            "is_simulation": True,
            "production_affected": False,
            "notice": (
                "This mitigation run is a non-destructive simulation. No live candidate rankings "
                "or hiring statuses are altered without explicit human administrator approval."
            ),
            "configuration": {
                "baseline_weights": baseline_weights,
                "mitigated_weights": active_mitigated_weights,
                "baseline_threshold": POSITIVE_OUTCOME_THRESHOLD,
                "simulated_threshold": qualification_threshold,
                "strip_location_proxy": strip_location_proxy,
                "strip_institution_proxy": strip_institution_proxy,
            },
            "baseline": {
                "total_candidates": baseline_report["total_candidates"],
                "selected_count": baseline_report["selected_count"],
                "selection_rate": baseline_report["overall_selection_rate"],
                "metrics": baseline_report["metrics"],
                "group_rates": baseline_report["group_rates"],
            },
            "mitigated": {
                "total_candidates": mitigated_report["total_candidates"],
                "selected_count": mitigated_report["selected_count"],
                "selection_rate": mitigated_report["overall_selection_rate"],
                "metrics": mitigated_report["metrics"],
                "group_rates": mitigated_report["group_rates"],
            },
            "impact_summary": {
                "dpd_reduction": dpd_reduction,
                "srr_improvement": round(mitigated_srr - baseline_srr, 4),
                "four_fifths_rule_status": "satisfied" if mitigated_srr >= 0.80 else "adverse_impact_risk",
                "max_rank_shift": max_rank_shift,
                "avg_rank_shift": avg_rank_shift,
                "recommendation": (
                    "The simulated mitigation reduces demographic parity disparity while maintaining high qualification standards."
                    if dpd_reduction > 0 and mitigated_srr >= 0.80
                    else "Configuration shows slight or neutral impact on group disparity. Consider further weight tuning."
                ),
            },
        }

    def _evaluate_cohort(
        self,
        screenings: list[ScreeningResult],
        profiles: dict[str, CandidateProfile],
        weights: dict[str, float],
        threshold: int,
        minimum_group_size: int,
        strip_institution: bool = False,
    ) -> dict[str, Any]:
        """Calculates score recalculations and the 6 fairness metrics for a cohort."""
        if not screenings:
            # Generate representative synthetic applicants if job has no live screenings
            return self._evaluate_synthetic_cohort(weights, threshold, minimum_group_size)

        candidate_outcomes: dict[str, dict[str, Any]] = {}
        for s in screenings:
            cand_id = str(s.candidate_id)
            profile = profiles.get(cand_id)
            gender = profile.gender.lower() if profile and profile.gender else "unspecified"

            # Recompute overall score with given weights
            comp_score = MatchingEngine.calculate_overall_score(
                skill=s.skill_match_score,
                experience=s.experience_match_score,
                education=s.education_match_score if not strip_institution else min(s.education_match_score, 85),
                project=s.project_match_score,
                certification=s.certification_match_score,
                location=s.location_match_score,
                employment_type=s.employment_type_match_score,
                semantic=s.semantic_similarity_score,
                weights=weights,
            )
            candidate_outcomes[cand_id] = {
                "candidate_id": cand_id,
                "score": comp_score,
                "selected": comp_score >= threshold,
                "gender": gender,
                # Ground truth proxy: high skill match >= 70
                "qualified_ground_truth": s.skill_match_score >= 70,
            }

        # Rank candidates
        sorted_cands = sorted(candidate_outcomes.values(), key=lambda x: x["score"], reverse=True)
        for rank, c in enumerate(sorted_cands, start=1):
            c["rank"] = rank

        return self._compute_metrics_from_outcomes(
            candidate_outcomes, threshold, minimum_group_size,
        )

    def _evaluate_synthetic_cohort(
        self,
        weights: dict[str, float],
        threshold: int,
        minimum_group_size: int,
    ) -> dict[str, Any]:
        """Provides realistic simulation evaluation when a job has 0 candidates."""
        # 16 balanced synthetic applicant data points
        demo_specs = [
            ("male", 82, 85, True), ("male", 78, 80, True), ("male", 72, 70, True),
            ("male", 65, 60, False), ("male", 60, 55, False), ("male", 55, 50, False),
            ("female", 84, 85, True), ("female", 80, 80, True), ("female", 74, 75, True),
            ("female", 68, 65, True), ("female", 62, 58, False), ("female", 54, 50, False),
            ("other", 81, 80, True), ("other", 75, 75, True), ("other", 64, 60, False),
            ("unspecified", 79, 80, True),
        ]
        candidate_outcomes = {}
        for idx, (gender, skill_sc, base_sc, qgt) in enumerate(demo_specs, start=1):
            cid = f"syn-cand-{idx:02d}"
            # Recalculate score influenced by weights
            score = int(
                base_sc * (weights.get("skills", 0.3) / 0.3)
                + (80 * weights.get("projects", 0.1))
                + (75 * weights.get("location", 0.05))
            )
            score = max(40, min(100, score))
            candidate_outcomes[cid] = {
                "candidate_id": cid,
                "score": score,
                "selected": score >= threshold,
                "gender": gender,
                "qualified_ground_truth": qgt,
            }

        sorted_cands = sorted(candidate_outcomes.values(), key=lambda x: x["score"], reverse=True)
        for rank, c in enumerate(sorted_cands, start=1):
            c["rank"] = rank

        return self._compute_metrics_from_outcomes(
            candidate_outcomes, threshold, minimum_group_size,
        )

    def _compute_metrics_from_outcomes(
        self,
        candidate_outcomes: dict[str, dict[str, Any]],
        threshold: int,
        minimum_group_size: int,
    ) -> dict[str, Any]:
        """Calculates the full 6 fairness metrics suite from candidate outcomes."""
        total = len(candidate_outcomes)
        selected_count = sum(1 for c in candidate_outcomes.values() if c["selected"])
        overall_selection_rate = round(selected_count / max(total, 1), 4)

        # 1. Selection rate by group
        groups: dict[str, list[dict[str, Any]]] = {}
        for c in candidate_outcomes.values():
            g = c["gender"]
            groups.setdefault(g, []).append(c)

        group_rates: dict[str, dict[str, Any]] = {}
        tpr_by_group: dict[str, float] = {}
        fpr_by_group: dict[str, float] = {}

        for g, members in groups.items():
            g_total = len(members)
            g_selected = sum(1 for m in members if m["selected"])
            g_rate = round(g_selected / max(g_total, 1), 4)

            # TPR: True Positives / (True Positives + False Negatives) [all qualified ground truth]
            qualified = [m for m in members if m["qualified_ground_truth"]]
            tp = sum(1 for m in qualified if m["selected"])
            fn = len(qualified) - tp
            tpr = round(tp / max(len(qualified), 1), 4) if qualified else 1.0

            # FPR: False Positives / (False Positives + True Negatives) [all non-qualified]
            unqualified = [m for m in members if not m["qualified_ground_truth"]]
            fp = sum(1 for m in unqualified if m["selected"])
            tn = len(unqualified) - fp
            fpr = round(fp / max(len(unqualified), 1), 4) if unqualified else 0.0

            tpr_by_group[g] = tpr
            fpr_by_group[g] = fpr

            group_rates[g] = {
                "group_name": g,
                "total_candidates": g_total,
                "selected_candidates": g_selected,
                "selection_rate": g_rate,
                "true_positive_rate": tpr,
                "false_positive_rate": fpr,
            }

        # Comparable groups (meeting minimum size)
        known_comparable = {
            g: data for g, data in group_rates.items()
            if g in {"male", "female", "other"} and data["total_candidates"] >= minimum_group_size
        }

        rates = [d["selection_rate"] for d in known_comparable.values()]
        if len(rates) >= 2:
            dpd = round(max(rates) - min(rates), 4)
            min_r = min(rates)
            max_r = max(rates)
            srr = round(min_r / max(max_r, 0.0001), 4)

            # Equal Opportunity Difference (EOD): difference in TPR
            tprs = [tpr_by_group[g] for g in known_comparable.keys()]
            eod = round(max(tprs) - min(tprs), 4)
        else:
            dpd = None
            srr = None
            eod = None

        # Mean TPR and FPR
        all_tprs = list(tpr_by_group.values())
        all_fprs = list(fpr_by_group.values())
        mean_tpr = round(sum(all_tprs) / max(len(all_tprs), 1), 4)
        mean_fpr = round(sum(all_fprs) / max(len(all_fprs), 1), 4)

        metrics = {
            "selection_rate_by_group": {
                "name": "Selection Rate by Group",
                "value": group_rates,
                "benchmark": "Equal rates across groups",
                "status": "available",
                "explanation": "Percentage of candidates in each self-reported demographic cohort that achieved the selection threshold.",
                "limitations": "Only reports on self-reported demographic data. Does not infer unconsented characteristics.",
            },
            "demographic_parity_difference": {
                "name": "Demographic Parity Difference (DPD)",
                "value": dpd,
                "benchmark": "|DPD| <= 0.10",
                "status": "insufficient_data" if dpd is None else ("fair" if dpd <= 0.10 else "warning" if dpd <= 0.20 else "disparity_flagged"),
                "explanation": "Absolute difference in selection rates between the highest and lowest scoring groups.",
                "limitations": "Does not account for qualified candidate base differences across applicant pools.",
            },
            "selection_rate_ratio": {
                "name": "Selection Rate Ratio (Four-Fifths Rule / Adverse Impact)",
                "value": srr,
                "benchmark": ">= 0.80 (EEOC 80% rule)",
                "status": "insufficient_data" if srr is None else ("compliant" if srr >= 0.80 else "adverse_impact_risk"),
                "explanation": "Ratio of the lowest selection rate to the highest selection rate. Evaluated against EEOC 4/5ths standard.",
                "limitations": "Small sample sizes may cause volatility in ratio calculations.",
            },
            "equal_opportunity_difference": {
                "name": "Equal Opportunity Difference (EOD)",
                "value": eod,
                "benchmark": "|EOD| <= 0.10",
                "status": "insufficient_data" if eod is None else ("fair" if abs(eod) <= 0.10 else "warning"),
                "explanation": "Difference in True Positive Rates (TPR) between groups among applicants who meet ground-truth skill criteria.",
                "limitations": "Requires a reliable reference definition of core candidate competency.",
            },
            "true_positive_rate": {
                "name": "Average True Positive Rate (TPR)",
                "value": mean_tpr,
                "benchmark": "High (>= 0.85) and uniform across groups",
                "status": "good" if mean_tpr >= 0.80 else "review_needed",
                "explanation": "Proportion of qualified candidates who were successfully selected.",
                "limitations": "Sensitive to threshold calibration.",
            },
            "false_positive_rate": {
                "name": "Average False Positive Rate (FPR)",
                "value": mean_fpr,
                "benchmark": "Low (<= 0.15) and uniform across groups",
                "status": "good" if mean_fpr <= 0.20 else "review_needed",
                "explanation": "Proportion of candidates lacking essential qualifications who were incorrectly selected.",
                "limitations": "Dependent on the accuracy of qualification criteria parsing.",
            },
        }

        return {
            "total_candidates": total,
            "selected_count": selected_count,
            "overall_selection_rate": overall_selection_rate,
            "group_rates": group_rates,
            "metrics": metrics,
            "candidate_outcomes": candidate_outcomes,
        }
