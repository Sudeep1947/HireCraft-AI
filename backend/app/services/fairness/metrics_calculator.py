"""Mathematical and statistical engine for recruitment AI fairness metrics.

Implements rigorous calculations for:
- Demographic Parity Difference (Statistical Parity Difference)
- Disparate Impact Ratio (Four-Fifths Rule: 0.80 - 1.25)
- Equal Opportunity Difference (True Positive Rate Difference)
- Equalized Odds Difference (Average of TPR difference and FPR difference)
- True Positive Rate (TPR), False Positive Rate (FPR), False Negative Rate (FNR)
- Selection Rates per demographic group
- Wilson Score 95% Confidence Intervals
- Two-Proportion Z-Test Statistical Significance (p-values)
- Calibration / Predictive Parity
"""

from __future__ import annotations

import math
from typing import Any, Literal


def normal_cdf(x: float) -> float:
    """Cumulative distribution function for standard normal distribution N(0,1)."""
    return (1.0 + math.erf(x / math.sqrt(2.0))) / 2.0


def wilson_confidence_interval(
    successes: int, total: int, confidence: float = 0.95
) -> dict[str, float] | None:
    """Calculates Wilson Score interval for binomial proportions.
    
    Superior to normal approximation, especially for small sample sizes or extreme proportions.
    """
    if total <= 0:
        return None
    
    # z-value for 95% confidence is 1.96
    z = 1.96 if abs(confidence - 0.95) < 0.01 else 2.576 if abs(confidence - 0.99) < 0.01 else 1.645
    p_hat = successes / total
    denom = 1.0 + (z**2) / total
    center = (p_hat + (z**2) / (2.0 * total)) / denom
    spread = z * math.sqrt((p_hat * (1.0 - p_hat) / total) + (z**2) / (4.0 * (total**2))) / denom
    
    lower = max(0.0, center - spread)
    upper = min(1.0, center + spread)
    return {"lower": round(lower, 4), "upper": round(upper, 4), "confidence_level": confidence}


def two_proportion_z_test(
    x1: int, n1: int, x2: int, n2: int
) -> tuple[float | None, float | None, bool | None]:
    """Computes two-proportion pooled z-test and two-tailed p-value.
    
    Returns: (z_score, p_value, is_statistically_significant at alpha=0.05).
    """
    if n1 < 5 or n2 < 5 or (n1 + n2) < 20:
        return (None, None, None)
    
    p1 = x1 / n1
    p2 = x2 / n2
    pooled_p = (x1 + x2) / (n1 + n2)
    
    if pooled_p <= 0.0 or pooled_p >= 1.0:
        return (0.0, 1.0, False)
    
    se = math.sqrt(pooled_p * (1.0 - pooled_p) * ((1.0 / n1) + (1.0 / n2)))
    if se == 0:
        return (0.0, 1.0, False)
    
    z = (p1 - p2) / se
    p_val = 2.0 * (1.0 - normal_cdf(abs(z)))
    is_sig = p_val < 0.05
    return (round(z, 4), round(p_val, 4), is_sig)


def calculate_group_selection_rates(
    group_counts: dict[str, int], group_selected: dict[str, int]
) -> dict[str, float]:
    """Calculates selection rate (pass rate) for each demographic group."""
    rates: dict[str, float] = {}
    for group, total in group_counts.items():
        if total > 0:
            selected = group_selected.get(group, 0)
            rates[group] = round(selected / total, 4)
        else:
            rates[group] = 0.0
    return rates


