import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Scale,
  ShieldAlert,
  TrendingUp,
  User,
  Users,
} from "lucide-react";

import { hrApi } from "../../api/hrOversight";
import type { HRAttention, HRAttentionItem } from "../../api/hrOversight";
import { useToast } from "../../contexts/ToastContext";
import {
  applicationStatusLabel,
  attentionRuleLabel,
  attentionThresholdLabel,
} from "./hrOversightFormat";

/**
 * Revised Phase 14 -- the HR attention center.
 *
 * Reads `/hr/attention` in one request. Every row is produced by a named,
 * deterministic rule measured against a threshold the backend echoes back, so
 * this screen can explain *why* an item is here instead of asking the reader to
 * trust an unexplained alert.
 */
export function HRAttentionPage() {
  const { addToast } = useToast();
  const [data, setData] = useState<HRAttention | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    hrApi
      .getAttention()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) {
          setLoadFailed(true);
          addToast("Failed to load attention items", "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [addToast]);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="space-y-2">
          <div className="skeleton h-9 w-56 rounded-lg" />
          <div className="skeleton h-4 w-96 max-w-full rounded-lg" />
        </div>
        <div className="skeleton h-12 w-full rounded-xl" />
        <div className="skeleton h-36 w-full rounded-2xl" />
        <div className="skeleton h-28 w-full rounded-2xl" />
        <div className="skeleton h-28 w-full rounded-2xl" />
      </div>
    );
  }

  if (loadFailed || !data) {
    return (
      <div className="animate-fade-up max-w-xl mx-auto py-12">
        <div className="rounded-xl border border-rose-200 bg-rose-50/90 dark:border-rose-900/40 dark:bg-rose-950/30 p-6 text-center shadow-xs">
          <p className="text-sm font-semibold text-rose-900 dark:text-rose-300">
            Failed to load attention items
          </p>
          <p className="text-xs text-rose-700 dark:text-rose-400 mt-1">
            Unable to connect to the compliance signals service. Please try again.
          </p>
          <Link
            to="/hr/oversight"
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  const thresholds = Object.entries(data.thresholds);

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Needs Attention
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Deterministic signals about stalled, failing or under-moving hiring activity.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/hr/oversight"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1528] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Overview
          </Link>
        </div>
      </div>

      {/* ── Scope Indicator Banner ─────────────────────────────────── */}
      <div className="flex items-center gap-3 rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3 text-xs md:text-sm text-blue-900 dark:text-blue-200 shadow-2xs">
        <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>
          Scope:{" "}
          <strong className="font-semibold text-slate-900 dark:text-white">
            {data.is_platform_scope ? "Platform-wide (all organizations)" : "Your organizations"}
          </strong>{" "}
          &middot;{" "}
          <strong className="font-semibold text-amber-700 dark:text-amber-400">
            {data.total_flagged}
          </strong>{" "}
          item{data.total_flagged === 1 ? "" : "s"} flagged
        </span>
      </div>

      {/* ── Thresholds in Force ────────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 md:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Thresholds in Force
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            These are the exact deterministic rules applied centrally by the backend engine.
          </p>
        </div>

        {thresholds.length === 0 ? (
          <p className="text-xs text-slate-500">No thresholds were reported.</p>
        ) : (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {thresholds.map(([key, value]) => {
              let icon = <Clock className="w-4 h-4 text-slate-400" />;
              if (key.includes("rate")) icon = <TrendingUp className="w-4 h-4 text-blue-500" />;
              if (key.includes("applications")) icon = <Users className="w-4 h-4 text-indigo-500" />;
              if (key.includes("parity") || key.includes("ratio")) icon = <Scale className="w-4 h-4 text-purple-500" />;

              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-3.5"
                >
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>{attentionThresholdLabel(key)}</span>
                    {icon}
                  </dt>
                  <dd className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                    {value}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
          Configured centrally so a rule never fires against an arbitrary number hidden in the UI.
        </p>
      </div>

      {/* ── Flagged Items Section ──────────────────────────────────── */}
      {data.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-300 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 px-6 py-16 text-center">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mb-3" />
          <h3 className="text-base font-semibold text-emerald-950 dark:text-emerald-200">
            Nothing flagged
          </h3>
          <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 max-w-md">
            No application, recruiter, or organization has crossed any flagged threshold in your scope.
            All pipelines and hiring parameters are progressing within expected bounds.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {data.items.map((item, index) => (
            <AttentionCard
              key={`${item.rule}-${item.subject_id ?? "org"}-${index}`}
              item={item}
            />
          ))}
        </div>
      )}

      {/* Truncation Notice */}
      {data.truncated && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-300 shadow-2xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {data.total_flagged} items qualified but only {data.items.length} are shown. Narrow
            your organizational scope to review remaining records.
          </span>
        </div>
      )}

      {/* Advisory Disclaimer */}
      <div className="rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-3.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
        <span>
          A flagged item is an advisory signal for human review, never an automated verdict. HR cannot alter application state, change decisions, or schedule interviews from this monitor.
        </span>
      </div>
    </div>
  );
}

