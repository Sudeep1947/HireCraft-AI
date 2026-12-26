"""Test matching evaluation benchmark and metric calculation."""

import pytest
from app.evaluation.matching_evaluator import MatchingEvaluator, dcg_at_k, ndcg_at_k


def test_ndcg_at_k_calculation():
    # Perfect ranking: [3, 2, 1, 0]
    perfect_ndcg = ndcg_at_k([3, 2, 1], [3, 2, 1], 3)
    assert perfect_ndcg == 1.0

    # Suboptimal ranking: [1, 2, 3] vs [3, 2, 1]
    subopt_ndcg = ndcg_at_k([1, 2, 3], [3, 2, 1], 3)
    assert 0.0 < subopt_ndcg < 1.0

    # Empty
    assert ndcg_at_k([], [], 3) == 0.0


def test_matching_benchmark_execution():
    evaluator = MatchingEvaluator()
    results = evaluator.run_evaluation()

    assert results["status"] == "success"
    summary = results["eval_summary"]

    assert summary["precision_at_1"] >= 0.8
    assert summary["ndcg_at_3"] >= 0.8
    assert summary["matching_consistency_pct"] == 100.0
    assert summary["skill_extraction_precision"] > 0.5
    assert summary["mean_processing_latency_ms"] > 0
    assert len(results["job_results"]) >= 2
