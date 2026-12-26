import { useState, Fragment } from "react";
import {
  AlertTriangle,
  ShieldCheck,
  Info,
  CheckCircle,
  HelpCircle,
  ChevronRight,
  TrendingUp,
  X,
  Sparkles,
  Activity,
} from "lucide-react";

import type {
  FairnessMetricDetail,
  BiasAlert,
  FairnessIndicatorDetail,
  ConversationalInsight,
  ActionableRecommendationItem,
} from "../../types/fairness";

// --- Fairness Score Card ---

export function FairnessScoreCard({
  score,
  label = "Overall Fairness",
  size = 120,
}: {
  score: number | null;
  label?: string;
  size?: number;
}) {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const numScore = score ?? 0;
  const offset = score !== null ? circ - (numScore / 100) * circ : circ;
  const color =
    score === null ? "#9ca3af" : score >= 80 ? "#22c55e" : score >= 60 ? "#3b82f6" : score >= 40 ? "#eab308" : "#ef4444";
  const statusText =
    score === null ? "No Data" : score >= 80 ? "Excellent" : score >= 60 ? "Good" : score >= 40 ? "Needs Improvement" : "Poor";

  return (
    <div className="card card-hover flex flex-col items-center gap-2 p-5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth="8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text
          x={size / 2}
          y={size / 2 - 4}
          textAnchor="middle"
          dominantBaseline="central"
          className="font-bold"
          fill={color}
          fontSize={size * 0.22}
        >
          {score !== null ? score : "--"}
        </text>
        <text
          x={size / 2}
          y={size / 2 + size * 0.12}
          textAnchor="middle"
          className="text-xs"
          fill="#6b7280"
          fontSize={size * 0.09}
        >
          {statusText}
        </text>
      </svg>
      <span className="text-sm font-semibold text-gray-700">{label}</span>
    </div>
  );
}

// --- Metric Status Badge ---