function AttentionCard({ item }: { item: HRAttentionItem }) {
  const isCritical = item.severity === "critical";

  const cardBorder = isCritical
    ? "border-rose-200 dark:border-rose-900/50 hover:border-rose-300 dark:hover:border-rose-800"
    : "border-amber-200 dark:border-amber-900/50 hover:border-amber-300 dark:hover:border-amber-800";

  const cardBg = isCritical
    ? "bg-rose-50/40 dark:bg-rose-950/20"
    : "bg-amber-50/30 dark:bg-amber-950/20";

  const badgeBg = isCritical
    ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800"
    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800";

  const iconColor = isCritical
    ? "text-rose-600 dark:text-rose-400"
    : "text-amber-600 dark:text-amber-400";

  return (
    <div
      className={`rounded-2xl border ${cardBorder} ${cardBg} p-5 shadow-xs transition-all hover:shadow-sm`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* Header Row: Severity Badge, Rule Title, Status Pill */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider border ${badgeBg}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isCritical ? "bg-rose-600" : "bg-amber-600"}`} />
              {item.severity}
            </span>

            <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              {isCritical ? (
                <AlertCircle className={`w-4 h-4 ${iconColor}`} />
              ) : (
                <AlertTriangle className={`w-4 h-4 ${iconColor}`} />
              )}
              {attentionRuleLabel(item.rule)}
            </span>

            {item.status && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white dark:bg-[#0B1528] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-2xs">
                {applicationStatusLabel(item.status)}
              </span>
            )}
          </div>

          {/* Reason / Measured condition */}
          <p className="mt-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
            {item.reason}
          </p>

          {/* Context: Job, Recruiter, Scope */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              {item.job_title ? `Job: ${item.job_title}` : "Organization-wide"}
            </span>
            {item.recruiter_name && (
              <span className="flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                Recruiter: <strong className="text-slate-700 dark:text-slate-300">{item.recruiter_name}</strong>
              </span>
            )}
            {item.measured_value !== null && item.threshold_value !== null && (
              <span className="text-slate-500 dark:text-slate-400">
                &middot; Measured {item.measured_value} against a threshold of {item.threshold_value}.
              </span>
            )}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex shrink-0 sm:self-center">
          {item.application_id && (
            <Link
              to={`/hr/applications/${item.application_id}`}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#0B1528] text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors"
            >
              <span>View application</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </Link>
          )}
          {item.job_id && !item.application_id && (
            <Link
              to={`/hr/jobs/${item.job_id}/applications`}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#0B1528] text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors"
            >
              <span>View job</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </Link>
          )}
          {item.recruiter_id && item.subject_type === "recruiter" && (
            <Link
              to={`/hr/recruiters/${item.recruiter_id}`}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#0B1528] text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors"
            >
              <span>View recruiter</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