def calculate_demographic_parity(
    group_counts: dict[str, int],
    group_selected: dict[str, int],
    reference_group: str | None = None,
    min_group_size: int = 5,
) -> dict[str, Any]:
    """Calculates Demographic Parity Difference: |P(Y_hat=1|A=ref) - P(Y_hat=1|A=comp)|."""
    valid_groups = {g: n for g, n in group_counts.items() if n >= min_group_size}
    if len(valid_groups) < 2:
        return {
            "metric_name": "Demographic Parity Difference",
            "definition": "|P(Selection | Group A) - P(Selection | Group B)|",
            "calculated_value": None,
            "reference_group": reference_group or "N/A",
            "comparison_group": "N/A",
            "sample_size": sum(group_counts.values()),
            "threshold": 0.10,
            "interpretation": "Insufficient data across eligible demographic groups (minimum 5 candidates per group required).",
            "risk_level": "low",
            "data_sufficiency_status": "insufficient" if sum(group_counts.values()) > 0 else "missing_demographic_data",
            "confidence_interval": None,
            "p_value": None,
            "statistically_significant": None,
        }

    rates = calculate_group_selection_rates(valid_groups, group_selected)
    
    if not reference_group or reference_group not in valid_groups:
        # Default reference is largest group or group with highest rate
        reference_group = max(valid_groups, key=lambda g: valid_groups[g])
    
    ref_rate = rates.get(reference_group, 0.0)
    ref_n = valid_groups[reference_group]
    ref_sel = group_selected.get(reference_group, 0)

    # Compare with the most divergent group
    max_diff = 0.0
    comp_group = reference_group
    best_p_val = None
    best_sig = None

    for g, rate in rates.items():
        if g == reference_group:
            continue
        diff = abs(ref_rate - rate)
        if diff >= max_diff:
            max_diff = diff
            comp_group = g
            _, p_val, is_sig = two_proportion_z_test(
                ref_sel, ref_n, group_selected.get(g, 0), valid_groups[g]
            )
            best_p_val = p_val
            best_sig = is_sig

    max_diff = round(max_diff, 4)
    risk_level = "low"
    if max_diff > 0.20 and (best_sig is True or best_sig is None):
        risk_level = "critical"
    elif max_diff > 0.15:
        risk_level = "high"
    elif max_diff > 0.10:
        risk_level = "medium"

    interpretation = (
        f"Demographic parity difference between {reference_group} ({ref_rate:.1%}) "
        f"and {comp_group} ({rates.get(comp_group, 0.0):.1%}) is {max_diff:.3f}."
    )
    if max_diff <= 0.10:
        interpretation += " Selection rates satisfy demographic parity guidelines (<= 0.10)."
    else:
        interpretation += f" Selection gap exceeds threshold of 0.10 (Risk: {risk_level.upper()})."

    ci = wilson_confidence_interval(ref_sel, ref_n)

    return {
        "metric_name": "Demographic Parity Difference",
        "definition": "|P(Selection | Group A) - P(Selection | Group B)|",
        "calculated_value": max_diff,
        "reference_group": reference_group,
        "comparison_group": comp_group,
        "sample_size": sum(valid_groups.values()),
        "threshold": 0.10,
        "interpretation": interpretation,
        "risk_level": risk_level,
        "data_sufficiency_status": "sufficient",
        "confidence_interval": ci,
        "p_value": best_p_val,
        "statistically_significant": best_sig,
    }


