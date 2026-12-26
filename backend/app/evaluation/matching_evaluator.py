"""Evaluation engine for HireCraft AI Resume & Job Matching.

Computes:
- Precision@K (K=1, 3)
- Recall@K (K=1, 3)
- NDCG@K (Normalized Discounted Cumulative Gain)
- Matching consistency (deterministic stability across repeated runs)
- Skill extraction precision and recall against human ground-truth labels
- Processing latency (per candidate parsing & scoring in milliseconds)
"""

from __future__ import annotations

import json
import math
import time
from pathlib import Path
from typing import Any

from app.services.candidate.resume_parser.skill_matcher import SkillMatcher
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.skill_graph import SkillGraph


def dcg_at_k(relevances: list[float], k: int) -> float:
    """Discounted Cumulative Gain at rank K."""
    relevances = relevances[:k]
    if not relevances:
        return 0.0
    return sum(rel / math.log2(idx + 2) for idx, rel in enumerate(relevances))


def ndcg_at_k(predicted_relevances: list[float], ideal_relevances: list[float], k: int) -> float:
    """Normalized Discounted Cumulative Gain at rank K."""
    dcg = dcg_at_k(predicted_relevances, k)
    idcg = dcg_at_k(sorted(ideal_relevances, reverse=True), k)
    if idcg <= 0.0:
        return 0.0
    return round(dcg / idcg, 4)


class MatchingEvaluator:
    def __init__(self, dataset_path: str | Path | None = None) -> None:
        if dataset_path is None:
            dataset_path = (
                Path(__file__).parent / "data" / "matching_benchmark.json"
            )
        self.dataset_path = Path(dataset_path)
        with open(self.dataset_path, "r", encoding="utf-8") as f:
            self.data = json.load(f)

    def run_evaluation(self) -> dict[str, Any]:
        jobs = self.data.get("eval_jobs", [])
        all_precision_1: list[float] = []
        all_precision_3: list[float] = []
        all_recall_3: list[float] = []
        all_ndcg_3: list[float] = []
        all_skill_precisions: list[float] = []
        all_skill_recalls: list[float] = []
        latencies_ms: list[float] = []
        consistency_checks: list[bool] = []

        job_results = []

        for job in jobs:
            required_skills = job["required_skills"]
            preferred_skills = job.get("preferred_skills", [])
            candidates = job["candidates"]

            scored_candidates = []
            for cand in candidates:
                start_time = time.perf_counter()

                # 1. Skill extraction from resume text
                extracted_raw = SkillMatcher.extract_skills(cand["resume_text"])
                extracted_skill_names = {s["name"].lower() for s in extracted_raw}

                # Ground truth comparison
                gt_skills_lower = {s.lower() for s in cand["ground_truth_skills"]}
                true_positives = len(extracted_skill_names & gt_skills_lower)
                # Count synonym matches as true positives as well
                for es in list(extracted_skill_names):
                    if es not in gt_skills_lower:
                        if any(SkillGraph.are_synonyms(es, gt) for gt in gt_skills_lower):
                            true_positives += 1

                p_skill = true_positives / max(len(extracted_skill_names), 1)
                r_skill = true_positives / max(len(gt_skills_lower), 1)
                all_skill_precisions.append(p_skill)
                all_skill_recalls.append(r_skill)

                # 2. Matching score calculation
                c_skills_list = [s["name"] for s in extracted_raw]
                score_res = MatchingEngine.calculate_skill_match_enhanced(
                    candidate_skills=c_skills_list,
                    required_skills=required_skills,
                    preferred_skills=preferred_skills,
                )
                score = score_res[0]

                # Semantic text similarity
                jd_text = f"{job['title']} {job['description']}"
                sem_sim = MatchingEngine.calculate_semantic_similarity(
                    cand["resume_text"], jd_text
                )
                overall_score = round(0.70 * score + 0.30 * sem_sim, 2)

                latency = (time.perf_counter() - start_time) * 1000.0
                latencies_ms.append(latency)

                # Consistency verification: recalculate and verify variance is 0.0
                second_score_res = MatchingEngine.calculate_skill_match_enhanced(
                    candidate_skills=c_skills_list,
                    required_skills=required_skills,
                    preferred_skills=preferred_skills,
                )
                consistency_checks.append(score_res[0] == second_score_res[0])

                scored_candidates.append({
                    "candidate_id": cand["candidate_id"],
                    "name": cand["name"],
                    "calculated_score": overall_score,
                    "ground_truth_relevance": cand["ground_truth_relevance"],
                    "extracted_skills": list(extracted_skill_names),
                })

            # Sort by calculated score descending
            scored_candidates.sort(key=lambda x: x["calculated_score"], reverse=True)

            # Evaluate Precision@K and Recall@K (threshold relevance >= 2 is relevant)
            ranked_relevances = [c["ground_truth_relevance"] for c in scored_candidates]
            total_relevant = sum(1 for r in ranked_relevances if r >= 2)

            # P@1
            p1 = 1.0 if ranked_relevances and ranked_relevances[0] >= 2 else 0.0
            all_precision_1.append(p1)

            # P@3
            top3 = ranked_relevances[:3]
            p3 = sum(1 for r in top3 if r >= 2) / max(len(top3), 1)
            all_precision_3.append(p3)

            # R@3
            r3 = sum(1 for r in top3 if r >= 2) / max(total_relevant, 1)
            all_recall_3.append(r3)

            # NDCG@3
            ndcg3 = ndcg_at_k(ranked_relevances, ranked_relevances, 3)
            all_ndcg_3.append(ndcg3)

            job_results.append({
                "job_id": job["job_id"],
                "title": job["title"],
                "candidates_evaluated": len(candidates),
                "precision_at_1": p1,
                "precision_at_3": round(p3, 4),
                "recall_at_3": round(r3, 4),
                "ndcg_at_3": ndcg3,
                "ranking": [
                    {
                        "candidate_id": c["candidate_id"],
                        "score": c["calculated_score"],
                        "relevance": c["ground_truth_relevance"],
                    }
                    for c in scored_candidates
                ],
            })

        mean_p1 = round(sum(all_precision_1) / max(len(all_precision_1), 1), 4)
        mean_p3 = round(sum(all_precision_3) / max(len(all_precision_3), 1), 4)
        mean_r3 = round(sum(all_recall_3) / max(len(all_recall_3), 1), 4)
        mean_ndcg3 = round(sum(all_ndcg_3) / max(len(all_ndcg_3), 1), 4)
        mean_skill_p = round(sum(all_skill_precisions) / max(len(all_skill_precisions), 1), 4)
        mean_skill_r = round(sum(all_skill_recalls) / max(len(all_skill_recalls), 1), 4)
        mean_latency = round(sum(latencies_ms) / max(len(latencies_ms), 1), 2)
        consistency_pct = (
            round(sum(1 for c in consistency_checks if c) / max(len(consistency_checks), 1) * 100.0, 2)
        )

        return {
            "status": "success",
            "eval_summary": {
                "precision_at_1": mean_p1,
                "precision_at_3": mean_p3,
                "recall_at_3": mean_r3,
                "ndcg_at_3": mean_ndcg3,
                "skill_extraction_precision": mean_skill_p,
                "skill_extraction_recall": mean_skill_r,
                "matching_consistency_pct": consistency_pct,
                "mean_processing_latency_ms": mean_latency,
            },
            "job_results": job_results,
            "total_candidates_evaluated": len(latencies_ms),
        }


if __name__ == "__main__":
    evaluator = MatchingEvaluator()
    results = evaluator.run_evaluation()
    print(json.dumps(results, indent=2))
