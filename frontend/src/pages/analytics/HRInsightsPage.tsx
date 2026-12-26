import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  AlertTriangle,
  Clock,
  TrendingUp,
  FileCheck2,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Target,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import type { HRInsightsResponse } from "../../types/analytics";

export function HRInsightsPage() {
  const [data, setData] = useState<HRInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getHRInsights()
      .then(setData)
      .catch((err) => {
        console.error("HR insights error:", err);
        setError("Failed to load HR strategic insights. Please try again.");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-10 w-72" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="skeleton h-64 w-full" />
          <div className="skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-6 text-center text-red-700 dark:text-red-400">
        <AlertTriangle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error || "Unable to display HR insights at this time."}</p>
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/40">
              <Sparkles className="h-5 w-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              HR Strategic Insights & Decision Intelligence
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Executive HR intelligence addressing document clearance bottlenecks, interview-to-decision timelines, and onboarding delays.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#122441] transition-all shadow-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/hr/analytics"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-xs"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            HR Analytics
          </Link>
        </div>
      </div>

      {/* ── Key Efficiency Ratios ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">HR Interview Conversion</p>
            <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {data.hr_interview_conversion_rate}%
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">Interviewed to offered/hired ratio</p>
          </div>
          <span className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Avg Decision Time</p>
            <p className="text-3xl font-bold text-blue-600 dark:text-blue-400 mt-1">
              {data.avg_time_interview_to_decision_days} <span className="text-sm font-normal text-slate-400">days</span>
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">From interview to final decision</p>
          </div>
          <span className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Clock className="h-6 w-6" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Recruitment to HR Handoff</p>
            <p className="text-3xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              {data.recruitment_to_hr_conversion_rate}%
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">Shortlisted candidates reaching HR</p>
          </div>
          <span className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
            <TrendingUp className="h-6 w-6" />
          </span>
        </div>
      </div>

      {/* ── Section 1: Bottlenecks & Delays ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Document Verification Bottlenecks */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              Document Verification Bottlenecks
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Pending verification</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.document_verification_bottlenecks.length === 0 ? (
              <div className="text-center py-8 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                No document bottlenecks currently reported. All candidate files are verified!
              </div>
            ) : (
              data.document_verification_bottlenecks.map((doc, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex items-center justify-between"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white capitalize">
                      {doc.document_type.replace(/_/g, " ")}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                      Status: <span className="capitalize font-medium text-amber-600 dark:text-amber-400">{doc.status}</span>
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                    {doc.count} Pending
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Reasons for Hiring Delays */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-rose-500" />
              Reasons for Hiring Delays
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Operational friction</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.reasons_for_hiring_delays.map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">{item.area}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                    Impact level: <span className="font-semibold text-rose-600 dark:text-rose-400">{item.impact}</span>
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-200 dark:bg-[#122441] text-slate-700 dark:text-slate-200">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Section 2: Onboarding Completion Gaps & Offer Acceptance Trends ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Onboarding Completion Gaps */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-500" />
              Onboarding Completion Gaps by Department
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Task tracking</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.onboarding_completion_gaps.map((dept) => (
              <div key={dept.department} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{dept.department}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 dark:text-[#A9B9D0]">{dept.pending_count} pending task(s)</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">{dept.completion_rate}% Done</span>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all duration-500"
                    style={{ width: `${dept.completion_rate}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Offer Acceptance Trends */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-emerald-500" />
              Job Offer Acceptance Trends
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Candidate decisions</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.offer_acceptance_trends.map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">{item.metric}</h4>
                  {item.count !== undefined && (
                    <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">{item.count} offers</p>
                  )}
                </div>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {item.rate}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Section 3: Suggested Actions for HR Ops ── */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Recommended Operational Actions for HR Team
          </h3>
          <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Priority interventions</span>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.suggested_actions.map((act, idx) => {
            const isHigh = act.priority === "high";
            return (
              <div
                key={idx}
                className="p-4 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/40 dark:bg-[#122441]/30 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                        isHigh
                          ? "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300"
                          : "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      {act.priority} priority
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {act.action}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-2">{act.title}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-1">{act.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