def calculate_disparate_impact(
    group_counts: dict[str, int],
    group_selected: dict[str, int],
    reference_group: str | None = None,
    min_group_size: int = 5,
) -> dict[str, Any]:
    """Calculates Disparate Impact Ratio (Four-Fifths Rule): Rate(Unprivileged) / Rate(Privileged)."""
    valid_groups = {g: n for g, n in group_counts.items() if n >= min_group_size}
    if len(valid_groups) < 2:
        return {
            "metric_name": "Disparate Impact Ratio",
            "definition": "Selection Rate(Comparison Group) / Selection Rate(Reference Group)",
            "calculated_value": None,
            "reference_group": reference_group or "N/A",
            "comparison_group": "N/A",
            "sample_size": sum(group_counts.values()),
            "threshold": "0.80 - 1.25",
            "interpretation": "Insufficient data across groups to reliably compute disparate impact ratio.",
            "risk_level": "low",
            "data_sufficiency_status": "insufficient" if sum(group_counts.values()) > 0 else "missing_demographic_data",
            "confidence_interval": None,
            "p_value": None,
            "statistically_significant": None,
        }

    rates = calculate_group_selection_rates(valid_groups, group_selected)
    
    # Reference group is highest selection rate group
    if not reference_group or reference_group not in valid_groups:
        reference_group = max(valid_groups, key=lambda g: rates.get(g, 0.0))
    
    ref_rate = rates.get(reference_group, 0.0)
    ref_n = valid_groups[reference_group]
    ref_sel = group_selected.get(reference_group, 0)

    if ref_rate == 0:
        return {
            "metric_name": "Disparate Impact Ratio",
            "definition": "Selection Rate(Comparison Group) / Selection Rate(Reference Group)",
            "calculated_value": 1.0,
            "reference_group": reference_group,
            "comparison_group": "All",
            "sample_size": sum(valid_groups.values()),
            "threshold": "0.80 - 1.25",
            "interpretation": "No candidates in reference group were selected; ratio defaults to 1.0.",
            "risk_level": "low",
            "data_sufficiency_status": "sufficient",
            "confidence_interval": None,
            "p_value": None,
            "statistically_significant": None,
        }

    worst_ratio = 1.0
    worst_group = reference_group
    best_p_val = None
    best_sig = None

    for g, rate in rates.items():
        if g == reference_group:
            continue
        ratio = rate / ref_rate
        if ratio < worst_ratio:
            worst_ratio = ratio
            worst_group = g
            _, p_val, is_sig = two_proportion_z_test(
                ref_sel, ref_n, group_selected.get(g, 0), valid_groups[g]
            )
            best_p_val = p_val
            best_sig = is_sig

    worst_ratio = round(worst_ratio, 4)
    risk_level = "low"
    if worst_ratio < 0.65 and (best_sig is True or best_sig is None):
        risk_level = "critical"
    elif worst_ratio < 0.80:
        risk_level = "high"
    elif worst_ratio > 1.35:
        risk_level = "medium"

    interpretation = (
        f"Disparate impact ratio is {worst_ratio:.3f} comparing {worst_group} "
        f"({rates.get(worst_group, 0.0):.1%}) against reference group {reference_group} ({ref_rate:.1%})."
    )
    if 0.80 <= worst_ratio <= 1.25:
        interpretation += " Complies with the EEOC four-fifths (80%) rule."
    elif worst_ratio < 0.80:
        interpretation += f" Breaches 80% threshold, indicating adverse selection difference (Risk: {risk_level.upper()})."
    else:
        interpretation += " Ratio exceeds 1.25, reflecting higher relative selection rate."

    return {
        "metric_name": "Disparate Impact Ratio",
        "definition": "Selection Rate(Comparison Group) / Selection Rate(Reference Group)",
        "calculated_value": worst_ratio,
        "reference_group": reference_group,
        "comparison_group": worst_group,
        "sample_size": sum(valid_groups.values()),
        "threshold": "0.80 - 1.25",
        "interpretation": interpretation,
        "risk_level": risk_level,
        "data_sufficiency_status": "sufficient",
        "confidence_interval": wilson_confidence_interval(group_selected.get(worst_group, 0), valid_groups.get(worst_group, 1)),
        "p_value": best_p_val,
        "statistically_significant": best_sig,
    }


def calculate_equal_opportunity(
    group_tp: dict[str, int],
    group_fn: dict[str, int],
    reference_group: str | None = None,
    min_group_size: int = 5,
) -> dict[str, Any]:
    """Calculates Equal Opportunity Difference: |TPR(A) - TPR(B)|."""
    tprs: dict[str, float] = {}
    totals: dict[str, int] = {}
    
    for g in set(list(group_tp.keys()) + list(group_fn.keys())):
        tp = group_tp.get(g, 0)
        fn = group_fn.get(g, 0)
        total_positives = tp + fn
        totals[g] = total_positives
        if total_positives >= min_group_size:
            tprs[g] = round(tp / total_positives, 4)

    if len(tprs) < 2:
        return {
            "metric_name": "Equal Opportunity Difference",
            "definition": "|TPR(Group A) - TPR(Group B)| where TPR = TP / (TP + FN)",
            "calculated_value": None,
            "reference_group": reference_group or "N/A",
            "comparison_group": "N/A",
            "sample_size": sum(totals.values()),
            "threshold": 0.10,
            "interpretation": "Insufficient qualified candidates to calculate Equal Opportunity Difference.",
            "risk_level": "low",
            "data_sufficiency_status": "insufficient" if sum(totals.values()) > 0 else "missing_demographic_data",
            "confidence_interval": None,
            "p_value": None,
            "statistically_significant": None,
        }

    if not reference_group or reference_group not in tprs:
        reference_group = max(tprs, key=lambda g: totals.get(g, 0))

    ref_tpr = tprs[reference_group]
    max_diff = 0.0
    comp_group = reference_group
    best_p_val = None
    best_sig = None

    for g, tpr in tprs.items():
        if g == reference_group:
            continue
        diff = abs(ref_tpr - tpr)
        if diff >= max_diff:
            max_diff = diff
            comp_group = g
            _, p_val, is_sig = two_proportion_z_test(
                group_tp.get(reference_group, 0), totals[reference_group],
                group_tp.get(g, 0), totals[g]
            )
            best_p_val = p_val
            best_sig = is_sig

    max_diff = round(max_diff, 4)
    risk_level = "low"
    if max_diff > 0.20:
        risk_level = "critical"
    elif max_diff > 0.15:
        risk_level = "high"
    elif max_diff > 0.10:
        risk_level = "medium"

    return {
        "metric_name": "Equal Opportunity Difference",
        "definition": "|TPR(Group A) - TPR(Group B)| where TPR = TP / (TP + FN)",
        "calculated_value": max_diff,
        "reference_group": reference_group,
        "comparison_group": comp_group,
        "sample_size": sum(totals.values()),
        "threshold": 0.10,
        "interpretation": f"True positive rate difference between {reference_group} ({ref_tpr:.1%}) and {comp_group} ({tprs[comp_group]:.1%}) is {max_diff:.3f}.",
        "risk_level": risk_level,
        "data_sufficiency_status": "sufficient",
        "confidence_interval": wilson_confidence_interval(group_tp.get(comp_group, 0), totals[comp_group]),
        "p_value": best_p_val,
        "statistically_significant": best_sig,
    }


