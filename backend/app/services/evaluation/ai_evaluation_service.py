"""Comprehensive AI Model Evaluation & Intelligence Service.

Reuses HireCraft AI's existing deterministic engines:
- MatchingEvaluator (ranking metrics: P@1, P@3, R@3, NDCG@3, consistency, latency)
- MatchingEngine (hybrid, skill-only, semantic similarity, score_contributions)
- SkillMatcher & SkillGraph (skill extraction & synonym matching)
- ResumeIntelligenceEngine (skills, education, experience, certifications parsing)
- llm_router (in-process runtime telemetry & configured provider metadata)

Strict honesty guarantees:
- Never fabricates metrics, LLM superiority claims, or production accuracy.
- Never exposes API keys, prompts, or real candidate PII.
- Clearly labels data origin: synthetic labelled benchmark vs live DB/runtime records.
"""

from __future__ import annotations

import csv
import io
import json
import re
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_core.llm_router import llm_router
from app.domain.enums import ResumeStatus
from app.domain.evaluation_models import AIEvaluationRun
from app.domain.models import Job, Resume, ScreeningResult
from app.evaluation.matching_evaluator import MatchingEvaluator, ndcg_at_k
from app.services.candidate.resume_parser.engine import ResumeIntelligenceEngine
from app.services.candidate.resume_parser.skill_matcher import SkillMatcher
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.skill_graph import SkillGraph

EVAL_DATA_DIR = Path(__file__).resolve().parents[2] / "evaluation" / "data"
MATCHING_BENCHMARK_PATH = EVAL_DATA_DIR / "matching_benchmark.json"
PARSING_BENCHMARK_PATH = EVAL_DATA_DIR / "resume_parsing_benchmark.json"

ALLOWED_DATASETS: dict[str, dict[str, Any]] = {
    "default_synthetic_v1": {
        "name": "default_synthetic_v1",
        "label": "HireCraft Labelled Benchmark v1.0 (Synthetic)",
        "description": (
            "Combines matching_benchmark.json (job-candidate relevance & skill labels) "
            "with resume_parsing_benchmark.json (annotated skills, education, experience, "
            "certifications). Contains zero real candidate PII."
        ),
        "data_origin": "synthetic_annotated_benchmark",
        "contains_real_pii": False,
        "matching_path": MATCHING_BENCHMARK_PATH,
        "parsing_path": PARSING_BENCHMARK_PATH,
    }
}


# ─── Pure Metric Helpers (easily unit-testable) ────────────────────────────


def compute_binary_classification_metrics(
    y_true: list[int],
    y_pred: list[int],
) -> dict[str, Any]:
    """Compute binary classification metrics & confusion matrix safely.

    Args:
        y_true: Ground-truth binary labels (0 or 1).
        y_pred: Predicted binary labels (0 or 1).
    """
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have equal length")

    tp = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 1)
    fp = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 1)
    tn = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 0)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 0)
    total = len(y_true)

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0
    accuracy = (tp + tn) / total if total > 0 else 0.0

    return {
        "dataset_size": total,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "correct_predictions": tp + tn,
        "incorrect_predictions": fp + fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1_score": round(f1, 4),
        "accuracy": round(accuracy, 4),
        "confusion_matrix": {
            "labels": ["Not Relevant (0)", "Relevant (1)"],
            "matrix": [[tn, fp], [fn, tp]],
        },
    }


def _safe_ratio(numerator: int, denominator: int) -> float:
    return round(numerator / denominator, 4) if denominator > 0 else 0.0


def _skill_set_match(extracted: set[str], ground_truth: set[str]) -> tuple[set[str], set[str], set[str]]:
    """Return (matched_gt, missing_gt, unexpected_extracted) using SkillGraph synonyms."""
    matched_gt: set[str] = set()
    matched_ext: set[str] = set()

    for gt in ground_truth:
        if gt in extracted:
            matched_gt.add(gt)
            matched_ext.add(gt)
            continue
        for ext in extracted:
            if SkillGraph.are_synonyms(ext, gt):
                matched_gt.add(gt)
                matched_ext.add(ext)
                break

    missing_gt = ground_truth - matched_gt
    unexpected_ext = extracted - matched_ext
    return matched_gt, missing_gt, unexpected_ext


