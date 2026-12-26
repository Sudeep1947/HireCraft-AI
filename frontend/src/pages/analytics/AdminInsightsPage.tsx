import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  AlertTriangle,
  Award,
  Users,
  Briefcase,
  TrendingUp,
  Clock,
  RefreshCw,
  Building2,
  Activity,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import type { AdminInsightsResponse } from "../../types/analytics";

export function AdminInsightsPage() {
  const [data, setData] = useState<AdminInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getAdminInsights()
      .then(setData)
      .catch((err) => {
        console.error("Admin insights error:", err);
        setError("Failed to load organizational strategic insights. Please try again.");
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
        <div className="skeleton h-36 w-full" />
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
        <p className="font-semibold">{error || "Unable to display admin insights at this time."}</p>
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const efficiency = data.hiring_efficiency || {};
  const conversionRate = efficiency.overall_conversion_rate ?? 0;
  const avgFillDays = efficiency.avg_time_to_fill_days ?? 0;
  const acceptanceRate = efficiency.offer_acceptance_rate ?? 0;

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
              Organization Executive Insights & Operations Diagnostic
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Executive oversight of department hiring efficiency, recruiter & HR staff workload, systemic bottlenecks, and governance.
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
            to="/admin/analytics"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-xs"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Admin Analytics
          </Link>
        </div>
      </div>

      {/* ── Executive Hero Card: Efficiency Index ── */}
      <div className="rounded-2xl border border-blue-200/80 dark:border-[#203858] bg-gradient-to-br from-indigo-900 via-blue-900 to-[#0B1730] text-white p-6 sm:p-7 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-200 border border-blue-400/30">
              <Award className="h-3.5 w-3.5 text-amber-300" />
              Organizational Benchmark
            </span>
            <h2 className="text-2xl font-bold tracking-tight">
              Hiring Efficiency: {conversionRate > 0 ? "Optimal" : "Operational"}
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
              Overall conversion rate: <strong className="text-white">{conversionRate}%</strong> • Avg time to fill: <strong className="text-white">{avgFillDays} days</strong> • Offer acceptance: <strong className="text-white">{acceptanceRate}%</strong>
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs min-w-[180px]">
            <span className="text-4xl font-black text-white tracking-tight">
              {conversionRate}%
            </span>
            <span className="text-[11px] uppercase tracking-wider font-semibold text-blue-200 mt-1">
              Hire Conversion Rate
            </span>
            <div className="w-full bg-white/20 h-2 rounded-full mt-2.5 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-cyan-300 rounded-full"
                style={{ width: `${Math.min(conversionRate, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── Section 1: Workflow Bottlenecks & Operational Recommendations ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Systemic Bottlenecks */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" />
              Pending Workflow Bottlenecks
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Executive intervention</span>
          </div>

          <div className="mt-4 space-y-3">
            {(!data.pending_workflow_bottlenecks || data.pending_workflow_bottlenecks.length === 0) ? (
              <div className="text-center py-8 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                No critical workflow bottlenecks currently detected.
              </div>
            ) : (
              data.pending_workflow_bottlenecks.map((b, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex items-center justify-between"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">{b.area}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                      Throughput: <span className="font-semibold text-slate-800 dark:text-white">{b.throughput}</span>
                    </p>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                    {b.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Operational Recommendations */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              Operational Recommendations
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Action plan</span>
          </div>

          <div className="mt-4 space-y-3">
            {(!data.operational_recommendations || data.operational_recommendations.length === 0) ? (
              <div className="text-center py-8 text-xs text-slate-400 dark:text-[#A9B9D0]">
                No operational recommendations at this time.
              </div>
            ) : (
              data.operational_recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {rec.category}
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1">{rec.title}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-1">{rec.summary}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Section 2: Department Performance Comparison ── */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="h-4 w-4 text-blue-500" />
            Cross-Department Recruitment Openings & Applicants
          </h3>
          <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Department level metrics</span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#203858] text-slate-400 uppercase tracking-wider text-[10px]">
                <th className="pb-3 font-bold">Department</th>
                <th className="pb-3 font-bold">Open Positions</th>
                <th className="pb-3 font-bold">Total Applicants</th>
                <th className="pb-3 font-bold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#203858]/60">
              {data.department_performance.map((dept) => (
                <tr key={dept.department} className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                  <td className="py-3 font-semibold text-slate-900 dark:text-white">{dept.department}</td>
                  <td className="py-3 text-slate-600 dark:text-[#A9B9D0]">{dept.open_jobs}</td>
                  <td className="py-3 text-slate-600 dark:text-[#A9B9D0]">{dept.applicants}</td>
                  <td className="py-3 text-right">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                      Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Section 3: Staff Workload Distribution (Recruiter & HR) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recruiter Workload */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-indigo-500" />
              Recruiter Workload & Output Distribution
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Assigned activity</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.recruiter_workload_distribution.map((r) => (
              <div
                key={r.recruiter_name}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">{r.recruiter_name}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                    {r.jobs_managed} open jobs managed
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                    {r.applications_handled} applicants
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* HR Workload */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-teal-500" />
              HR Operations Staff Workload Distribution
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Processed cases</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.hr_workload_distribution.map((h, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">{h.role}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                    {h.pending_offers} pending offers handled
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-teal-600 dark:text-teal-400">
                    {h.active_employees} employees
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Section 4: Organization Activity Summaries ── */}
      {data.organization_activity_summaries && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              Organization Activity Metrics
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Operational telemetry</span>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {data.organization_activity_summaries.map((s, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-[#122441] border border-slate-200/80 dark:border-[#203858]">
                <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-[#A9B9D0]">{s.metric}</span>
                <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
