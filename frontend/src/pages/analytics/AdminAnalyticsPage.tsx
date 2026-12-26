import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Lock,
  Building2,
  AlertTriangle,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import { KPICard } from "../../components/analytics/KPICard";
import { ChartCard } from "../../components/analytics/ChartCard";
import { DistributionBar } from "../../components/analytics/DistributionBar";
import { StatusBreakdownChart } from "../../components/analytics/StatusBreakdownChart";
import type { AdminAnalytics } from "../../types/analytics";

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getAdminAnalytics()
      .then(setData)
      .catch((err) => {
        console.error("Admin analytics error:", err);
        setError("Failed to load organization admin analytics. Please try again.");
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
        <div className="skeleton h-24 w-full" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="skeleton h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-6 text-center text-red-700 dark:text-red-400">
        <AlertTriangle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error || "Unable to display admin analytics at this time."}</p>
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const orgName = data.organization_name || "Enterprise Workspace";
  const activeCandidates = data.active_candidates ?? 0;
  const recruitersCount = data.recruiters_count ?? 0;
  const hrCount = data.hr_managers_count ?? 0;
  const activeJobs = data.active_job_postings ?? data.total_jobs ?? 0;
  const totalApps = data.total_applications ?? 0;
  const interviewsCount = data.interviews_conducted ?? 0;
  const hiresCount = data.total_hires ?? 0;
  const pendingOffers = data.pending_offers ?? 0;
  const employeesTotal = data.employee_count ?? 0;
  const onboardingProg = data.onboarding_progress_pct ?? 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-800/40">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Organization Admin Analytics
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Multi-tenant system monitoring, role allocations, cross-department hiring velocity, and data governance.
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
            to="/admin/insights"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Admin Insights
          </Link>
        </div>
      </div>

      {/* ── Multi-Tenant Data Isolation Banner ── */}
      <div className="rounded-2xl border border-blue-200/80 dark:border-[#203858] bg-gradient-to-r from-blue-50/60 to-indigo-50/40 dark:from-[#0D1B33] dark:to-[#0B1730] p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/25">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Organization Scope
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-300/40">
                <Lock className="h-3 w-3" /> Tenant Isolated
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white capitalize mt-0.5">
              {orgName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A9B9D0]">
              All displayed metrics are computed strictly from records belonging to your organization.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="text-right">
            <p className="text-slate-400 dark:text-[#A9B9D0]">System Health</p>
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
              {data.system_health_score}% Operational
            </p>
          </div>
        </div>
      </div>

      {/* ── KPI Cards Grid ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <KPICard label="Active Candidates" value={activeCandidates} color="primary" />
        <KPICard label="Recruiters" value={recruitersCount} color="blue" />
        <KPICard label="HR Managers" value={hrCount} color="purple" />
        <KPICard label="Active Job Postings" value={activeJobs} color="blue" />
        <KPICard label="Total Applications" value={totalApps} color="primary" />
        <KPICard label="Interviews Conducted" value={interviewsCount} color="yellow" />
        <KPICard label="Total Hires" value={hiresCount} color="green" />
        <KPICard label="Pending Offers" value={pendingOffers} color="yellow" />
        <KPICard label="Total Employees" value={employeesTotal} color="green" />
        <KPICard label="Onboarding in Progress" value={onboardingProg} color="blue" />
        <KPICard label="Total Users in Org" value={data.total_users} color="purple" />
        <KPICard label="Active Users" value={data.active_users} color="green" />
      </div>

      {/* ── Charts Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Growth & Platform Activity Trend */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
            Platform Inflow & Activity Trend
          </h4>
          <ChartCard data={data.users_trend} type="line" height={220} />
        </div>

        {/* User Distribution by Role */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
            User Distribution by Role
          </h4>
          <DistributionBar data={data.users_by_role} title="Users by Role" />
        </div>
      </div>

      {/* ── Department Recruitment Breakdown ── */}
      {data.department_recruitment_chart && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
            Department Recruitment Breakdown
          </h4>
          <DistributionBar
            data={data.department_recruitment_chart.map((c) => ({
              label: c.label,
              count: c.value,
              percentage: 0,
            }))}
            title="Active Job Openings by Department"
          />
        </div>
      )}

      {/* ── Organization Recruitment Pipeline Status ── */}
      {data.pipeline_summary_chart && (
        <div>
          <StatusBreakdownChart
            data={data.pipeline_summary_chart}
            title="Organization-Wide Recruitment Pipeline Summary"
          />
        </div>
      )}
    </div>
  );
}
