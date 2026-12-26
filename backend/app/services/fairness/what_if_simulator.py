"""What-If Fairness Simulator.

Allows authorized recruiters, HR managers, and admins to simulate:
- Different screening thresholds (e.g. 70% -> 65% or 75%).
- Different matching weights (skills vs experience vs education).
- Alternative mitigation strategies.
- Trade-off analysis between candidate volume and demographic parity.
- DOES NOT automatically deploy changes without human approval.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.models import Job, JobApplication, ScreeningResult, User, DemographicAuditData
from app.services.fairness.metrics_calculator import (
    calculate_demographic_parity,
    calculate_disparate_impact,
    calculate_group_selection_rates,
)

logger = logging.getLogger(__name__)


class WhatIfSimulator:
    """Simulates prospective threshold and weight adjustments."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def simulate_threshold(
        self,
        job_id: uuid.UUID,
        simulated_threshold: float,
        simulated_weights: dict[str, float] | None = None,
    ) -> dict[str, Any]:
        """Runs what-if simulation on historical screening records for a job."""
        stmt = select(Job).where(Job.id == job_id)
        res = await self.db.execute(stmt)
        job = res.scalar_one_or_none()
        if not job:
            raise ValueError(f"Job {job_id} not found")

        baseline_threshold = 70.0  # Default qualification cutoff

        # Query all screenings for this job
        screen_stmt = select(ScreeningResult).where(ScreeningResult.job_id == job_id)
        screen_res = await self.db.execute(screen_stmt)
        screenings = screen_res.scalars().all()

        # Query demographic audit data
        cand_ids = [s.candidate_id for s in screenings]
        demo_stmt = select(DemographicAuditData).where(DemographicAuditData.candidate_id.in_(cand_ids))
        demo_res = await self.db.execute(demo_stmt)
        audit_data_map = {d.candidate_id: d.gender_identity for d in demo_res.scalars().all() if d.gender_identity}

        total_candidates = len(screenings)
        if total_candidates == 0:
            return {
                "job_id": job_id,
                "baseline_threshold": baseline_threshold,
                "simulated_threshold": simulated_threshold,
                "baseline_pass_count": 0,
                "simulated_pass_count": 0,
                "baseline_selection_rates": {},
                "simulated_selection_rates": {},
                "baseline_disparate_impact": None,
                "simulated_disparate_impact": None,
                "projected_parity_improvement": 0.0,
                "trade_off_analysis": "No screened candidates found for this job to simulate.",
            }

        group_counts: dict[str, int] = {}
        baseline_selected: dict[str, int] = {}
        simulated_selected: dict[str, int] = {}

        for s in screenings:
            group = audit_data_map.get(s.candidate_id) or "Unspecified"
            group_counts[group] = group_counts.get(group, 0) + 1

            raw_score = float(s.overall_match_score)
            
            # Recompute score if simulated_weights are provided
            if simulated_weights:
                skill_s = float(s.skill_match_score or raw_score)
                exp_s = float(s.experience_match_score or raw_score)
                edu_s = float(s.education_match_score or raw_score)
                w_skill = simulated_weights.get("skills", 0.5)
                w_exp = simulated_weights.get("experience", 0.3)
                w_edu = simulated_weights.get("education", 0.2)
                sim_score = (skill_s * w_skill) + (exp_s * w_exp) + (edu_s * w_edu)
            else:
                sim_score = raw_score

            if raw_score >= baseline_threshold:
                baseline_selected[group] = baseline_selected.get(group, 0) + 1
            if sim_score >= simulated_threshold:
                simulated_selected[group] = simulated_selected.get(group, 0) + 1

        baseline_rates = calculate_group_selection_rates(group_counts, baseline_selected)
        simulated_rates = calculate_group_selection_rates(group_counts, simulated_selected)

        base_di = calculate_disparate_impact(group_counts, baseline_selected)
        sim_di = calculate_disparate_impact(group_counts, simulated_selected)

        base_val = base_di.get("calculated_value")
        sim_val = sim_di.get("calculated_value")

        parity_imp = 0.0
        if base_val is not None and sim_val is not None:
            parity_imp = round(sim_val - base_val, 4)

        base_pass = sum(baseline_selected.values())
        sim_pass = sum(simulated_selected.values())

        if simulated_threshold < baseline_threshold:
            trade_off = (
                f"Lowering threshold from {baseline_threshold}% to {simulated_threshold}% "
                f"increases candidate advancement by {sim_pass - base_pass} candidates. "
            )
        elif simulated_threshold > baseline_threshold:
            trade_off = (
                f"Raising threshold from {baseline_threshold}% to {simulated_threshold}% "
                f"reduces advancement by {base_pass - sim_pass} candidates. "
            )
        else:
            trade_off = "Threshold remains unchanged. "

        if sim_val and sim_val >= 0.80:
            trade_off += "Simulated settings satisfy the 80% disparate impact standard."
        elif sim_val:
            trade_off += f"Simulated disparate impact is {sim_val:.2f}, which remains below the 0.80 benchmark."

        return {
            "job_id": job_id,
            "baseline_threshold": baseline_threshold,
            "simulated_threshold": simulated_threshold,
            "baseline_pass_count": base_pass,
            "simulated_pass_count": sim_pass,
            "baseline_selection_rates": baseline_rates,
            "simulated_selection_rates": simulated_rates,
            "baseline_disparate_impact": base_val,
            "simulated_disparate_impact": sim_val,
            "projected_parity_improvement": parity_imp,
            "trade_off_analysis": trade_off,
        }
