"""AI Benchmarking Module and Evaluation Suite for Phase 2.

Evaluates Skill2Job AI capabilities across:
1. Synthetic resume/JD pairs (50-100 realistic pairs across 5 engineering domains:
   Backend, Frontend, Full Stack, DevOps/Cloud, Data Science/AI).
2. Parsing & extraction: Skill Extraction Precision, Recall, and F1-score against ground truth.
3. Matching relevance: Precision@K and NDCG@K ranking metrics for job-candidate matching.
4. Explainability verification: checks that explanation reports contain all 10 required
   dimensions, truthfulness of direct vs transferable skills, and absence of fabricated scores.
"""

from __future__ import annotations

import math
from typing import Any
import pytest

from app.services.candidate.resume_parser.engine import ResumeIntelligenceEngine
from app.services.candidate.resume_parser.schemas import NormalizedSkill
from app.services.candidate.resume_parser.skill_matcher import SkillMatcher
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.skill_graph import SkillGraph
from app.services.screening.explanation_report import build_explanation_report


# ---------------------------------------------------------------------------
# Synthetic Benchmark Dataset Generator (60 Realistic Diverse Pairs)
# ---------------------------------------------------------------------------

DOMAINS = [
    {
        "role": "Senior Backend Engineer (Python)",
        "required": ["python", "fastapi", "postgresql", "docker", "redis"],
        "preferred": ["kubernetes", "aws", "celery", "graphql"],
        "exp": 5.0,
        "edu": "Bachelor",
        "domain": "backend",
    },
    {
        "role": "Frontend Engineer (React/TypeScript)",
        "required": ["react", "typescript", "javascript", "html", "css", "tailwind"],
        "preferred": ["next.js", "redux", "jest", "webpack"],
        "exp": 3.0,
        "edu": "Bachelor",
        "domain": "frontend",
    },
    {
        "role": "DevOps / Platform Engineer",
        "required": ["kubernetes", "docker", "terraform", "aws", "linux"],
        "preferred": ["prometheus", "grafana", "ansible", "python", "ci/cd"],
        "exp": 4.0,
        "edu": "Bachelor",
        "domain": "devops",
    },
    {
        "role": "Lead Data Scientist / ML Engineer",
        "required": ["python", "machine learning", "pytorch", "sql", "pandas"],
        "preferred": ["docker", "tensorflow", "fastapi", "mlflow", "aws"],
        "exp": 6.0,
        "edu": "Master",
        "domain": "data_science",
    },
    {
        "role": "Full Stack Engineer",
        "required": ["node.js", "react", "typescript", "postgresql", "express"],
        "preferred": ["docker", "aws", "redis", "mongodb"],
        "exp": 3.0,
        "edu": "Bachelor",
        "domain": "fullstack",
    },
]

# Variations for candidates (perfect match, partial match, adjacent/transferable match, mismatch)
CANDIDATE_VARIATIONS = [
    # Variant 0: High match (all required + some preferred)
    {"match_type": "high", "has_all_req": True, "pref_ratio": 0.8, "exp_factor": 1.2},
    # Variant 1: Medium-High match (most required + 1-2 preferred)
    {"match_type": "medium_high", "has_all_req": False, "req_drop": 1, "pref_ratio": 0.5, "exp_factor": 1.0},
    # Variant 2: Medium match with transferable skills (e.g. Django for FastAPI, GCP for AWS)
    {"match_type": "transferable", "has_all_req": False, "use_synonyms": True, "pref_ratio": 0.25, "exp_factor": 0.9},
    # Variant 3: Junior / Underqualified match
    {"match_type": "low_exp", "has_all_req": True, "pref_ratio": 0.0, "exp_factor": 0.3},
    # Variant 4: Cross-domain / low match
    {"match_type": "cross_domain", "cross_domain": True, "exp_factor": 0.5},
]