def calculate_equalized_odds(
    group_tp: dict[str, int],
    group_fp: dict[str, int],
    group_tn: dict[str, int],
    group_fn: dict[str, int],
    reference_group: str | None = None,
    min_group_size: int = 5,
) -> dict[str, Any]:
    """Calculates Equalized Odds Difference: (|TPR_a - TPR_b| + |FPR_a - FPR_b|) / 2."""
    tprs: dict[str, float] = {}
    fprs: dict[str, float] = {}
    totals: dict[str, int] = {}

    all_groups = set(list(group_tp.keys()) + list(group_fp.keys()) + list(group_tn.keys()) + list(group_fn.keys()))
    for g in all_groups:
        tp = group_tp.get(g, 0)
        fp = group_fp.get(g, 0)
        tn = group_tn.get(g, 0)
        fn = group_fn.get(g, 0)
        tot = tp + fp + tn + fn
        totals[g] = tot
        if (tp + fn) >= min_group_size and (fp + tn) >= min_group_size:
            tprs[g] = tp / (tp + fn)
            fprs[g] = fp / (fp + tn)

    if len(tprs) < 2 or len(fprs) < 2:
        return {
            "metric_name": "Equalized Odds Difference",
            "definition": "(|TPR_A - TPR_B| + |FPR_A - FPR_B|) / 2",
            "calculated_value": None,
            "reference_group": reference_group or "N/A",
            "comparison_group": "N/A",
            "sample_size": sum(totals.values()),
            "threshold": 0.10,
            "interpretation": "Insufficient outcome data across groups to compute Equalized Odds Difference.",
            "risk_level": "low",
            "data_sufficiency_status": "insufficient" if sum(totals.values()) > 0 else "missing_demographic_data",
            "confidence_interval": None,
            "p_value": None,
            "statistically_significant": None,
        }

    if not reference_group or reference_group not in tprs:
        reference_group = max(tprs, key=lambda g: totals.get(g, 0))

    ref_tpr = tprs[reference_group]
    ref_fpr = fprs[reference_group]
    max_eq_odds = 0.0
    comp_group = reference_group

    for g in tprs:
        if g == reference_group:
            continue
        tpr_diff = abs(ref_tpr - tprs[g])
        fpr_diff = abs(ref_fpr - fprs[g])
        eq_odds = (tpr_diff + fpr_diff) / 2.0
        if eq_odds >= max_eq_odds:
            max_eq_odds = eq_odds
            comp_group = g

    max_eq_odds = round(max_eq_odds, 4)
    risk_level = "low"
    if max_eq_odds > 0.20:
        risk_level = "critical"
    elif max_eq_odds > 0.15:
        risk_level = "high"
    elif max_eq_odds > 0.10:
        risk_level = "medium"

    return {
        "metric_name": "Equalized Odds Difference",
        "definition": "(|TPR_A - TPR_B| + |FPR_A - FPR_B|) / 2",
        "calculated_value": max_eq_odds,
        "reference_group": reference_group,
        "comparison_group": comp_group,
        "sample_size": sum(totals.values()),
        "threshold": 0.10,
        "interpretation": f"Equalized odds divergence is {max_eq_odds:.3f} between {reference_group} and {comp_group}.",
        "risk_level": risk_level,
        "data_sufficiency_status": "sufficient",
        "confidence_interval": None,
        "p_value": None,
        "statistically_significant": None,
    }