export function MetricStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    fair: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    good: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    excellent: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    moderate: "bg-amber-50 text-amber-700 ring-amber-200/70",
    concerning: "bg-amber-50 text-amber-700 ring-amber-200/70",
    low: "bg-amber-50 text-amber-700 ring-amber-200/70",
    biased: "bg-red-50 text-red-700 ring-red-200/70",
    poor: "bg-red-50 text-red-700 ring-red-200/70",
    needs_improvement: "bg-orange-50 text-orange-700 ring-orange-200/70",
    high: "bg-red-50 text-red-700 ring-red-200/70",
    medium: "bg-amber-50 text-amber-700 ring-amber-200/70",
    not_enough_data: "bg-slate-100 text-slate-700 ring-slate-300",
    insufficient_data: "bg-slate-100 text-slate-700 ring-slate-300",
  };
  const label =
    status === "not_enough_data" || status === "insufficient_data"
      ? "Not enough data"
      : status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset transition-colors ${styles[status] || "bg-gray-100 text-gray-700 ring-gray-200/80"}`}
    >
      {label}
    </span>
  );
}

// --- Fairness Metrics Table with Conversational Explainability & Technical Accordion ---

export function FairnessMetricsTable({
  metrics,
}: {
  metrics: Record<string, FairnessMetricDetail>;
}) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const labels: Record<string, string> = {
    statistical_parity_difference: "Statistical Parity Difference",
    disparate_impact_ratio: "Disparate Impact Ratio",
    equal_opportunity_difference: "Equal Opportunity Difference",
    demographic_parity: "Demographic Parity",
    consistency_score: "Consistency Score",
    composite_fairness_score: "Composite Fairness Score",
  };

  return (
    <div className="space-y-3">
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>Value</th>
              <th>Status</th>
              <th>What It Means (Plain English)</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(metrics).map(([key, detail]) => {
              const isExpanded = expandedKey === key;
              const isNoData = detail.status === "not_enough_data" || detail.status === "insufficient_data" || detail.value === null;
              const valDisplay = isNoData
                ? "N/A"
                : typeof detail.value === "number"
                  ? detail.value.toFixed(4)
                  : String(detail.value);

              return (
                <Fragment key={key}>
                  <tr
                    className={`cursor-pointer transition-colors hover:bg-slate-50/80 ${isExpanded ? "bg-slate-50" : ""}`}
                    onClick={() => setExpandedKey(isExpanded ? null : key)}
                  >
                    <td className="font-semibold text-gray-900">
                      {labels[key] || key}
                    </td>
                    <td className="font-mono text-sm font-bold">
                      {valDisplay}
                    </td>
                    <td>
                      <MetricStatusBadge status={detail.status} />
                    </td>
                    <td className="max-w-md text-xs text-gray-600 leading-relaxed">
                      {detail.what_it_means || detail.description}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedKey(isExpanded ? null : key);
                        }}
                        className="text-xs font-semibold text-primary-600 hover:text-primary-800"
                      >
                        {isExpanded ? "Hide Details ▲" : "Explain ▼"}
                      </button>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-slate-50/60">
                      <td colSpan={5} className="p-4 border-b border-slate-200">
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                            {labels[key] || key} — Human-Understandable Intelligence
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                              <p className="font-bold text-slate-900">What Happened?</p>
                              <p className="text-slate-600 mt-1">
                                {detail.what_happened || "Metric evaluated across authorized screened applicant cohorts."}
                              </p>
                            </div>
                            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                              <p className="font-bold text-slate-900">What Does It Mean?</p>
                              <p className="text-slate-600 mt-1">
                                {detail.what_it_means || detail.description}
                              </p>
                            </div>
                            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                              <p className="font-bold text-slate-900">Why Should I Care?</p>
                              <p className="text-slate-600 mt-1">
                                {detail.why_it_matters || "Guarantees evaluation integrity, bias shielding, and statutory fair-hiring compliance."}
                              </p>
                            </div>
                            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                              <p className="font-bold text-slate-900">What Should I Do Next?</p>
                              <p className="text-slate-600 mt-1 font-medium text-primary-700">
                                {detail.recommended_action || "Maintain merit-based blind screening with human recruiter review."}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-lg bg-emerald-50/60 p-2.5 border border-emerald-100 text-xs text-emerald-900 flex items-center justify-between">
                            <span><strong>Supporting Evidence:</strong> {detail.evidence_summary || "Audit records verified across screening results."}</span>
                            <span className="font-mono text-[11px] text-emerald-700">EEOC / GDPR Shielded</span>
                          </div>

                          <TechnicalDetails title="Technical & Formula Specifications">
                            <div className="space-y-1.5 text-xs text-slate-600 font-mono">
                              <p>Metric Key: <code>{key}</code></p>
                              <p>Reported Value: <code>{detail.value !== null ? detail.value : "null (insufficient demographic declarations)"}</code></p>
                              <p>Calculated Status: <code>{detail.status}</code></p>
                              <p>EEOC Standard: Four-Fifths (80%) Rule | Minimum Sample Threshold: N &ge; 5 per cohort</p>
                            </div>
                          </TechnicalDetails>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- Bias Alert Panel ---

export function BiasAlertPanel({ alerts }: { alerts: BiasAlert[] }) {
  if (!alerts.length) {
    return (
      <div className="success-banner">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>No bias alerts detected. All clear.</p>
      </div>
    );
  }

  const severityColors: Record<string, string> = {
    high: "border-red-200/80 bg-red-50/80",
    medium: "border-amber-200/80 bg-amber-50/80",
    low: "border-sky-200/80 bg-sky-50/80",
  };
  const severityIcons: Record<string, string> = {
    high: "\u26a0",
    medium: "\u26a0",
    low: "\u2139",
  };

  return (
    <div className="space-y-3">
      {alerts.map((alert, i) => (
        <div
          key={i}
          className={`rounded-xl border p-4 shadow-xs transition-shadow hover:shadow-soft ${severityColors[alert.severity] || "border-gray-200 bg-gray-50"}`}
        >
          <div className="flex items-start gap-3">
            <span className="text-lg" aria-hidden="true">
              {severityIcons[alert.severity] || "\u2139"}
            </span>
            <div className="flex-1">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-sm font-semibold text-gray-900">
                  {alert.type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                </span>
                <MetricStatusBadge status={alert.severity} />
              </div>
              <p className="mb-1 text-sm text-gray-700">{alert.message}</p>
              <p className="text-xs text-gray-500">{alert.recommendation}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Diversity Stat ---

export function DiversityStat({
  label,
  value,
  color = "blue",
}: {
  label: string;
  value: string | number | null | undefined;
  color?: string;
}) {
  const colorMap: Record<string, string> = {
    blue: "bg-sky-50 text-sky-700 ring-sky-200/70",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    purple: "bg-violet-50 text-violet-700 ring-violet-200/70",
    orange: "bg-orange-50 text-orange-700 ring-orange-200/70",
  };
  const isDiversity = label.toLowerCase().includes("diversity");
  const isNoData =
    value === null ||
    value === undefined ||
    value === "N/A" ||
    (isDiversity && (value === 0 || value === "0.000" || value === "0.0000"));
  const displayVal = isNoData
    ? isDiversity
      ? "Not enough data"
      : "N/A"
    : typeof value === "number"
      ? value.toFixed(3)
      : value;

  return (
    <div
      className={`rounded-xl p-4 ring-1 ring-inset transition-shadow hover:shadow-soft ${colorMap[color] || colorMap.blue}`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide opacity-75">{label}</p>
      <p className="mt-1 font-display text-lg font-bold">{displayVal}</p>
      {isNoData && isDiversity && (
        <p className="mt-1 text-[11px] opacity-75 font-sans">Shielding active · Voluntary data pending</p>
      )}
    </div>
  );
}

// --- Severity Count Badges ---

export function SeverityCounts({
  counts,
}: {
  counts: Record<string, number>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {Object.entries(counts).map(([severity, count]) => (
        <span
          key={severity}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
            severity === "high"
              ? "bg-red-50 text-red-700 ring-red-200/70"
              : severity === "medium"
                ? "bg-amber-50 text-amber-700 ring-amber-200/70"
                : "bg-sky-50 text-sky-700 ring-sky-200/70"
          }`}
        >
          {severity}: {count}
        </span>
      ))}
    </div>
  );
}

