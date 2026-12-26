import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  Send,
  Sparkles,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import { KPICard } from "../../components/analytics/KPICard";
import { ChartCard } from "../../components/analytics/ChartCard";
import { DistributionBar } from "../../components/analytics/DistributionBar";
import { StatusBreakdownChart } from "../../components/analytics/StatusBreakdownChart";
import type { RecruiterAnalytics } from "../../types/analytics";

export function RecruiterAnalytics() {
  const [data, setData] = useState<RecruiterAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<"30d" | "90d" | "all">("30d");

  const loadData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getRecruiterAnalytics()
      .then(setData)
      .catch((err) => {
        console.error("Recruiter analytics error:", err);
        setError("Failed to load recruiter analytics. Please try again.");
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
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <div key={i} className="skeleton h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="skeleton h-72 w-full" />
          <div className="skeleton h-72 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-6 text-center text-red-700 dark:text-red-400">
        <AlertCircle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error || "Unable to display analytics at this time."}</p>
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const activeJobs = data.active_jobs ?? 0;
  const totalApplicants = data.total_applicants ?? 0;
  const screened = data.candidates_screened ?? 0;
  const shortlisted = data.candidates_shortlisted ?? 0;
  const interviewsSched = data.interviews_scheduled ?? 0;
  const interviewsDone = data.interviews_completed ?? 0;
  const advancedToHR = data.candidates_advanced_to_hr ?? 0;
  const offersGen = data.offers_generated ?? 0;
  const offersAcc = data.offers_accepted ?? 0;
  const hired = data.candidates_hired ?? 0;
  const rejected = data.candidates_rejected ?? 0;
  const avgTimeToFill = data.avg_time_to_fill ?? 0;
  const conversionRate = data.hiring_conversion_rate ?? 0;

  // Funnel steps
  const funnelSteps = [
    { label: "Total Applicants", count: totalApplicants, color: "bg-blue-600" },
    { label: "Screened", count: screened, color: "bg-indigo-600" },
    { label: "Shortlisted", count: shortlisted, color: "bg-violet-600" },
    { label: "Interviews", count: interviewsDone, color: "bg-amber-600" },
    { label: "Advanced to HR", count: advancedToHR, color: "bg-teal-600" },
    { label: "Offers Sent", count: offersGen, color: "bg-sky-600" },
    { label: "Hired", count: hired, color: "bg-emerald-600" },
  ];
  const maxFunnel = Math.max(totalApplicants, 1);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-800/40">
              <Briefcase className="h-5 w-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Recruitment Analytics
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Real-time pipeline progression, applicant funnel, and hiring performance derived from your organization's database records.
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {/* Time Range Filter */}
          <div className="flex rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-0.5 shadow-xs">
            {(["30d", "90d", "all"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setTimeRange(r)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  timeRange === r
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-[#A9B9D0] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {r === "30d" ? "30 Days" : r === "90d" ? "90 Days" : "All Time"}
              </button>
            ))}
          </div>

          <button
            onClick={loadData}
            title="Refresh metrics from database"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#122441] transition-all shadow-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>

          <Link
            to="/recruiter/insights"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Recruiter Insights
          </Link>
        </div>
      </div>

      {/* ── 10 Real Metric KPI Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
        <KPICard label="Active Jobs" value={activeJobs} color="blue" />
        <KPICard label="Total Applicants" value={totalApplicants} color="primary" />
        <KPICard label="Screened" value={screened} color="purple" />
        <KPICard label="Shortlisted" value={shortlisted} color="primary" />
        <KPICard label="Interviews Done" value={interviewsDone} unit={`/${interviewsSched}`} color="yellow" />
        <KPICard label="Advanced to HR" value={advancedToHR} color="purple" />
        <KPICard label="Offers Generated" value={offersGen} color="blue" />
        <KPICard label="Offers Accepted" value={offersAcc} color="green" />
        <KPICard label="Total Hired" value={hired} color="green" />
        <KPICard label="Candidates Rejected" value={rejected} color="red" />
      </div>

      {/* ── Secondary Summary Row: Velocity & Conversion ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Avg Time to Fill</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{avgTimeToFill} <span className="text-xs font-normal text-slate-400">days</span></p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">Application to offer acceptance</p>
          </div>
          <span className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
            <Clock className="h-6 w-6" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Overall Conversion Rate</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{conversionRate}%</p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">Applicants hired ratio</p>
          </div>
          <span className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Offer Acceptance Rate</p>
            <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-0.5">
              {offersGen > 0 ? `${Math.round((offersAcc / offersGen) * 100)}%` : "0%"}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">{offersAcc} of {offersGen} offers accepted</p>
          </div>
          <span className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Send className="h-6 w-6" />
          </span>
        </div>
      </div>

      {/* ── Hiring Funnel Visualizer ── */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-[#203858]/60">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-500" />
              Recruitment Pipeline Funnel
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">
              Live progression of applicants through screening, evaluation, interview, offer, and hire stages.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-[#A9B9D0]">
            Total Pool: {totalApplicants}
          </span>
        </div>

        <div className="mt-6 space-y-4">
          {funnelSteps.map((step, idx) => {
            const pctOfTotal = totalApplicants > 0 ? Math.round((step.count / maxFunnel) * 100) : 0;
            return (
              <div key={step.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <span className="h-5 w-5 rounded-full bg-slate-100 dark:bg-[#122441] text-slate-600 dark:text-[#A9B9D0] flex items-center justify-center text-[10px] font-bold">
                      {idx + 1}
                    </span>
                    {step.label}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-900 dark:text-white">{step.count} candidates</span>
                    <span className="text-slate-400 dark:text-[#A9B9D0] w-12 text-right">{pctOfTotal}%</span>
                  </div>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${step.color} transition-all duration-700`}
                    style={{ width: `${Math.max(pctOfTotal, step.count > 0 ? 3 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Charts Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Applications Over Time */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
              Applicant Inflow Activity
            </h4>
            <span className="text-[11px] text-slate-400 dark:text-[#A9B9D0]">Recorded timeline</span>
          </div>
          <ChartCard data={data.applicants_trend} type="line" height={220} />
        </div>

        {/* Source Effectiveness */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
              Candidate Sourcing Channels
            </h4>
            <span className="text-[11px] text-slate-400 dark:text-[#A9B9D0]">Channel volume</span>
          </div>
          <DistributionBar data={data.source_effectiveness} title="Applications by Channel" />
        </div>
      </div>

      {/* ── Job-Wise Applicant Distribution & Status Breakdown ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Job-wise Applications */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-indigo-500" />
              Applications by Job Posting
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Live postings</span>
          </div>

          <div className="mt-4 space-y-3">
            {(!data.applications_by_job || data.applications_by_job.length === 0) ? (
              <div className="text-center py-8 text-xs text-slate-400 dark:text-[#A9B9D0]">
                No jobs with applicants recorded yet.
              </div>
            ) : (
              data.applications_by_job.map((job) => {
                const pct = totalApplicants > 0 ? Math.round((job.value / totalApplicants) * 100) : 0;
                return (
                  <div key={job.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[240px]">
                        {job.label}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {job.value} <span className="text-slate-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Application Status Distribution */}
        <div>
          <StatusBreakdownChart
            data={data.jobs_by_status || []}
            title="Candidate Status Distribution"
          />
        </div>
      </div>
    </div>
  );
}