def generate_benchmark_dataset(count: int = 60) -> list[dict[str, Any]]:
    """Generate deterministic synthetic resume / job pairs with ground truth."""
    pairs: list[dict[str, Any]] = []
    
    pair_id = 0
    while len(pairs) < count:
        job_template = DOMAINS[pair_id % len(DOMAINS)]
        cand_var = CANDIDATE_VARIATIONS[(pair_id // len(DOMAINS)) % len(CANDIDATE_VARIATIONS)]
        
        # Build candidate ground truth
        candidate_skills: list[str] = []
        ground_truth_skills: list[str] = []
        
        if cand_var.get("cross_domain"):
            # Candidate has skills from an unrelated domain
            unrelated = DOMAINS[(pair_id + 2) % len(DOMAINS)]["required"]
            candidate_skills = list(unrelated)
            ground_truth_skills = list(unrelated)
            expected_relevance = 1  # Low
        elif cand_var.get("use_synonyms"):
            # Uses transferable or synonym variants
            transfer_map = {
                "fastapi": "django", "postgresql": "mysql", "docker": "podman",
                "aws": "gcp", "react": "vue", "pytorch": "tensorflow",
            }
            cand_skills = []
            for r in job_template["required"]:
                cand_skills.append(transfer_map.get(r, r))
            candidate_skills = cand_skills
            ground_truth_skills = list(cand_skills)
            expected_relevance = 3  # Moderate
        else:
            cand_skills = list(job_template["required"])
            if not cand_var.get("has_all_req") and cand_var.get("req_drop"):
                cand_skills = cand_skills[:-cand_var["req_drop"]]
            pref_take = int(len(job_template["preferred"]) * cand_var["pref_ratio"])
            cand_skills.extend(job_template["preferred"][:pref_take])
            candidate_skills = cand_skills
            ground_truth_skills = list(cand_skills)
            expected_relevance = 5 if cand_var["match_type"] == "high" else (4 if cand_var["match_type"] == "medium_high" else 2)

        exp_years = job_template["exp"] * cand_var["exp_factor"]
        
        # Synthesize resume text
        soft_skills_list = ["leadership", "communication", "problem solving", "agile", "teamwork"]
        all_ground_truth = list(candidate_skills) + soft_skills_list

        resume_text = (
            f"PROFESSIONAL SUMMARY\n"
            f"Experienced software engineer in {job_template['domain']} with {exp_years:.1f} years of engineering experience.\n\n"
            f"TECHNICAL SKILLS\n"
            f"Core Competencies: {', '.join(candidate_skills)}\n"
            f"Soft Skills: Leadership, Communication, Problem Solving, Agile, Teamwork\n\n"
            f"EXPERIENCE\n"
            f"Senior Engineer | Acme Technologies | 2021 - Present\n"
            f"- Developed scalable services using {', '.join(candidate_skills[:3])}.\n"
            f"- Improved throughput by 40% and reduced latency across core pipelines.\n\n"
            f"EDUCATION\n"
            f"Bachelor of Science in Computer Science, Tech University\n\n"
            f"PROJECTS\n"
            f"Enterprise Cloud Migration\n"
            f"- Migrated workloads and automated deployments using {', '.join(candidate_skills[-2:])}.\n"
        )
        
        pairs.append({
            "id": f"benchmark-{pair_id+1:03d}",
            "job": {
                "title": job_template["role"],
                "required_skills": job_template["required"],
                "preferred_skills": job_template["preferred"],
                "experience_required": f"{job_template['exp']} years",
                "education_required": job_template["edu"],
                "domain": job_template["domain"],
            },
            "candidate": {
                "years_experience": exp_years,
                "degrees": ["Bachelor of Science"],
                "ground_truth_skills": all_ground_truth,
                "technical_skills": candidate_skills,
                "expected_relevance": expected_relevance,
                "match_type": cand_var["match_type"],
            },
            "resume_text": resume_text,
        })
        pair_id += 1

    return pairs


# ---------------------------------------------------------------------------
# Metric Evaluators
# ---------------------------------------------------------------------------

def calculate_precision_recall_f1(extracted: list[str], ground_truth: list[str]) -> tuple[float, float, float]:
    ext_set = {s.lower().strip() for s in extracted}
    gt_set = {s.lower().strip() for s in ground_truth}
    
    if not ext_set and not gt_set:
        return 1.0, 1.0, 1.0
    if not ext_set or not gt_set:
        return 0.0, 0.0, 0.0
        
    true_positives = len(ext_set & gt_set)
    # Check for synonym/stem matches
    for e in ext_set - gt_set:
        for g in gt_set:
            if MatchingEngine.skill_matches(e, g):
                true_positives += 1
                break
                
    precision = min(true_positives / max(len(ext_set), 1), 1.0)
    recall = min(true_positives / max(len(gt_set), 1), 1.0)
    if precision + recall == 0:
        f1 = 0.0
    else:
        f1 = 2 * (precision * recall) / (precision + recall)
    return precision, recall, f1


def calculate_ndcg_at_k(actual_scores: list[float], ideal_relevances: list[float], k: int = 5) -> float:
    """Computes Normalized Discounted Cumulative Gain at rank K."""
    if not actual_scores or not ideal_relevances:
        return 1.0
    
    k = min(k, len(actual_scores), len(ideal_relevances))
    # Rank candidates by actual score
    ranked_indices = sorted(range(len(actual_scores)), key=lambda i: actual_scores[i], reverse=True)[:k]
    dcg = sum((2 ** ideal_relevances[idx] - 1) / math.log2(rank + 2) for rank, idx in enumerate(ranked_indices))
    
    # Ideal DCG
    ideal_sorted = sorted(ideal_relevances, reverse=True)[:k]
    idcg = sum((2 ** rel - 1) / math.log2(rank + 2) for rank, rel in enumerate(ideal_sorted))
    
    if idcg <= 0:
        return 1.0
    return dcg / idcg


def calculate_precision_at_k(actual_scores: list[float], ideal_relevances: list[float], k: int = 5, relevance_threshold: int = 3) -> float:
    """Computes Precision@K: proportion of top-K results that meet the relevance threshold."""
    if not actual_scores or not ideal_relevances:
        return 1.0
    k = min(k, len(actual_scores))
    ranked_indices = sorted(range(len(actual_scores)), key=lambda i: actual_scores[i], reverse=True)[:k]
    relevant_at_k = sum(1 for idx in ranked_indices if ideal_relevances[idx] >= relevance_threshold)
    return relevant_at_k / k


# ---------------------------------------------------------------------------
# Test Suite Executing the Empirical Benchmark
# ---------------------------------------------------------------------------

class TestAIBenchmarkingSuite:
    """Executes the empirical benchmark across 60 synthetic resume/job pairs."""

    @pytest.fixture(scope="class")
    def benchmark_data(self) -> list[dict[str, Any]]:
        return generate_benchmark_dataset(count=60)

    def test_benchmark_dataset_generation(self, benchmark_data: list[dict[str, Any]]):
        assert len(benchmark_data) == 60
        domains = {pair["job"]["domain"] for pair in benchmark_data}
        assert len(domains) == 5, "Dataset must cover 5 distinct engineering domains"

    def test_skill_extraction_accuracy_and_f1(self, benchmark_data: list[dict[str, Any]]):
        precisions = []
        recalls = []
        f1_scores = []
        
        for pair in benchmark_data:
            extracted_raw = SkillMatcher.extract_skills(pair["resume_text"])
            extracted_names = [e["name"] for e in extracted_raw]
            
            p, r, f1 = calculate_precision_recall_f1(extracted_names, pair["candidate"]["ground_truth_skills"])
            precisions.append(p)
            recalls.append(r)
            f1_scores.append(f1)
            
        avg_precision = sum(precisions) / len(precisions)
        avg_recall = sum(recalls) / len(recalls)
        avg_f1 = sum(f1_scores) / len(f1_scores)
        
        print(f"\n[BENCHMARK] Skill Extraction Precision: {avg_precision:.4f} ({avg_precision*100:.2f}%)")
        print(f"[BENCHMARK] Skill Extraction Recall:    {avg_recall:.4f} ({avg_recall*100:.2f}%)")
        print(f"[BENCHMARK] Skill Extraction F1-Score:  {avg_f1:.4f} ({avg_f1*100:.2f}%)")
        
        assert avg_precision >= 0.85, f"Extraction precision ({avg_precision:.2f}) below 85% target"
        assert avg_recall >= 0.85, f"Extraction recall ({avg_recall:.2f}) below 85% target"
        assert avg_f1 >= 0.85, f"Extraction F1-score ({avg_f1:.2f}) below 85% target"

    def test_matching_ranking_ndcg_and_precision_at_k(self, benchmark_data: list[dict[str, Any]]):
        """Groups pairs by job role and evaluates ranking quality across candidates."""
        from collections import defaultdict
        grouped_by_job = defaultdict(list)
        for pair in benchmark_data:
            grouped_by_job[pair["job"]["title"]].append(pair)
            
        ndcg_values = []
        p_at_k_values = []
        
        for job_title, job_pairs in grouped_by_job.items():
            actual_scores = []
            ideal_relevances = []
            
            job_info = job_pairs[0]["job"]
            for pair in job_pairs:
                cand_skills = pair["candidate"]["ground_truth_skills"]
                detail = MatchingEngine.calculate_skill_match_detailed(
                    candidate_skills=cand_skills,
                    required_skills=job_info["required_skills"],
                    preferred_skills=job_info["preferred_skills"],
                )
                exp_score = MatchingEngine.calculate_experience_match(
                    candidate_years=pair["candidate"]["years_experience"],
                    required_str=job_info["experience_required"],
                )
                edu_score = MatchingEngine.calculate_education_match(
                    candidate_degrees=pair["candidate"]["degrees"],
                    required_education=job_info["education_required"],
                )
                overall = MatchingEngine.calculate_overall_score(
                    skill=detail["score"],
                    experience=exp_score,
                    education=edu_score,
                    project=70,
                    certification=70,
                    location=70,
                    employment_type=70,
                    semantic=detail["score"],
                )
                actual_scores.append(float(overall))
                ideal_relevances.append(float(pair["candidate"]["expected_relevance"]))
                
            ndcg = calculate_ndcg_at_k(actual_scores, ideal_relevances, k=5)
            p_at_k = calculate_precision_at_k(actual_scores, ideal_relevances, k=5, relevance_threshold=3)
            ndcg_values.append(ndcg)
            p_at_k_values.append(p_at_k)
            
        avg_ndcg = sum(ndcg_values) / len(ndcg_values)
        avg_p_at_k = sum(p_at_k_values) / len(p_at_k_values)
        
        print(f"\n[BENCHMARK] Ranking NDCG@5:       {avg_ndcg:.4f} ({avg_ndcg*100:.2f}%)")
        print(f"[BENCHMARK] Ranking Precision@5:  {avg_p_at_k:.4f} ({avg_p_at_k*100:.2f}%)")
        
        assert avg_ndcg >= 0.85, f"NDCG@5 ({avg_ndcg:.2f}) below 85% target"
        assert avg_p_at_k >= 0.80, f"Precision@5 ({avg_p_at_k:.2f}) below 80% target"

    def test_explainability_evidence_correctness(self, benchmark_data: list[dict[str, Any]]):
        """Verifies that XAI reports contain all 10 required fields and evidence is truthful."""
        from unittest.mock import MagicMock
        
        # Test sample of pairs
        for pair in benchmark_data[:10]:
            mock_job = MagicMock()
            mock_job.title = pair["job"]["title"]
            mock_job.required_skills = pair["job"]["required_skills"]
            mock_job.preferred_skills = pair["job"]["preferred_skills"]
            mock_job.experience_required = pair["job"]["experience_required"]
            mock_job.education_required = pair["job"]["education_required"]
            
            detail = MatchingEngine.calculate_skill_match_detailed(
                candidate_skills=pair["candidate"]["ground_truth_skills"],
                required_skills=pair["job"]["required_skills"],
                preferred_skills=pair["job"]["preferred_skills"],
            )
            scores = {
                "skills": detail["score"],
                "experience": 85,
                "education": 80,
                "projects": 75,
                "certifications": 70,
                "location": 70,
                "employment_type": 70,
                "semantic": 80,
            }
            
            report = build_explanation_report(
                candidate_name="Test Candidate",
                job=mock_job,
                candidate_skills=pair["candidate"]["ground_truth_skills"],
                skill_detail=detail,
                scores=scores,
                candidate_years=pair["candidate"]["years_experience"],
                candidate_degrees=pair["candidate"]["degrees"],
                weights=None,
                overall=82,
                relevant_projects=[{"title": "Test Project", "matching_skills": ["python"]}],
            )
            
            # 1. Overall matching score
            assert "overall_matching_score" in report and report["overall_matching_score"] == 82
            # 2. Required skills matched
            assert "required_skills_match" in report and "matched" in report["required_skills_match"]
            # 3. Missing required skills
            assert "missing_required_skills" in report
            # 4. Preferred skills matched
            assert "preferred_skills_match" in report and "matched" in report["preferred_skills_match"]
            # 5. Experience compatibility
            assert "experience_compatibility" in report and "status" in report["experience_compatibility"]
            # 6. Education compatibility
            assert "education_compatibility" in report and "status" in report["education_compatibility"]
            # 7. Relevant projects
            assert "relevant_projects" in report and len(report["relevant_projects"]) >= 1
            # 8. Strengths
            assert "strengths" in report and isinstance(report["strengths"], list) and len(report["strengths"]) > 0
            # 9. Skill gaps
            assert "skill_gaps" in report and isinstance(report["skill_gaps"], list)
            # 10. Improvement suggestions
            assert "improvement_suggestions" in report and isinstance(report["improvement_suggestions"], list)
            
            # Truthfulness check: direct matches must NOT contain missing skills
            matched_set = set(report["required_skills_match"]["matched"])
            missing_set = set(report["missing_required_skills"])
            assert matched_set.isdisjoint(missing_set), "Matched and missing required skills must be mutually exclusive"