// --- Progress Bar ---

export function FairnessProgressBar({
  value,
  max = 100,
  label,
  color,
}: {
  value: number;
  max?: number;
  label?: string;
  color?: string;
}) {
  const pct = Math.min(100, (value / max) * 100);
  const barColor = color || (pct >= 80 ? "#22c55e" : pct >= 60 ? "#3b82f6" : pct >= 40 ? "#eab308" : "#ef4444");

  return (
    <div>
      {label && (
        <div className="mb-1.5 flex justify-between">
          <span className="text-sm font-medium text-gray-700">{label}</span>
          <span className="text-sm font-semibold text-gray-700">{Math.round(pct)}%</span>
        </div>
      )}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 ring-1 ring-inset ring-gray-200/70">
        <div
          className="h-full rounded-full transition-all duration-500 ease-smooth"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
    </div>
  );
}

// --- FairHire Status Banner ---

export function FairHireStatusBanner({
  status,
  score,
  coveragePct,
  candidateCount,
  screeningCount,
}: {
  status: string;
  score: number | null;
  coveragePct?: number;
  candidateCount?: number;
  screeningCount?: number;
}) {
  const isOptimal = status.toLowerCase().includes("no critical issue");
  const isAttention = status.toLowerCase().includes("attention");
  const isInvestigation = status.toLowerCase().includes("investigation");
  const isInsufficient = status.toLowerCase().includes("insufficient") || status.toLowerCase().includes("pending");

  const bgStyle = isOptimal
    ? "bg-emerald-50/90 border-emerald-200 text-emerald-900"
    : isAttention
    ? "bg-amber-50/90 border-amber-200 text-amber-900"
    : isInvestigation
    ? "bg-rose-50/90 border-rose-200 text-rose-900"
    : "bg-slate-50 border-slate-200 text-slate-800";

  const badgeStyle = isOptimal
    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
    : isAttention
    ? "bg-amber-100 text-amber-800 border-amber-300"
    : isInvestigation
    ? "bg-rose-100 text-rose-800 border-rose-300"
    : "bg-slate-200 text-slate-700 border-slate-300";

  return (
    <div className={`rounded-2xl border p-5 shadow-xs transition-all ${bgStyle}`}>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-white/80 shadow-xs mt-0.5">
            {isOptimal ? (
              <ShieldCheck className="h-6 w-6 text-emerald-600" />
            ) : isAttention ? (
              <AlertTriangle className="h-6 w-6 text-amber-600" />
            ) : isInvestigation ? (
              <AlertTriangle className="h-6 w-6 text-rose-600" />
            ) : (
              <Info className="h-6 w-6 text-slate-500" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-semibold tracking-wide uppercase text-gray-500">
                Governance State
              </span>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
                {status}
              </span>
            </div>
            <h2 className="text-lg font-bold mt-1 text-gray-900">
              FairHire Intelligence — Transparent. Explainable. Accountable.
            </h2>
            <p className="text-sm text-gray-600 mt-0.5">
              {isOptimal && "All evaluated hiring stages are within safe parity thresholds. No immediate action needed."}
              {isAttention && "Mild disparate outcomes observed in one or more pipeline stages. Review metrics below."}
              {isInvestigation && "Statistically significant disparity detected. Active compliance investigation recommended."}
              {isInsufficient && "Awaiting further candidate screenings or demographic audit disclosures to compute robust parity indices."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 self-stretch sm:self-auto justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-gray-200/60">
          <div className="text-center px-3 py-1.5 bg-white/70 rounded-xl border border-gray-200/50">
            <div className="text-[11px] font-medium text-gray-500 uppercase">Composite Score</div>
            <div className="text-xl font-black text-gray-900">
              {score !== null ? `${Math.round(score)}%` : "N/A"}
            </div>
          </div>
          {coveragePct !== undefined && (
            <div className="text-center px-3 py-1.5 bg-white/70 rounded-xl border border-gray-200/50">
              <div className="text-[11px] font-medium text-gray-500 uppercase">Demographic Audit</div>
              <div className="text-xl font-black text-gray-900">{coveragePct.toFixed(0)}%</div>
            </div>
          )}
          {candidateCount !== undefined && (
            <div className="text-center px-3 py-1.5 bg-white/70 rounded-xl border border-gray-200/50">
              <div className="text-[11px] font-medium text-gray-500 uppercase">Candidates</div>
              <div className="text-xl font-black text-gray-900">{candidateCount}</div>
            </div>
          )}
          {screeningCount !== undefined && (
            <div className="text-center px-3 py-1.5 bg-white/70 rounded-xl border border-gray-200/50">
              <div className="text-[11px] font-medium text-gray-500 uppercase">Screenings</div>
              <div className="text-xl font-black text-gray-900">{screeningCount}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Metric Tooltip Modal ---

export function MetricTooltipModal({
  indicator,
  onClose,
}: {
  indicator: FairnessIndicatorDetail | null;
  onClose: () => void;
}) {
  if (!indicator) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-gray-100 relative animate-in fade-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 mb-2">
          <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
            <Info className="h-5 w-5" />
          </span>
          <h3 className="text-lg font-bold text-gray-900">{indicator.label}</h3>
        </div>

        <div className="mt-4 space-y-3.5 text-sm text-gray-600">
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <span className="font-semibold text-gray-900 block mb-0.5">What it measures:</span>
            <p>{indicator.tooltip.measures || "Quantifies parity across evaluating groups for this stage."}</p>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <span className="font-semibold text-gray-900 block mb-0.5">Why it matters:</span>
            <p>{indicator.tooltip.importance || "Ensures equitable opportunity and regulatory compliance (e.g. EEOC 4/5ths rule)."}</p>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <span className="font-semibold text-gray-900 block mb-0.5">Calculation method:</span>
            <p className="font-mono text-xs text-gray-700 bg-white p-2 rounded-lg border border-gray-200">
              {indicator.tooltip.calculation || "Ratio = Selection_Rate(Comparison) / Selection_Rate(Reference)"}
            </p>
          </div>

          <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200/60">
            <span className="font-semibold text-amber-900 block mb-0.5">Limitations:</span>
            <p className="text-amber-800 text-xs">
              {indicator.tooltip.limitations || "Sensitive to small sample sizes (N < 30). Disparities may reflect talent pipeline variability rather than systemic bias."}
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-gray-800 transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Indicators Overview Grid ---

export function IndicatorsOverviewGrid({
  indicators,
}: {
  indicators?: Record<string, FairnessIndicatorDetail>;
}) {
  const [selectedIndicator, setSelectedIndicator] = useState<FairnessIndicatorDetail | null>(null);

  if (!indicators || Object.keys(indicators).length === 0) {
    return (
      <div className="p-6 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
        <Info className="h-6 w-6 text-gray-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-gray-600">No indicator metrics compiled yet.</p>
        <p className="text-xs text-gray-400 mt-1">Screen candidates across jobs to populate real-time indicators.</p>
      </div>
    );
  }

  const indicatorKeys = [
    "screening_disparity",
    "interview_consistency",
    "assessment_differences",
    "final_selection_disparity",
    "data_quality",
    "audit_coverage",
  ];

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {indicatorKeys.map((key) => {
          const item = indicators[key];
          if (!item) return null;

          const isSafe = item.status === "Safe" || item.status === "Consistent" || item.status === "Healthy" || item.status === "Comprehensive";
          const isWarning = item.status === "Disparity Flagged" || item.status === "Variance Detected" || item.status === "Fairness Gap" || item.status === "Adverse Impact Risk";

          const statusColor = isSafe
            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : isWarning
            ? "bg-rose-50 text-rose-700 border-rose-200"
            : "bg-slate-50 text-slate-700 border-slate-200";

          return (
            <div
              key={key}
              className="bg-white rounded-2xl border border-gray-200/80 p-4.5 shadow-xs hover:shadow-soft transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    {item.label}
                  </span>
                  <button
                    onClick={() => setSelectedIndicator(item)}
                    className="text-gray-400 hover:text-blue-600 transition-colors p-1"
                    title="View metric details & limitations"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex items-baseline justify-between mt-1">
                  <div className="text-2xl font-black text-gray-900">
                    {item.value !== null ? (typeof item.value === 'number' ? (item.value <= 1 ? (item.value * 100).toFixed(0) + '%' : item.value.toFixed(1)) : item.value) : "N/A"}
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${statusColor}`}>
                    {item.status}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                <span className="text-xs text-gray-500 truncate max-w-[200px]">
                  {item.tooltip?.measures || "Stage evaluation"}
                </span>
                <button
                  onClick={() => setSelectedIndicator(item)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                >
                  Details <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <MetricTooltipModal
        indicator={selectedIndicator}
        onClose={() => setSelectedIndicator(null)}
      />
    </>
  );
}

// --- Conversational Insights Panel ---

export function ConversationalInsightsPanel({
  insights,
}: {
  insights?: ConversationalInsight[];
}) {
  if (!insights || insights.length === 0) {
    return (
      <div className="p-5 text-center bg-gray-50/60 rounded-xl border border-gray-200/60 text-gray-500 text-sm">
        No group disparities observed to describe. All candidate screening rates remain statistically comparable.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {insights.map((insight, idx) => (
        <div
          key={idx}
          className="p-4.5 rounded-2xl border border-blue-100 bg-blue-50/40 space-y-2.5 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <span className="p-1 rounded-lg bg-blue-100 text-blue-700 mt-0.5">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div className="flex-1">
              <h4 className="font-semibold text-gray-900">{insight.comparison_text}</h4>
              <p className="text-gray-600 mt-1">{insight.practical_meaning}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-blue-100/70 text-xs">
            <div className="p-2.5 rounded-xl bg-white/80 border border-blue-100/60">
              <span className="font-bold text-gray-700 block mb-0.5">Sample Size Adequacy:</span>
              <p className={insight.sample_size_adequate ? "text-emerald-700" : "text-amber-700 font-medium"}>
                {insight.sample_size_explanation}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 border border-blue-100/60">
              <span className="font-bold text-gray-700 block mb-0.5">Guidance for Decision Makers:</span>
              <p className="text-gray-700">{insight.investigation_guidance}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Actionable Recommendations Center ---

export function ActionableRecommendationsCenter({
  recommendations,
}: {
  recommendations?: ActionableRecommendationItem[];
}) {
  if (!recommendations || recommendations.length === 0) {
    return (
      <div className="p-6 text-center bg-emerald-50/50 rounded-2xl border border-emerald-100 text-emerald-800 text-sm">
        <CheckCircle className="h-6 w-6 text-emerald-600 mx-auto mb-2" />
        <p className="font-semibold">No pending corrective actions required.</p>
        <p className="text-xs text-emerald-600 mt-0.5">Pipeline screening algorithms and human review touchpoints are operating within tolerance.</p>
      </div>
    );
  }

  const priorityStyles = {
    high: "bg-rose-100 text-rose-800 border-rose-200",
    medium: "bg-amber-100 text-amber-800 border-amber-200",
    low: "bg-blue-100 text-blue-800 border-blue-200",
  };

  const statusStyles = {
    pending: "bg-slate-100 text-slate-700",
    in_progress: "bg-sky-100 text-sky-800",
    implemented: "bg-indigo-100 text-indigo-800",
    resolved: "bg-emerald-100 text-emerald-800",
  };

  return (
    <div className="space-y-3">
      {recommendations.map((rec) => (
        <div
          key={rec.id}
          className="p-5 rounded-2xl border border-gray-200/80 bg-white shadow-xs hover:shadow-soft transition-all space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${priorityStyles[rec.priority]}`}>
                {rec.priority} Priority
              </span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${statusStyles[rec.status]}`}>
                {rec.status.replace("_", " ")}
              </span>
              <span className="text-xs text-gray-500 font-medium">
                Assigned: <strong className="text-gray-800">{rec.assigned_role}</strong>
              </span>
            </div>
            <span className="text-[11px] font-mono text-gray-400">ID: {rec.id}</span>
          </div>

          <div>
            <h4 className="font-bold text-gray-900 text-base">{rec.concern}</h4>
            <p className="text-sm text-gray-600 mt-1">{rec.explanation}</p>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100 text-xs space-y-1.5">
            <div>
              <strong className="text-gray-700">Supporting Telemetry: </strong>
              <span className="text-gray-600">{rec.supporting_evidence}</span>
            </div>
            <div>
              <strong className="text-blue-700">Recommended Action: </strong>
              <span className="text-gray-800 font-medium">{rec.suggested_action}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Investigation Lifecycle Stepper ---

export function InvestigationLifecycleStepper({
  currentStage = 1,
}: {
  currentStage?: number;
}) {
  const steps = [
    { number: 1, title: "Concern Detected" },
    { number: 2, title: "Incident Created" },
    { number: 3, title: "Reviewer Assigned" },
    { number: 4, title: "Evidence Examined" },
    { number: 5, title: "Investigation Done" },
    { number: 6, title: "Action Created" },
    { number: 7, title: "Changes Applied" },
    { number: 8, title: "Re-evaluated & Closed" },
  ];

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="flex items-center justify-between min-w-[700px] px-2 py-3 bg-gray-50/70 rounded-2xl border border-gray-200/70">
        {steps.map((step, idx) => {
          const isCompleted = step.number < currentStage;
          const isCurrent = step.number === currentStage;

          return (
            <div key={step.number} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center text-center">
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    isCompleted
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                      ? "bg-blue-600 text-white ring-4 ring-blue-100"
                      : "bg-gray-200 text-gray-600"
                  }`}
                >
                  {isCompleted ? <CheckCircle className="h-4 w-4" /> : step.number}
                </div>
                <span className={`text-[11px] mt-1.5 font-medium whitespace-nowrap ${isCurrent ? "text-blue-700 font-bold" : "text-gray-500"}`}>
                  {step.title}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={`h-0.5 flex-1 mx-2 transition-all ${
                    step.number < currentStage ? "bg-emerald-500" : "bg-gray-200"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── REUSABLE HUMAN-LANGUAGE FAIRNESS INTELLIGENCE COMPONENTS ───────────────

export function PlainLanguageSummary({
  headline,
  description,
  variant = "neutral",
}: {
  headline: string;
  description: string;
  variant?: "neutral" | "positive" | "warning" | "alert";
}) {
  const styles = {
    neutral: "bg-slate-50 border-slate-200 text-slate-800",
    positive: "bg-emerald-50 border-emerald-200 text-emerald-900",
    warning: "bg-amber-50 border-amber-200 text-amber-900",
    alert: "bg-rose-50 border-rose-200 text-rose-900",
  };
  return (
    <div className={`p-4 rounded-xl border ${styles[variant]} space-y-1`}>
      <h4 className="text-sm font-bold flex items-center gap-2">
        <Sparkles className="w-4 h-4 shrink-0" />
        {headline}
      </h4>
      <p className="text-xs leading-relaxed opacity-90">{description}</p>
    </div>
  );
}

export function WhatThisMeans({ content }: { content: string }) {
  return (
    <div className="rounded-lg bg-blue-50/70 p-3 border border-blue-100 flex items-start gap-2.5">
      <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
      <div>
        <p className="text-xs font-bold text-blue-900 uppercase tracking-wider">What This Means</p>
        <p className="text-xs text-blue-800 mt-0.5 leading-relaxed">{content}</p>
      </div>
    </div>
  );
}

export function WhyItMatters({ content }: { content: string }) {
  return (
    <div className="rounded-lg bg-amber-50/70 p-3 border border-amber-100 flex items-start gap-2.5">
      <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
      <div>
        <p className="text-xs font-bold text-amber-900 uppercase tracking-wider">Why It Matters</p>
        <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{content}</p>
      </div>
    </div>
  );
}

export function EvidenceSummary({
  items,
}: {
  items: { label: string; value: string | number; subtitle?: string }[];
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
      {items.map((item, i) => (
        <div key={i} className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
          <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
          <p className="text-sm font-bold text-slate-800 mt-0.5">{item.value}</p>
          {item.subtitle && <p className="text-[10px] text-slate-500 mt-0.5">{item.subtitle}</p>}
        </div>
      ))}
    </div>
  );
}

export function DataLimitations({ limitations }: { limitations: string[] | string }) {
  const list = Array.isArray(limitations) ? limitations : [limitations];
  return (
    <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-slate-600 shrink-0" />
        Data Limitations &amp; Governance Boundaries
      </p>
      <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
        {list.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RecommendedNextStep({
  step,
  actionText,
  onAction,
}: {
  step: string;
  actionText?: string;
  onAction?: () => void;
}) {
  return (
    <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center justify-between gap-3">
      <div className="flex items-start gap-2">
        <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-[11px] font-bold text-emerald-900 uppercase tracking-wider">Recommended Next Step</p>
          <p className="text-xs font-medium text-emerald-800 mt-0.5">{step}</p>
        </div>
      </div>
      {actionText && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg transition"
        >
          {actionText}
        </button>
      )}
    </div>
  );
}

export function TechnicalDetails({
  title = "Technical Details & Statistical Evidence",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50/80 hover:bg-slate-100 text-left transition"
      >
        <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-500 shrink-0" />
          {title}
        </span>
        <span className="text-xs font-semibold text-primary-600">
          {open ? "Hide technical math ▲" : "Show statistical calculations ▼"}
        </span>
      </button>
      {open && <div className="p-4 border-t border-slate-200 bg-slate-50/30 text-xs space-y-3">{children}</div>}
    </div>
  );
}

export function DataFreshnessIndicator({
  timestamp,
  status = "live",
}: {
  timestamp?: string | null;
  status?: "live" | "snapshot" | "recalculating" | "error";
}) {
  const config = {
    live: { label: "Updated Just Now", badge: "bg-emerald-100 text-emerald-800" },
    snapshot: { label: "Based on recent audit snapshot", badge: "bg-blue-100 text-blue-800" },
    recalculating: { label: "Awaiting Recalculation", badge: "bg-amber-100 text-amber-800" },
    error: { label: "Data Pipeline Issue", badge: "bg-rose-100 text-rose-800" },
  };
  const active = config[status] || config.live;
  return (
    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium border border-slate-200 bg-white">
      <span className={`w-2 h-2 rounded-full ${status === "live" ? "bg-emerald-500 animate-pulse" : "bg-blue-500"}`} />
      <span className="font-semibold text-slate-700">{active.label}</span>
      {timestamp && <span className="text-slate-400">· {new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
    </div>
  );
}

export function InvestigationStatus({
  status,
  investigationId,
  assignedTo,
}: {
  status: string;
  investigationId?: string;
  assignedTo?: string | null;
}) {
  const statusMap: Record<string, { label: string; bg: string; text: string }> = {
    open: { label: "Potential Concern Identified", bg: "bg-amber-50 border-amber-200", text: "text-amber-800" },
    investigating: { label: "Investigation Opened", bg: "bg-blue-50 border-blue-200", text: "text-blue-800" },
    evidence_reviewed: { label: "Evidence Reviewed", bg: "bg-indigo-50 border-indigo-200", text: "text-indigo-800" },
    findings_recorded: { label: "Findings Recorded", bg: "bg-purple-50 border-purple-200", text: "text-purple-800" },
    action_pending: { label: "Corrective Action Pending", bg: "bg-rose-50 border-rose-200", text: "text-rose-800" },
    resolved: { label: "Resolved & Closed", bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-800" },
    closed: { label: "Closed", bg: "bg-slate-50 border-slate-200", text: "text-slate-800" },
  };

  const current = statusMap[status.toLowerCase()] || {
    label: status.replace(/_/g, " ").toUpperCase(),
    bg: "bg-slate-50 border-slate-200",
    text: "text-slate-800",
  };

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold ${current.bg} ${current.text}`}>
      <span>{current.label}</span>
      {investigationId && <span className="text-[10px] opacity-75 font-mono">#{investigationId.slice(0, 8)}</span>}
      {assignedTo && <span className="text-[10px] opacity-90">· {assignedTo}</span>}
    </div>
  );
}
