import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileText,
  GitCompare,
  Info,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";

import { aiEvaluationApi } from "../../api/aiEvaluation";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import type {
  AISystemMonitoring,
  EvaluationCompareResponse,
  EvaluationDatasetMeta,
  EvaluationRunDetail,
  EvaluationRunSummary,
} from "../../types/aiEvaluation";

type TabKey = "overview" | "models" | "parsing" | "explainability" | "monitoring" | "history";

function pct(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "N/A";
  return `${(val * 100).toFixed(1)}%`;
}

function num(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "N/A";
  return val.toFixed(digits);
}

function DataOriginBadge({ kind }: { kind: "benchmark" | "live" | "unavailable" }) {
  if (kind === "benchmark") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-200">
        <Database className="h-3 w-3" /> Synthetic Labelled Benchmark
      </span>
    );
  }
  if (kind === "live") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
        <Activity className="h-3 w-3" /> Live System / DB
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
      <AlertTriangle className="h-3 w-3" /> Not Available
    </span>
  );
}

function MetricBar({ label, value, color = "bg-indigo-600", subtext }: { label: string; value: number | null | undefined; color?: string; subtext?: string }) {
  const safe = value !== null && value !== undefined ? Math.max(0, Math.min(1, value)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="font-semibold text-gray-900">
          {value !== null && value !== undefined ? pct(value) : "N/A"}
          {subtext ? <span className="ml-1.5 font-normal text-gray-500">({subtext})</span> : null}
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${value !== null && value !== undefined ? color : "bg-gray-300"}`}
          style={{ width: `${safe * 100}%` }}
        />
      </div>
    </div>
  );
}

function TrendLineChart({ runs }: { runs: EvaluationRunSummary[] }) {
  const ordered = useMemo(() => [...runs].reverse().slice(-10), [runs]);
  if (ordered.length < 2) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center text-xs text-gray-500">
        Run at least 2 evaluations to visualize historical F1 &amp; NDCG@3 trends.
      </div>
    );
  }

  const width = 640;
  const height = 180;
  const padX = 40;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const toPoints = (getter: (r: EvaluationRunSummary) => number | null) =>
    ordered
      .map((r, i) => {
        const v = getter(r);
        if (v === null || v === undefined) return null;
        const x = padX + (ordered.length === 1 ? innerW / 2 : (i / (ordered.length - 1)) * innerW);
        const y = padY + (1 - Math.max(0, Math.min(1, v))) * innerH;
        return `${x},${y}`;
      })
      .filter(Boolean)
      .join(" ");

  const f1Pts = toPoints((r) => r.f1_score);
  const ndcgPts = toPoints((r) => r.ndcg_at_3);
  const skillPts = toPoints((r) => r.skill_extraction_f1);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Classification F1
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Ranking NDCG@3
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Skill Extraction F1
        </span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[460px] h-44">
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padY + (1 - tick) * innerH;
            return (
              <g key={tick}>
                <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#e5e7eb" strokeDasharray="3 3" />
                <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#6b7280">
                  {Math.round(tick * 100)}%
                </text>
              </g>
            );
          })}
          {f1Pts && <polyline fill="none" stroke="#4f46e5" strokeWidth="2.5" points={f1Pts} />}
          {ndcgPts && <polyline fill="none" stroke="#059669" strokeWidth="2.5" points={ndcgPts} />}
          {skillPts && <polyline fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 2" points={skillPts} />}
          {ordered.map((r, i) => {
            const x = padX + (i / (ordered.length - 1)) * innerW;
            const fy = r.f1_score !== null ? padY + (1 - Math.max(0, Math.min(1, r.f1_score))) * innerH : null;
            return (
              <g key={r.id}>
                {fy !== null && <circle cx={x} cy={fy} r="3.5" fill="#4f46e5" />}
                <text x={x} y={height - 4} textAnchor="middle" fontSize="9" fill="#6b7280">
                  {r.version_label.slice(0, 12)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function AIEvaluationDashboard() {
  const { addToast } = useToast();

  const [tab, setTab] = useState<TabKey>("overview");
  const [datasets, setDatasets] = useState<EvaluationDatasetMeta[]>([]);
  const [monitoring, setMonitoring] = useState<AISystemMonitoring | null>(null);
  const [runs, setRuns] = useState<EvaluationRunSummary[]>([]);
  const [selectedRun, setSelectedRun] = useState<EvaluationRunDetail | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const [showRunModal, setShowRunModal] = useState(false);
  const [versionLabel, setVersionLabel] = useState("v1.0-eval");
  const [threshold, setThreshold] = useState(50);
  const [notes, setNotes] = useState("");

  const [baseCompareId, setBaseCompareId] = useState("");
  const [targetCompareId, setTargetCompareId] = useState("");
  const [comparison, setComparison] = useState<EvaluationCompareResponse | null>(null);
  const [comparing, setComparing] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dsRes, monRes, runsRes] = await Promise.all([
        aiEvaluationApi.listDatasets(),
        aiEvaluationApi.getMonitoring(),
        aiEvaluationApi.listRuns(25),
      ]);
      setDatasets(dsRes);
      setMonitoring(monRes);
      setRuns(runsRes);
      if (runsRes.length > 0) {
        const detail = await aiEvaluationApi.getRun(runsRes[0].id);
        setSelectedRun(detail);
        if (runsRes.length >= 2) {
          setBaseCompareId(runsRes[1].id);
          setTargetCompareId(runsRes[0].id);
        }
      } else {
        setSelectedRun(null);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || "Failed to load AI evaluation dashboard data.";
      setError(msg);
      addToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectRun = async (runId: string) => {
    try {
      const detail = await aiEvaluationApi.getRun(runId);
      setSelectedRun(detail);
      setTab("overview");
    } catch (err: any) {
      addToast(err?.response?.data?.detail || "Failed to load evaluation run details.", "error");
    }
  };

  const handleTriggerRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!versionLabel.trim()) {
      addToast("Version label is required.", "error");
      return;
    }
    if (threshold < 0 || threshold > 100) {
      addToast("Threshold must be between 0 and 100.", "error");
      return;
    }
    setRunning(true);
    try {
      const created = await aiEvaluationApi.runEvaluation({
        version_label: versionLabel.trim(),
        dataset_name: "default_synthetic_v1",
        threshold,
        notes: notes.trim() || undefined,
      });
      addToast(`Evaluation "${created.version_label}" completed.`, "success");
      setShowRunModal(false);
      setNotes("");
      const [runsRes, monRes] = await Promise.all([
        aiEvaluationApi.listRuns(25),
        aiEvaluationApi.getMonitoring(),
      ]);
      setRuns(runsRes);
      setMonitoring(monRes);
      setSelectedRun(created);
      if (runsRes.length >= 2) {
        setBaseCompareId(runsRes[1].id);
        setTargetCompareId(runsRes[0].id);
      }
    } catch (err: any) {
      addToast(err?.response?.data?.detail || "Evaluation run failed.", "error");
    } finally {
      setRunning(false);
    }
  };

  const handleCompare = async () => {
    if (!baseCompareId || !targetCompareId) return;
    setComparing(true);
    try {
      const res = await aiEvaluationApi.compareRuns(baseCompareId, targetCompareId);
      setComparison(res);
    } catch (err: any) {
      addToast(err?.response?.data?.detail || "Failed to compare evaluation runs.", "error");
    } finally {
      setComparing(false);
    }
  };

  const handleExport = async (runId: string, label: string, format: "json" | "csv") => {
    try {
      const blob = await aiEvaluationApi.exportRun(runId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ai_eval_${label.replace(/[^a-zA-Z0-9_-]/g, "_")}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast(`Exported ${format.toUpperCase()} report.`, "success");
    } catch {
      addToast(`Failed to export ${format.toUpperCase()} report.`, "error");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] gap-3">
        <LoadingSpinner size="lg" />
        <p className="text-sm text-gray-500">Loading AI Model Evaluation &amp; Intelligence Dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-lg mx-auto mt-12 rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
        <XCircle className="h-10 w-10 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-gray-900">Unable to load AI Evaluation</h2>
        <p className="mt-1 text-sm text-gray-600">{error}</p>
        <button
          onClick={() => void loadAll()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  const cls = selectedRun?.classification_metrics;
  const rk = selectedRun?.ranking_metrics;
  const pm = selectedRun?.parsing_metrics;
  const ex = selectedRun?.explainability_metrics;
  const models = selectedRun?.model_comparison ?? [];
  const cm = cls?.confusion_matrix?.matrix;

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "overview", label: "Performance", icon: <BarChart3 className="h-4 w-4" /> },
    { key: "models", label: "Model Comparison", icon: <Cpu className="h-4 w-4" /> },
    { key: "parsing", label: "Resume Parsing", icon: <FileText className="h-4 w-4" /> },
    { key: "explainability", label: "Explainability", icon: <Sparkles className="h-4 w-4" /> },
    { key: "monitoring", label: "System Monitoring", icon: <Activity className="h-4 w-4" /> },
    { key: "history", label: "History & Compare", icon: <GitCompare className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">AI Model Evaluation &amp; Intelligence</h1>
            <DataOriginBadge kind="benchmark" />
            <DataOriginBadge kind="live" />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            Transparent evaluation of HireCraft AI matching, resume parsing, explainability, and runtime telemetry. No fabricated metrics or unverified LLM superiority claims.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          {selectedRun && (
            <>
              <button
                onClick={() => void handleExport(selectedRun.id, selectedRun.version_label, "csv")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4" /> CSV
              </button>
              <button
                onClick={() => void handleExport(selectedRun.id, selectedRun.version_label, "json")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4" /> JSON
              </button>
            </>
          )}
          <button
            onClick={() => {
              setVersionLabel(`v1.${runs.length}-eval`);
              setShowRunModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 shadow-xs"
          >
            <Play className="h-4 w-4" /> Run Evaluation
          </button>
        </div>
      </div>

      {/* Security & Dataset Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            RBAC-protected &amp; tenant-isolated. Evaluation datasets contain <strong>synthetic labelled records only</strong> — zero API keys or candidate PII are exposed.
          </span>
        </div>
        {selectedRun && (
          <span className="font-medium text-slate-600 shrink-0">
            Active run: <strong>{selectedRun.version_label}</strong> (threshold {selectedRun.threshold})
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === t.key
                ? "bg-primary-600 text-white shadow-xs"
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Empty state if no runs yet and on benchmark tabs */}
      {!selectedRun && tab !== "monitoring" && tab !== "history" ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <BarChart3 className="h-10 w-10 text-indigo-500 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-gray-900">No evaluation runs recorded yet</h2>
          <p className="mt-1 text-sm text-gray-600 max-w-md mx-auto">
            Run the deterministic benchmark to compute real precision, recall, F1-score, confusion matrix, model comparison, resume parsing accuracy, and explainability quality.
          </p>
          <button
            onClick={() => setShowRunModal(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700"
          >
            <Play className="h-4 w-4" /> Run First Evaluation
          </button>
        </div>
      ) : null}

      {/* OVERVIEW / PERFORMANCE TAB */}
      {tab === "overview" && selectedRun && cls && rk && (
        <div className="space-y-6">
          {/* Distinction Banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900">
            <Info className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
            <p>{cls.metric_distinction_note}</p>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: "Precision", value: pct(cls.precision), sub: `TP=${cls.tp} / (TP+FP=${cls.tp + cls.fp})` },
              { label: "Recall", value: pct(cls.recall), sub: `TP=${cls.tp} / (TP+FN=${cls.tp + cls.fn})` },
              { label: "F1-Score", value: pct(cls.f1_score), sub: `Threshold ≥ ${cls.threshold}` },
              { label: "Accuracy", value: pct(cls.accuracy), sub: `${cls.correct_predictions}/${cls.dataset_size} correct` },
              { label: "NDCG@3 (Ranking)", value: num(rk.ndcg_at_3, 3), sub: `P@1: ${pct(rk.precision_at_1)}` },
              { label: "Dataset Size", value: String(cls.dataset_size), sub: `${rk.total_jobs_evaluated} eval jobs` },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-gray-500">{kpi.label}</p>
                <p className="mt-1 text-2xl font-bold text-gray-900">{kpi.value}</p>
                <p className="mt-1 text-[11px] text-gray-500">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {/* Confusion Matrix + Metric Bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-gray-900">Confusion Matrix</h2>
                <DataOriginBadge kind="benchmark" />
              </div>
              {cm ? (
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div />
                  <div className="font-semibold text-gray-600 py-1">Predicted: 0</div>
                  <div className="font-semibold text-gray-600 py-1">Predicted: 1</div>

                  <div className="flex items-center justify-end pr-2 font-semibold text-gray-600">Actual: 0</div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="text-xl font-bold text-emerald-700">{cm[0][0]}</div>
                    <div className="text-[11px] text-emerald-700">True Negative (TN)</div>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                    <div className="text-xl font-bold text-rose-700">{cm[0][1]}</div>
                    <div className="text-[11px] text-rose-700">False Positive (FP)</div>
                  </div>

                  <div className="flex items-center justify-end pr-2 font-semibold text-gray-600">Actual: 1</div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <div className="text-xl font-bold text-amber-700">{cm[1][0]}</div>
                    <div className="text-[11px] text-amber-700">False Negative (FN)</div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="text-xl font-bold text-emerald-700">{cm[1][1]}</div>
                    <div className="text-[11px] text-emerald-700">True Positive (TP)</div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Confusion matrix unavailable.</p>
              )}
              <p className="mt-3 text-[11px] text-gray-500">
                Ground truth rule: <code>{cls.positive_label_rule}</code> · Prediction rule: <code>{cls.prediction_rule}</code>
              </p>
            </div>

            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">Classification &amp; Ranking Quality</h2>
                <DataOriginBadge kind="benchmark" />
              </div>
              <div className="space-y-3">
                <MetricBar label="Precision (Binary Match)" value={cls.precision} color="bg-indigo-600" />
                <MetricBar label="Recall (Binary Match)" value={cls.recall} color="bg-blue-600" />
                <MetricBar label="F1-Score (Binary Match)" value={cls.f1_score} color="bg-violet-600" />
                <MetricBar label="Ranking Precision@1" value={rk.precision_at_1} color="bg-emerald-600" />
                <MetricBar label="Ranking NDCG@3" value={rk.ndcg_at_3} color="bg-teal-600" />
                <MetricBar label="Deterministic Consistency" value={rk.matching_consistency_pct / 100} color="bg-slate-700" subtext={`${num(rk.mean_processing_latency_ms, 1)} ms avg`} />
              </div>
            </div>
          </div>

          {/* Per-case Predictions Table */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-gray-900">Per-Case Benchmark Predictions (Anonymized)</h2>
              <span className="text-xs text-gray-500">
                {cls.correct_predictions} correct · {cls.incorrect_predictions} incorrect
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500">
                    <th className="py-2 pr-3">Job</th>
                    <th className="py-2 pr-3">Candidate ID</th>
                    <th className="py-2 pr-3">GT Relevance</th>
                    <th className="py-2 pr-3">Hybrid Score</th>
                    <th className="py-2 pr-3">Skill Score</th>
                    <th className="py-2 pr-3">Semantic Score</th>
                    <th className="py-2 pr-3">Baseline</th>
                    <th className="py-2 pr-3">Pred / Actual</th>
                    <th className="py-2">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {cls.predictions.map((row) => (
                    <tr key={`${row.job_id}-${row.candidate_id}`}>
                      <td className="py-2 pr-3 font-medium text-gray-800">{row.job_title}</td>
                      <td className="py-2 pr-3 font-mono text-gray-600">{row.candidate_id}</td>
                      <td className="py-2 pr-3">{row.ground_truth_relevance}/3</td>
                      <td className="py-2 pr-3 font-semibold">{row.hybrid_score}</td>
                      <td className="py-2 pr-3">{row.skill_score}</td>
                      <td className="py-2 pr-3">{row.semantic_score}</td>
                      <td className="py-2 pr-3">{row.keyword_baseline_score}</td>
                      <td className="py-2 pr-3">
                        {row.predicted_label} / {row.ground_truth_label}
                      </td>
                      <td className="py-2">
                        {row.correct ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 font-medium">
                            <CheckCircle2 className="h-3 w-3" /> Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 font-medium">
                            <XCircle className="h-3 w-3" /> Incorrect
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODEL COMPARISON TAB */}
      {tab === "models" && selectedRun && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Approach Comparison (F1-Score vs NDCG@3)</h2>
                <p className="text-xs text-gray-500">
                  Evaluated on identical synthetic benchmark pairs. Configured LLM providers are listed separately as non-comparable unless explicitly benchmarked live.
                </p>
              </div>
              <DataOriginBadge kind="benchmark" />
            </div>

            <div className="space-y-4">
              {models.filter((m) => m.comparable).map((m) => (
                <div key={m.model_id} className="rounded-xl border border-gray-100 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-900">{m.label}</span>
                    <span className="text-xs text-gray-500">Avg latency: {num(m.mean_latency_ms, 2)} ms</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <MetricBar label="F1-Score" value={m.f1_score} color="bg-indigo-600" />
                    <MetricBar label="Accuracy" value={m.accuracy} color="bg-blue-600" />
                    <MetricBar label="NDCG@3" value={m.ndcg_at_3} color="bg-emerald-600" />
                  </div>
                  <p className="text-[11px] text-gray-500">
                    <strong>Limitations:</strong> {m.limitations}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <h3 className="text-base font-semibold text-gray-900 mb-3">Detailed Comparison &amp; Configured LLM Providers</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500">
                    <th className="py-2 pr-3">Model / Approach</th>
                    <th className="py-2 pr-3">Comparable</th>
                    <th className="py-2 pr-3">Precision</th>
                    <th className="py-2 pr-3">Recall</th>
                    <th className="py-2 pr-3">F1</th>
                    <th className="py-2 pr-3">NDCG@3</th>
                    <th className="py-2 pr-3">Latency (ms)</th>
                    <th className="py-2">Notes / Limitations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {models.map((m) => (
                    <tr key={m.model_id}>
                      <td className="py-2.5 pr-3 font-medium text-gray-800">{m.label}</td>
                      <td className="py-2.5 pr-3">
                        {m.comparable ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 font-medium">Yes</span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 font-medium">No (Offline)</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{pct(m.precision)}</td>
                      <td className="py-2.5 pr-3">{pct(m.recall)}</td>
                      <td className="py-2.5 pr-3">{pct(m.f1_score)}</td>
                      <td className="py-2.5 pr-3">{num(m.ndcg_at_3, 3)}</td>
                      <td className="py-2.5 pr-3">{num(m.mean_latency_ms, 2)}</td>
                      <td className="py-2.5 text-gray-500 max-w-xs">{m.limitations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* RESUME PARSING TAB */}
      {tab === "parsing" && selectedRun && pm && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Skill Extraction F1</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{pct(pm.skill_extraction_f1)}</p>
              <p className="text-[11px] text-gray-500">P: {pct(pm.skill_extraction_precision)} · R: {pct(pm.skill_extraction_recall)}</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Education Accuracy</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{pct(pm.education_extraction_accuracy)}</p>
              <p className="text-[11px] text-gray-500">{pm.education_matched}/{pm.education_expected} expected matched</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Experience Accuracy</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{pct(pm.experience_extraction_accuracy)}</p>
              <p className="text-[11px] text-gray-500">{pm.experience_matched}/{pm.experience_expected} expected matched</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Certification Accuracy</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{pct(pm.certification_extraction_accuracy)}</p>
              <p className="text-[11px] text-gray-500">{pm.certifications_matched}/{pm.certifications_expected} expected matched</p>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Resume Parsing Quality Chart</h2>
              <DataOriginBadge kind="benchmark" />
            </div>
            <MetricBar label="Skill Precision" value={pm.skill_extraction_precision} color="bg-indigo-600" />
            <MetricBar label="Skill Recall" value={pm.skill_extraction_recall} color="bg-blue-600" />
            <MetricBar label="Education Extraction" value={pm.education_extraction_accuracy} color="bg-emerald-600" subtext={`${pm.education_matched}/${pm.education_expected}`} />
            <MetricBar label="Experience Extraction" value={pm.experience_extraction_accuracy} color="bg-amber-500" subtext={`${pm.experience_matched}/${pm.experience_expected}`} />
            <MetricBar label="Certification Extraction" value={pm.certification_extraction_accuracy} color="bg-teal-600" subtext={`${pm.certifications_matched}/${pm.certifications_expected}`} />
            <p className="text-[11px] text-gray-500 pt-1">
              Evaluated on {pm.resumes_evaluated} synthetic annotated resumes (no real PII). Mean parse latency: {num(pm.mean_parse_latency_ms, 2)} ms.
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <h3 className="text-base font-semibold text-gray-900 mb-3">Missing &amp; Unexpected Extractions per Synthetic Resume</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500">
                    <th className="py-2 pr-3">Resume ID</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Skills P / R</th>
                    <th className="py-2 pr-3">Missing Skills</th>
                    <th className="py-2 pr-3">Unexpected Skills</th>
                    <th className="py-2 pr-3">Missing Experience</th>
                    <th className="py-2">Missing Certs / Edu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {pm.per_resume.map((r) => (
                    <tr key={r.resume_id}>
                      <td className="py-2.5 pr-3 font-mono text-gray-700">{r.resume_id}</td>
                      <td className="py-2.5 pr-3">{r.role_category}</td>
                      <td className="py-2.5 pr-3">{pct(r.skill_precision)} / {pct(r.skill_recall)}</td>
                      <td className="py-2.5 pr-3 text-amber-700">{r.missing_skills.length ? r.missing_skills.join(", ") : "None"}</td>
                      <td className="py-2.5 pr-3 text-gray-600">{r.unexpected_skills.length ? r.unexpected_skills.join(", ") : "None"}</td>
                      <td className="py-2.5 pr-3 text-rose-700">{r.missing_experience.length ? r.missing_experience.join("; ") : "None"}</td>
                      <td className="py-2.5 text-gray-600">
                        {[...r.missing_education, ...r.missing_certifications].length
                          ? [...r.missing_education, ...r.missing_certifications].join("; ")
                          : "None"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* EXPLAINABILITY TAB */}
      {tab === "explainability" && selectedRun && ex && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Matched-Skill Evidence Rate</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{pct(ex.matched_skill_evidence_rate)}</p>
              <p className="text-[11px] text-gray-500">{ex.matched_skills_verified}/{ex.total_matched_skills} traced to resume text</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Missing-Skill Consistency</p>
              <p className="mt-1 text-2xl font-bold text-indigo-700">{pct(ex.missing_skill_accuracy_rate)}</p>
              <p className="text-[11px] text-gray-500">{ex.missing_skills_confirmed}/{ex.total_missing_required} non-contradictory</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Ranking Factor Alignment</p>
              <p className="mt-1 text-2xl font-bold text-blue-700">{pct(ex.factor_alignment_rate)}</p>
              <p className="text-[11px] text-gray-500">{ex.factor_checks_passed}/{ex.factor_checks_total} sums match score</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Unsupported Claims Detected</p>
              <p className={`mt-1 text-2xl font-bold ${ex.unsupported_claims_count === 0 ? "text-emerald-700" : "text-rose-700"}`}>
                {ex.unsupported_claims_count}
              </p>
              <p className="text-[11px] text-gray-500">Automated audit check</p>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Explainability Integrity Summary</h2>
              <DataOriginBadge kind="benchmark" />
            </div>
            <p className="text-xs text-gray-600">{ex.note}</p>
            <MetricBar label="Matched Skills Backed by Resume Evidence" value={ex.matched_skill_evidence_rate} color="bg-emerald-600" />
            <MetricBar label="Missing Required Skills Confirmed Absent" value={ex.missing_skill_accuracy_rate} color="bg-indigo-600" />
            <MetricBar label="Weighted Factor Sum Matches Overall Score" value={ex.factor_alignment_rate} color="bg-blue-600" />

            {ex.unsupported_claims.length > 0 ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                <p className="font-semibold">Detected Unsupported Claims:</p>
                {ex.unsupported_claims.map((c, idx) => (
                  <p key={idx}>
                    {c.job_id} / {c.candidate_id}: {c.type} ({c.skill})
                  </p>
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Zero unsupported skill claims or scoring-factor contradictions detected on this benchmark run.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MONITORING TAB */}
      {tab === "monitoring" && monitoring && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Total LLM Requests</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{monitoring.llm_runtime.total_requests}</p>
              <p className="text-[11px] text-gray-500">In-process since boot</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Successful Requests</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{monitoring.llm_runtime.successful_requests}</p>
              <p className="text-[11px] text-gray-500">Answered by LLM</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Failed / Fallback</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {monitoring.llm_runtime.failed_requests} / {monitoring.llm_runtime.fallback_count}
              </p>
              <p className="text-[11px] text-gray-500">Failures / rule fallbacks</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Avg LLM Latency</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{num(monitoring.llm_runtime.avg_latency_ms, 1)} ms</p>
              <p className="text-[11px] text-gray-500">Measured per call</p>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
              <p className="text-xs text-gray-500">Availability</p>
              <p className="mt-1 text-lg font-bold capitalize text-gray-900">
                {monitoring.llm_runtime.availability_status.replace("_", " ")}
              </p>
              <p className="text-[11px] text-gray-500">
                {monitoring.llm_runtime.available_provider_count}/{monitoring.llm_runtime.configured_provider_count} providers ready
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">Configured LLM Providers</h2>
                <DataOriginBadge kind="live" />
              </div>
              {monitoring.llm_runtime.providers.length === 0 ? (
                <p className="text-xs text-gray-500">No external LLM providers configured — running deterministic rule-based fallback.</p>
              ) : (
                <div className="space-y-2">
                  {monitoring.llm_runtime.providers.map((p) => (
                    <div key={`${p.name}-${p.model}`} className="flex items-center justify-between rounded-xl border border-gray-100 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-gray-900 capitalize">{p.name} ({p.model})</p>
                        <p className="text-gray-500">
                          Requests: {p.total_requests} · Avg latency: {num(p.avg_latency_ms, 1)} ms · Success rate: {num(p.success_rate, 1)}%
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize text-slate-700">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t border-gray-100 text-[11px] text-gray-500">
                <strong>Semantic backend:</strong> {monitoring.semantic_backend}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">Persisted Database Activity</h2>
                <DataOriginBadge kind="live" />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Screening Records</p>
                  <p className="text-xl font-bold text-gray-900">{monitoring.database_records.total_screenings ?? "N/A"}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Evaluation Runs Saved</p>
                  <p className="text-xl font-bold text-gray-900">{monitoring.database_records.total_evaluation_runs ?? "N/A"}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Parsed / Total Resumes</p>
                  <p className="text-xl font-bold text-gray-900">
                    {monitoring.database_records.parsed_resumes !== null
                      ? `${monitoring.database_records.parsed_resumes} / ${monitoring.database_records.total_resumes}`
                      : "N/A"}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Failed Resumes</p>
                  <p className="text-xl font-bold text-gray-900">{monitoring.database_records.failed_resumes ?? "N/A"}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <DataOriginBadge kind="unavailable" />
              <h3 className="text-sm font-semibold text-amber-900">Metrics Explicitly Not Available</h3>
            </div>
            <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
              {monitoring.unavailable_metrics.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* HISTORY & COMPARE TAB */}
      {tab === "history" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold text-gray-900">Historical Performance Trend</h2>
            <TrendLineChart runs={runs} />
          </div>

          {runs.length >= 2 && (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-base font-semibold text-gray-900">Compare Evaluation Versions</h2>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Base Run</label>
                  <select
                    value={baseCompareId}
                    onChange={(e) => setBaseCompareId(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.version_label} (t={r.threshold})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Target Run</label>
                  <select
                    value={targetCompareId}
                    onChange={(e) => setTargetCompareId(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.version_label} (t={r.threshold})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={() => void handleCompare()}
                  disabled={comparing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  <GitCompare className="h-4 w-4" /> {comparing ? "Comparing..." : "Compare"}
                </button>
              </div>

              {comparison && (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-gray-500">
                        <th className="py-2 pr-3">Metric</th>
                        <th className="py-2 pr-3">Base ({comparison.base_run.version_label})</th>
                        <th className="py-2 pr-3">Target ({comparison.target_run.version_label})</th>
                        <th className="py-2">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {comparison.deltas.map((d) => (
                        <tr key={d.metric}>
                          <td className="py-2 pr-3 font-medium text-gray-800">{d.metric}</td>
                          <td className="py-2 pr-3">{num(d.base, 4)}</td>
                          <td className="py-2 pr-3">{num(d.target, 4)}</td>
                          <td
                            className={`py-2 font-semibold ${
                              d.delta === null
                                ? "text-gray-400"
                                : d.delta > 0
                                ? "text-emerald-700"
                                : d.delta < 0
                                ? "text-rose-700"
                                : "text-gray-600"
                            }`}
                          >
                            {d.delta === null ? "N/A" : `${d.delta > 0 ? "+" : ""}${d.delta.toFixed(4)}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold text-gray-900">Evaluation History</h2>
            {runs.length === 0 ? (
              <p className="text-xs text-gray-500">No historical evaluation runs yet. Click "Run Evaluation" to create one.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-500">
                      <th className="py-2 pr-3">Version</th>
                      <th className="py-2 pr-3">Threshold</th>
                      <th className="py-2 pr-3">F1</th>
                      <th className="py-2 pr-3">Accuracy</th>
                      <th className="py-2 pr-3">NDCG@3</th>
                      <th className="py-2 pr-3">Skill F1</th>
                      <th className="py-2 pr-3">Created</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {runs.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3 font-semibold text-gray-800">{r.version_label}</td>
                        <td className="py-2.5 pr-3">{r.threshold}</td>
                        <td className="py-2.5 pr-3">{pct(r.f1_score)}</td>
                        <td className="py-2.5 pr-3">{pct(r.accuracy)}</td>
                        <td className="py-2.5 pr-3">{num(r.ndcg_at_3, 3)}</td>
                        <td className="py-2.5 pr-3">{pct(r.skill_extraction_f1)}</td>
                        <td className="py-2.5 pr-3 text-gray-500">{new Date(r.created_at).toLocaleString()}</td>
                        <td className="py-2.5 flex items-center gap-2">
                          <button
                            onClick={() => void handleSelectRun(r.id)}
                            className="text-primary-600 hover:underline font-medium"
                          >
                            View
                          </button>
                          <button
                            onClick={() => void handleExport(r.id, r.version_label, "csv")}
                            className="text-gray-600 hover:underline"
                          >
                            CSV
                          </button>
                          <button
                            onClick={() => void handleExport(r.id, r.version_label, "json")}
                            className="text-gray-600 hover:underline"
                          >
                            JSON
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {datasets.length > 0 && (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Registered Evaluation Datasets</h3>
              {datasets.map((ds) => (
                <div key={ds.name} className="rounded-xl bg-gray-50 p-3 text-xs text-gray-700 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">{ds.label}</span>
                    <span className="font-mono text-[11px] text-gray-500">{ds.name}</span>
                  </div>
                  <p>{ds.description}</p>
                  <p className="text-gray-500">
                    Matching jobs: {ds.matching_jobs} · Pairs: {ds.matching_pairs} · Annotated resumes: {ds.annotated_resumes} · Contains real PII: {ds.contains_real_pii ? "Yes" : "No"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RUN EVALUATION MODAL */}
      {showRunModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Run AI Evaluation</h2>
              <button onClick={() => setShowRunModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleTriggerRun(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Version Label</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                  placeholder="e.g., v1.1-threshold-45"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Binary Classification Threshold (0–100): <strong>{threshold}</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes (optional)</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                  placeholder="Reason for running this evaluation..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRunModal(false)}
                  className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={running}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" /> {running ? "Evaluating..." : "Execute Benchmark"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