def _keyword_baseline_score(resume_text: str, required_skills: list[str], preferred_skills: list[str]) -> float:
    """Simple lexical keyword-overlap fallback baseline (0-100)."""
    target_skills = list(required_skills) + list(preferred_skills)
    if not target_skills:
        return 0.0
    text_lower = resume_text.lower()
    hits = 0
    for skill in target_skills:
        pattern = r"\b" + re.escape(skill.lower()) + r"\b"
        if re.search(pattern, text_lower) or skill.lower() in text_lower:
            hits += 1
    return round((hits / len(target_skills)) * 100.0, 2)


def _normalize_text(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def _text_overlap_match(expected: str, candidates: list[str]) -> bool:
    exp_norm = _normalize_text(expected)
    if not exp_norm:
        return False
    exp_tokens = set(exp_norm.split())
    for cand in candidates:
        cand_norm = _normalize_text(cand)
        if not cand_norm:
            continue
        if exp_norm in cand_norm or cand_norm in exp_norm:
            return True
        cand_tokens = set(cand_norm.split())
        if exp_tokens and len(exp_tokens & cand_tokens) / len(exp_tokens) >= 0.6:
            return True
    return False


# ─── Main Evaluation Service ───────────────────────────────────────────────


class AIEvaluationService:
    """Orchestrates benchmark evaluation, monitoring, history, comparison, and export."""

    def __init__(self, db: AsyncSession | None = None) -> None:
        self.db = db

    @staticmethod
    def list_datasets() -> list[dict[str, Any]]:
        """Return dataset metadata only (never raw candidate PII)."""
        items: list[dict[str, Any]] = []
        for meta in ALLOWED_DATASETS.values():
            with open(meta["matching_path"], "r", encoding="utf-8") as f:
                m_data = json.load(f)
            with open(meta["parsing_path"], "r", encoding="utf-8") as f:
                p_data = json.load(f)
            matching_pairs = sum(len(j.get("candidates", [])) for j in m_data.get("eval_jobs", []))
            items.append({
                "name": meta["name"],
                "label": meta["label"],
                "description": meta["description"],
                "data_origin": meta["data_origin"],
                "contains_real_pii": meta["contains_real_pii"],
                "matching_version": m_data.get("benchmark_version", "1.0.0"),
                "parsing_version": p_data.get("benchmark_version", "1.0.0"),
                "matching_jobs": len(m_data.get("eval_jobs", [])),
                "matching_pairs": matching_pairs,
                "annotated_resumes": len(p_data.get("resumes", [])),
            })
        return items

    @staticmethod
    def evaluate_matching_and_models(
        matching_path: Path = MATCHING_BENCHMARK_PATH,
        threshold: float = 50.0,
    ) -> dict[str, Any]:
        """Compute classification metrics, ranking metrics, model comparison, and explainability quality."""
        with open(matching_path, "r", encoding="utf-8") as f:
            raw_data = json.load(f)

        # 1. Existing ranking evaluator (preserves 100% compatibility)
        base_evaluator = MatchingEvaluator(matching_path)
        base_results = base_evaluator.run_evaluation()

        jobs = raw_data.get("eval_jobs", [])

        # Per-approach collectors
        approaches: dict[str, dict[str, Any]] = {
            "hybrid": {
                "model_id": "hybrid_matching_v1",
                "label": "Hybrid Matcher (0.70 Skill + 0.30 Semantic)",
                "category": "active_production",
                "limitations": "Small synthetic benchmark (n=7 pairs). Weighted linear blend without LLM reasoning.",
                "y_true": [],
                "y_pred": [],
                "pos_scores": [],
                "neg_scores": [],
                "latencies": [],
                "job_ndcgs": [],
            },
            "skill_only": {
                "model_id": "skill_based_v1",
                "label": "Skill-Based Matcher (SkillMatcher + SkillGraph)",
                "category": "component",
                "limitations": "Ignores free-text context outside extracted skills dictionary.",
                "y_true": [],
                "y_pred": [],
                "pos_scores": [],
                "neg_scores": [],
                "latencies": [],
                "job_ndcgs": [],
            },
            "semantic_only": {
                "model_id": "semantic_similarity_v1",
                "label": "Semantic Similarity Matcher",
                "category": "component",
                "limitations": (
                    f"Active backend: {MatchingEngine.semantic_backend()}. "
                    "Pure text similarity can dilute exact required skill gaps."
                ),
                "y_true": [],
                "y_pred": [],
                "pos_scores": [],
                "neg_scores": [],
                "latencies": [],
                "job_ndcgs": [],
            },
            "keyword_fallback": {
                "model_id": "keyword_overlap_fallback",
                "label": "Keyword Overlap Baseline (Rule-Based Fallback)",
                "category": "fallback_baseline",
                "limitations": "Naive substring/token matching; no synonym awareness, section parsing, or semantic context.",
                "y_true": [],
                "y_pred": [],
                "pos_scores": [],
                "neg_scores": [],
                "latencies": [],
                "job_ndcgs": [],
            },
        }

        predictions: list[dict[str, Any]] = []

        # Explainability accumulators
        total_matched_skills = 0
        matched_skills_with_evidence = 0
        total_missing_required = 0
        missing_required_confirmed = 0
        factor_checked = 0
        factor_aligned = 0
        unsupported_claims: list[dict[str, Any]] = []

        for job in jobs:
            req_skills = job.get("required_skills", [])
            pref_skills = job.get("preferred_skills", [])
            jd_text = f"{job.get('title', '')} {job.get('description', '')}"

            job_scored: dict[str, list[tuple[float, int]]] = {k: [] for k in approaches}

            for cand in job.get("candidates", []):
                resume_text = cand.get("resume_text", "")
                gt_rel = int(cand.get("ground_truth_relevance", 0))
                gt_bin = 1 if gt_rel >= 2 else 0
                cand_id = cand.get("candidate_id", "unknown")

                # Skill-only
                t0 = time.perf_counter()
                extracted_raw = SkillMatcher.extract_skills(resume_text)
                extracted_names = [s["name"] for s in extracted_raw]
                skill_res = MatchingEngine.calculate_skill_match_enhanced(
                    candidate_skills=extracted_names,
                    required_skills=req_skills,
                    preferred_skills=pref_skills,
                )
                skill_latency = (time.perf_counter() - t0) * 1000.0
                skill_score = float(skill_res[0])
                matched_skills = list(skill_res[1])
                missing_req = list(skill_res[2])

                # Semantic-only
                t1 = time.perf_counter()
                sem_score = float(MatchingEngine.calculate_semantic_similarity(resume_text, jd_text))
                sem_latency = (time.perf_counter() - t1) * 1000.0

                # Hybrid (matches existing MatchingEvaluator formula)
                hybrid_score = round(0.70 * skill_score + 0.30 * sem_score, 2)
                hybrid_latency = skill_latency + sem_latency

                # Keyword overlap baseline
                t2 = time.perf_counter()
                kw_score = _keyword_baseline_score(resume_text, req_skills, pref_skills)
                kw_latency = (time.perf_counter() - t2) * 1000.0

                score_map = {
                    "hybrid": (hybrid_score, hybrid_latency),
                    "skill_only": (skill_score, skill_latency),
                    "semantic_only": (sem_score, sem_latency),
                    "keyword_fallback": (kw_score, kw_latency),
                }

                for key, (val, lat) in score_map.items():
                    pred_bin = 1 if val >= threshold else 0
                    a = approaches[key]
                    a["y_true"].append(gt_bin)
                    a["y_pred"].append(pred_bin)
                    a["latencies"].append(lat)
                    if gt_bin == 1:
                        a["pos_scores"].append(val)
                    else:
                        a["neg_scores"].append(val)
                    job_scored[key].append((val, gt_rel))

                hybrid_pred = 1 if hybrid_score >= threshold else 0
                predictions.append({
                    "job_id": job.get("job_id"),
                    "job_title": job.get("title"),
                    "candidate_id": cand_id,
                    "ground_truth_relevance": gt_rel,
                    "ground_truth_label": gt_bin,
                    "predicted_label": hybrid_pred,
                    "correct": hybrid_pred == gt_bin,
                    "hybrid_score": hybrid_score,
                    "skill_score": round(skill_score, 2),
                    "semantic_score": round(sem_score, 2),
                    "keyword_baseline_score": kw_score,
                })

                # --- Explainability Quality Checks ---
                resume_lower = resume_text.lower()
                extracted_lower = {s.lower() for s in extracted_names}

                for m_skill in matched_skills:
                    total_matched_skills += 1
                    m_low = m_skill.lower()
                    direct_in_text = m_low in resume_lower
                    synonym_in_text = any(
                        SkillGraph.are_synonyms(es, m_low) and es in resume_lower
                        for es in extracted_lower
                    )
                    if direct_in_text or synonym_in_text:
                        matched_skills_with_evidence += 1
                    else:
                        unsupported_claims.append({
                            "job_id": job.get("job_id"),
                            "candidate_id": cand_id,
                            "type": "matched_skill_without_text_evidence",
                            "skill": m_skill,
                        })

                for miss in missing_req:
                    total_missing_required += 1
                    present_contradiction = any(
                        MatchingEngine.is_exact_or_synonym_match(es, miss)
                        for es in extracted_names
                    )
                    if not present_contradiction:
                        missing_required_confirmed += 1
                    else:
                        unsupported_claims.append({
                            "job_id": job.get("job_id"),
                            "candidate_id": cand_id,
                            "type": "missing_skill_contradicts_extracted",
                            "skill": miss,
                        })

                # Verify score_contributions aligns with calculate_overall_score
                dim_scores = {
                    "skills": int(skill_score),
                    "experience": 50,
                    "education": 50,
                    "projects": 50,
                    "certifications": 50,
                    "location": 60,
                    "employment_type": 70,
                    "semantic": int(sem_score),
                }
                overall_composite = MatchingEngine.calculate_overall_score(
                    skill=dim_scores["skills"],
                    experience=dim_scores["experience"],
                    education=dim_scores["education"],
                    project=dim_scores["projects"],
                    certification=dim_scores["certifications"],
                    location=dim_scores["location"],
                    employment_type=dim_scores["employment_type"],
                    semantic=dim_scores["semantic"],
                )
                contribs = MatchingEngine.score_contributions(dim_scores)
                contrib_sum = sum(c["contribution"] for c in contribs)
                factor_checked += 1
                if abs(contrib_sum - overall_composite) <= 1.5:
                    factor_aligned += 1

            # Per-job NDCG@3 for each approach
            ideal_rels = [r for _, r in job_scored["hybrid"]]
            for key, scored_list in job_scored.items():
                sorted_rels = [r for _, r in sorted(scored_list, key=lambda x: x[0], reverse=True)]
                approaches[key]["job_ndcgs"].append(ndcg_at_k(sorted_rels, ideal_rels, 3))

        # Build model comparison summary
        model_comparison: list[dict[str, Any]] = []
        hybrid_cls_metrics: dict[str, Any] = {}

        for key in ("hybrid", "skill_only", "semantic_only", "keyword_fallback"):
            a = approaches[key]
            cls_m = compute_binary_classification_metrics(a["y_true"], a["y_pred"])
            if key == "hybrid":
                hybrid_cls_metrics = cls_m
            mean_ndcg = round(sum(a["job_ndcgs"]) / max(len(a["job_ndcgs"]), 1), 4)
            mean_lat = round(sum(a["latencies"]) / max(len(a["latencies"]), 1), 3)
            avg_pos = round(sum(a["pos_scores"]) / max(len(a["pos_scores"]), 1), 2) if a["pos_scores"] else None
            avg_neg = round(sum(a["neg_scores"]) / max(len(a["neg_scores"]), 1), 2) if a["neg_scores"] else None
            model_comparison.append({
                "model_id": a["model_id"],
                "label": a["label"],
                "category": a["category"],
                "comparable": True,
                "precision": cls_m["precision"],
                "recall": cls_m["recall"],
                "f1_score": cls_m["f1_score"],
                "accuracy": cls_m["accuracy"],
                "ndcg_at_3": mean_ndcg,
                "mean_latency_ms": mean_lat,
                "avg_score_positive": avg_pos,
                "avg_score_negative": avg_neg,
                "limitations": a["limitations"],
            })

        # Add configured LLM providers transparently as non-comparable rows (never claim accuracy!)
        for prov in llm_router.list_providers():
            model_comparison.append({
                "model_id": f"llm_{prov['name']}",
                "label": f"LLM Provider: {prov['name']} ({prov['model']})",
                "category": "configured_llm_provider",
                "comparable": False,
                "status": prov["status"],
                "precision": None,
                "recall": None,
                "f1_score": None,
                "accuracy": None,
                "ndcg_at_3": None,
                "mean_latency_ms": prov["avg_latency_ms"] if prov["total_requests"] > 0 else None,
                "avg_score_positive": None,
                "avg_score_negative": None,
                "limitations": (
                    "Configured LLM provider is used for conversational/generative workflows, not offline "
                    "deterministic scoring. No accuracy superiority is claimed without a live labelled evaluation run."
                ),
            })

        classification_metrics = {
            **hybrid_cls_metrics,
            "threshold": threshold,
            "positive_label_rule": "ground_truth_relevance >= 2",
            "prediction_rule": f"hybrid_score >= {threshold}",
            "metric_distinction_note": (
                "Classification metrics (Precision, Recall, F1, Accuracy) evaluate binary relevant/not-relevant "
                "decisions at the selected threshold. They are distinct from continuous candidate-job similarity "
                "scores (0-100) and ranking metrics (P@K, NDCG@K)."
            ),
            "data_origin": "synthetic_annotated_benchmark",
            "predictions": predictions,
        }

        ranking_metrics = {
            **base_results["eval_summary"],
            "total_jobs_evaluated": len(jobs),
            "total_pairs_evaluated": len(predictions),
            "data_origin": "synthetic_annotated_benchmark",
            "job_results": base_results["job_results"],
        }

        explainability_metrics = {
            "data_origin": "synthetic_annotated_benchmark",
            "matched_skill_evidence_rate": _safe_ratio(matched_skills_with_evidence, total_matched_skills),
            "matched_skills_verified": matched_skills_with_evidence,
            "total_matched_skills": total_matched_skills,
            "missing_skill_accuracy_rate": _safe_ratio(missing_required_confirmed, total_missing_required),
            "missing_skills_confirmed": missing_required_confirmed,
            "total_missing_required": total_missing_required,
            "factor_alignment_rate": _safe_ratio(factor_aligned, factor_checked),
            "factor_checks_passed": factor_aligned,
            "factor_checks_total": factor_checked,
            "unsupported_claims_count": len(unsupported_claims),
            "unsupported_claims": unsupported_claims[:25],
            "note": (
                "Evaluates whether matched skills trace to resume text, missing required skills do not "
                "contradict extracted skills, and sum of score_contributions() matches overall composite score."
            ),
        }

        return {
            "dataset_version": raw_data.get("benchmark_version", "1.0.0"),
            "dataset_size": len(predictions),
            "classification_metrics": classification_metrics,
            "ranking_metrics": ranking_metrics,
            "model_comparison": model_comparison,
            "explainability_metrics": explainability_metrics,
        }

    @staticmethod
    def evaluate_resume_parsing(
        parsing_path: Path = PARSING_BENCHMARK_PATH,
    ) -> dict[str, Any]:
        """Evaluate ResumeIntelligenceEngine on synthetic annotated resumes."""
        with open(parsing_path, "r", encoding="utf-8") as f:
            raw_data = json.load(f)

        resumes = raw_data.get("resumes", [])
        skill_tp = 0
        skill_ext_total = 0
        skill_gt_total = 0

        edu_matched = 0
        edu_gt_total = 0
        edu_ext_total = 0

        exp_matched = 0
        exp_gt_total = 0
        exp_ext_total = 0

        cert_matched = 0
        cert_gt_total = 0
        cert_ext_total = 0

        per_resume: list[dict[str, Any]] = []
        latencies_ms: list[float] = []

        for item in resumes:
            tmp_path: str | None = None
            try:
                with tempfile.NamedTemporaryFile(
                    mode="w",
                    suffix=".txt",
                    encoding="utf-8",
                    delete=False,
                ) as tmp:
                    tmp.write(item["resume_text"])
                    tmp_path = tmp.name

                t0 = time.perf_counter()
                profile, legacy = ResumeIntelligenceEngine.parse_file(tmp_path)
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
            finally:
                if tmp_path:
                    Path(tmp_path).unlink(missing_ok=True)

            # Skills
            ext_skills = {s.name.lower() for s in profile.skills}
            gt_skills = {s.lower() for s in item.get("ground_truth_skills", [])}
            m_gt, miss_gt, unexp_ext = _skill_set_match(ext_skills, gt_skills)
            skill_tp += len(m_gt)
            skill_ext_total += len(ext_skills)
            skill_gt_total += len(gt_skills)

            # Education
            ext_edu_strings = [
                f"{e.degree or ''} {e.institution or ''} {e.raw_text or ''}".strip()
                for e in profile.education
            ]
            gt_edu_list = item.get("ground_truth_education", [])
            missing_edu: list[str] = []
            r_edu_hit = 0
            for edu in gt_edu_list:
                deg = edu.get("degree", "")
                inst = edu.get("institution", "")
                if _text_overlap_match(deg, ext_edu_strings) or _text_overlap_match(inst, ext_edu_strings):
                    r_edu_hit += 1
                else:
                    missing_edu.append(f"{deg} - {inst}".strip(" -"))
            edu_matched += r_edu_hit
            edu_gt_total += len(gt_edu_list)
            edu_ext_total += len(profile.education)

            # Experience
            ext_exp_strings = [
                f"{e.job_title or ''} {e.company or ''} {e.source_text or ''}".strip()
                for e in profile.experience
            ]
            gt_exp_list = item.get("ground_truth_experience", [])
            missing_exp: list[str] = []
            r_exp_hit = 0
            for exp in gt_exp_list:
                title = exp.get("title", "")
                comp = exp.get("company", "")
                if _text_overlap_match(title, ext_exp_strings) or _text_overlap_match(comp, ext_exp_strings):
                    r_exp_hit += 1
                else:
                    missing_exp.append(f"{title} @ {comp}".strip(" @"))
            exp_matched += r_exp_hit
            exp_gt_total += len(gt_exp_list)
            exp_ext_total += len(profile.experience)

            # Certifications
            ext_cert_strings = [c.name for c in profile.certifications if c.name]
            gt_cert_list = item.get("ground_truth_certifications", [])
            missing_cert: list[str] = []
            r_cert_hit = 0
            for cert in gt_cert_list:
                if _text_overlap_match(cert, ext_cert_strings):
                    r_cert_hit += 1
                else:
                    missing_cert.append(cert)
            unexpected_certs = [
                c for c in ext_cert_strings
                if not any(_text_overlap_match(gt, [c]) for gt in gt_cert_list)
            ]
            cert_matched += r_cert_hit
            cert_gt_total += len(gt_cert_list)
            cert_ext_total += len(ext_cert_strings)

            sp = _safe_ratio(len(m_gt), len(ext_skills))
            sr = _safe_ratio(len(m_gt), len(gt_skills))
            per_resume.append({
                "resume_id": item["id"],
                "role_category": item.get("role_category"),
                "skill_precision": sp,
                "skill_recall": sr,
                "missing_skills": sorted(miss_gt),
                "unexpected_skills": sorted(unexp_ext),
                "education_matched": r_edu_hit,
                "education_expected": len(gt_edu_list),
                "missing_education": missing_edu,
                "experience_matched": r_exp_hit,
                "experience_expected": len(gt_exp_list),
                "missing_experience": missing_exp,
                "certifications_matched": r_cert_hit,
                "certifications_expected": len(gt_cert_list),
                "missing_certifications": missing_cert,
                "unexpected_certifications": unexpected_certs,
            })

        skill_p = _safe_ratio(skill_tp, skill_ext_total)
        skill_r = _safe_ratio(skill_tp, skill_gt_total)
        skill_f1 = round((2 * skill_p * skill_r) / (skill_p + skill_r), 4) if (skill_p + skill_r) > 0 else 0.0

        return {
            "data_origin": "synthetic_annotated_benchmark",
            "contains_real_pii": False,
            "benchmark_version": raw_data.get("benchmark_version", "1.0.0"),
            "resumes_evaluated": len(resumes),
            "mean_parse_latency_ms": round(sum(latencies_ms) / max(len(latencies_ms), 1), 2),
            "skill_extraction_precision": skill_p,
            "skill_extraction_recall": skill_r,
            "skill_extraction_f1": skill_f1,
            "education_extraction_accuracy": _safe_ratio(edu_matched, edu_gt_total),
            "education_matched": edu_matched,
            "education_expected": edu_gt_total,
            "education_extracted": edu_ext_total,
            "experience_extraction_accuracy": _safe_ratio(exp_matched, exp_gt_total),
            "experience_matched": exp_matched,
            "experience_expected": exp_gt_total,
            "experience_extracted": exp_ext_total,
            "certification_extraction_accuracy": _safe_ratio(cert_matched, cert_gt_total),
            "certifications_matched": cert_matched,
            "certifications_expected": cert_gt_total,
            "certifications_extracted": cert_ext_total,
            "per_resume": per_resume,
        }

    async def get_system_monitoring(
        self,
        *,
        organization_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        """Return strictly measured AI system monitoring data (no fabrication)."""
        telemetry = llm_router.get_telemetry()
        db_stats: dict[str, Any] = {
            "scope": "persisted_database_records",
            "organization_scoped": organization_id is not None,
            "total_screenings": None,
            "total_resumes": None,
            "parsed_resumes": None,
            "failed_resumes": None,
            "processing_resumes": None,
            "total_evaluation_runs": None,
        }

        if self.db is not None:
            # Screening count (org-scoped when organization_id is provided)
            sc_stmt = select(func.count(ScreeningResult.id))
            if organization_id is not None:
                sc_stmt = sc_stmt.join(Job, ScreeningResult.job_id == Job.id).where(
                    Job.organization_id == organization_id
                )
            db_stats["total_screenings"] = int((await self.db.execute(sc_stmt)).scalar() or 0)

            # Resume parsing counts (platform-wide for super_admin; unavailable per-org without link)
            if organization_id is None:
                r_total = await self.db.execute(select(func.count(Resume.id)))
                r_parsed = await self.db.execute(
                    select(func.count(Resume.id)).where(Resume.status == ResumeStatus.PARSED.value)
                )
                r_failed = await self.db.execute(
                    select(func.count(Resume.id)).where(Resume.status == ResumeStatus.FAILED.value)
                )
                r_proc = await self.db.execute(
                    select(func.count(Resume.id)).where(Resume.status == ResumeStatus.PROCESSING.value)
                )
                db_stats["total_resumes"] = int(r_total.scalar() or 0)
                db_stats["parsed_resumes"] = int(r_parsed.scalar() or 0)
                db_stats["failed_resumes"] = int(r_failed.scalar() or 0)
                db_stats["processing_resumes"] = int(r_proc.scalar() or 0)

            ev_stmt = select(func.count(AIEvaluationRun.id))
            if organization_id is not None:
                ev_stmt = ev_stmt.where(AIEvaluationRun.organization_id == organization_id)
            db_stats["total_evaluation_runs"] = int((await self.db.execute(ev_stmt)).scalar() or 0)

        unavailable_metrics = [
            "Persistent cross-restart LLM request logs and token billing totals (current LLM counters are in-process only).",
            "Real-world production screening precision/recall against post-hire outcomes (no verified production labels).",
            "Live LLM provider benchmark accuracy (requires an explicit paid/live evaluation run).",
        ]
        if organization_id is not None:
            unavailable_metrics.append(
                "Organization-specific resume parsing counts (resumes belong to candidate profiles globally)."
            )

        return {
            "llm_runtime": telemetry,
            "database_records": db_stats,
            "semantic_backend": MatchingEngine.semantic_backend(),
            "unavailable_metrics": unavailable_metrics,
        }

    async def run_and_persist(
        self,
        *,
        version_label: str,
        dataset_name: str,
        threshold: float,
        triggered_by_id: uuid.UUID,
        organization_id: uuid.UUID | None,
        notes: str | None = None,
    ) -> AIEvaluationRun:
        if self.db is None:
            raise RuntimeError("Database session required to persist evaluation run")
        if dataset_name not in ALLOWED_DATASETS:
            raise ValueError(f"Unsupported dataset: {dataset_name}")

        meta = ALLOWED_DATASETS[dataset_name]
        match_eval = self.evaluate_matching_and_models(meta["matching_path"], threshold=threshold)
        parse_eval = self.evaluate_resume_parsing(meta["parsing_path"])
        monitoring = await self.get_system_monitoring(organization_id=organization_id)

        run = AIEvaluationRun(
            version_label=version_label.strip(),
            organization_id=organization_id,
            triggered_by_id=triggered_by_id,
            dataset_name=dataset_name,
            dataset_version=match_eval["dataset_version"],
            dataset_size=match_eval["dataset_size"],
            threshold=threshold,
            status="completed",
            classification_metrics=match_eval["classification_metrics"],
            ranking_metrics=match_eval["ranking_metrics"],
            model_comparison=match_eval["model_comparison"],
            parsing_metrics=parse_eval,
            explainability_metrics=match_eval["explainability_metrics"],
            system_snapshot=monitoring,
            notes=notes.strip() if notes else None,
        )
        self.db.add(run)
        await self.db.commit()
        await self.db.refresh(run)
        return run

    async def list_runs(
        self,
        *,
        organization_id: uuid.UUID | None,
        is_platform_admin: bool,
        limit: int = 25,
    ) -> list[AIEvaluationRun]:
        if self.db is None:
            raise RuntimeError("Database session required")
        stmt = select(AIEvaluationRun).order_by(AIEvaluationRun.created_at.desc()).limit(limit)
        if not is_platform_admin:
            stmt = stmt.where(AIEvaluationRun.organization_id == organization_id)
        elif organization_id is not None:
            stmt = stmt.where(AIEvaluationRun.organization_id == organization_id)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_run(self, run_id: uuid.UUID) -> AIEvaluationRun | None:
        if self.db is None:
            raise RuntimeError("Database session required")
        result = await self.db.execute(select(AIEvaluationRun).where(AIEvaluationRun.id == run_id))
        return result.scalar_one_or_none()

    @staticmethod
    def compare_runs(base: AIEvaluationRun, target: AIEvaluationRun) -> dict[str, Any]:
        def _delta(a: float | int | None, b: float | int | None) -> float | None:
            if a is None or b is None:
                return None
            return round(float(b) - float(a), 4)

        bc = base.classification_metrics or {}
        tc = target.classification_metrics or {}
        br = base.ranking_metrics or {}
        tr = target.ranking_metrics or {}
        bp = base.parsing_metrics or {}
        tp = target.parsing_metrics or {}
        be = base.explainability_metrics or {}
        te = target.explainability_metrics or {}

        metrics = [
            ("Classification Precision", bc.get("precision"), tc.get("precision")),
            ("Classification Recall", bc.get("recall"), tc.get("recall")),
            ("Classification F1-Score", bc.get("f1_score"), tc.get("f1_score")),
            ("Classification Accuracy", bc.get("accuracy"), tc.get("accuracy")),
            ("Ranking Precision@1", br.get("precision_at_1"), tr.get("precision_at_1")),
            ("Ranking NDCG@3", br.get("ndcg_at_3"), tr.get("ndcg_at_3")),
            ("Parsing Skill Precision", bp.get("skill_extraction_precision"), tp.get("skill_extraction_precision")),
            ("Parsing Skill Recall", bp.get("skill_extraction_recall"), tp.get("skill_extraction_recall")),
            ("Parsing Education Accuracy", bp.get("education_extraction_accuracy"), tp.get("education_extraction_accuracy")),
            ("Parsing Experience Accuracy", bp.get("experience_extraction_accuracy"), tp.get("experience_extraction_accuracy")),
            ("Parsing Certification Accuracy", bp.get("certification_extraction_accuracy"), tp.get("certification_extraction_accuracy")),
            ("Explainability Evidence Rate", be.get("matched_skill_evidence_rate"), te.get("matched_skill_evidence_rate")),
            ("Explainability Missing-Skill Accuracy", be.get("missing_skill_accuracy_rate"), te.get("missing_skill_accuracy_rate")),
            ("Explainability Factor Alignment", be.get("factor_alignment_rate"), te.get("factor_alignment_rate")),
        ]

        return {
            "base_run": {
                "id": str(base.id),
                "version_label": base.version_label,
                "threshold": base.threshold,
                "created_at": base.created_at.isoformat() if base.created_at else None,
            },
            "target_run": {
                "id": str(target.id),
                "version_label": target.version_label,
                "threshold": target.threshold,
                "created_at": target.created_at.isoformat() if target.created_at else None,
            },
            "deltas": [
                {
                    "metric": name,
                    "base": b_val,
                    "target": t_val,
                    "delta": _delta(b_val, t_val),
                }
                for name, b_val, t_val in metrics
            ],
        }

    @staticmethod
    def export_run_csv(run: AIEvaluationRun) -> str:
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["Section", "Metric", "Value", "Data Origin"])

        cls_m = run.classification_metrics or {}
        for key in ("threshold", "dataset_size", "tp", "fp", "tn", "fn", "precision", "recall", "f1_score", "accuracy"):
            writer.writerow(["classification", key, cls_m.get(key), cls_m.get("data_origin", "synthetic_annotated_benchmark")])

        rk = run.ranking_metrics or {}
        for key in ("precision_at_1", "precision_at_3", "recall_at_3", "ndcg_at_3", "matching_consistency_pct", "mean_processing_latency_ms"):
            writer.writerow(["ranking", key, rk.get(key), rk.get("data_origin", "synthetic_annotated_benchmark")])

        pm = run.parsing_metrics or {}
        for key in (
            "resumes_evaluated",
            "skill_extraction_precision",
            "skill_extraction_recall",
            "skill_extraction_f1",
            "education_extraction_accuracy",
            "experience_extraction_accuracy",
            "certification_extraction_accuracy",
            "mean_parse_latency_ms",
        ):
            writer.writerow(["resume_parsing", key, pm.get(key), pm.get("data_origin", "synthetic_annotated_benchmark")])

        ex = run.explainability_metrics or {}
        for key in (
            "matched_skill_evidence_rate",
            "missing_skill_accuracy_rate",
            "factor_alignment_rate",
            "unsupported_claims_count",
        ):
            writer.writerow(["explainability", key, ex.get(key), ex.get("data_origin", "synthetic_annotated_benchmark")])

        for row in run.model_comparison or []:
            writer.writerow([
                "model_comparison",
                row.get("label"),
                f"f1={row.get('f1_score')}, ndcg3={row.get('ndcg_at_3')}, latency_ms={row.get('mean_latency_ms')}, comparable={row.get('comparable')}",
                "synthetic_annotated_benchmark" if row.get("comparable") else "configured_provider_status",
            ])

        return output.getvalue()
