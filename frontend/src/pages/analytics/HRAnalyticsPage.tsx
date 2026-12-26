import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Building2,
  FolderCheck,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import { KPICard } from "../../components/analytics/KPICard";
import { ChartCard } from "../../components/analytics/ChartCard";
import { DistributionBar } from "../../components/analytics/DistributionBar";
import { StatusBreakdownChart } from "../../components/analytics/StatusBreakdownChart";
import type { HRAnalytics } from "../../types/analytics";

export function HRAnalyticsPage() {
  const [data, setData] = useState<HRAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getHRAnalytics()
      .then(setData)
      .catch((err) => {
        console.error("HR analytics error:", err);
        setError("Failed to load HR operations analytics. Please try again.");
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
        <AlertTriangle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error || "Unable to display HR analytics at this time."}</p>
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const awaitingHR = data.candidates_awaiting_hr_interview ?? 0;
  const interviewsSched = data.hr_interviews_scheduled ?? 0;
  const interviewsDone = data.hr_interviews_completed ?? 0;
  const hired = data.candidates_hired ?? 0;
  const rejected = data.candidates_rejected ?? 0;
  const offersGen = data.offers_generated ?? 0;
  const offersAcc = data.offers_accepted ?? 0;
  const offersPend = data.offers_pending ?? 0;
  const pendingDocs = data.pending_mandatory_documents ?? 0;
  const employeesCreated = data.employees_created ?? 0;
  const onboardingRate = data.onboarding_completion_rate ?? 0;
  const avgTurnaround = data.avg_hr_turnaround_days ?? 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 border border-teal-200/50 dark:border-teal-800/40">
              <Users className="h-5 w-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              HR Operations & Onboarding Analytics
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Real-time tracking of candidate transitions from recruiter recommendation to HR interviews, offer letters, document verification, and onboarding.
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
            to="/hr/insights"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            HR Insights
          </Link>
        </div>
      </div>

      {/* ── 10 Real Metric KPI Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
        <KPICard label="Awaiting HR Interview" value={awaitingHR} color="purple" />
        <KPICard label="HR Interviews Done" value={interviewsDone} unit={`/${interviewsSched}`} color="blue" />
        <KPICard label="Candidates Hired" value={hired} color="green" />
        <KPICard label="Candidates Rejected" value={rejected} color="red" />
        <KPICard label="Offers Generated" value={offersGen} color="blue" />
        <KPICard label="Offers Accepted" value={offersAcc} color="green" />
        <KPICard label="Offers Pending" value={offersPend} color="yellow" />
        <KPICard label="Pending Docs" value={pendingDocs} color="yellow" />
        <KPICard label="Employees Created" value={employeesCreated} color="primary" />
        <KPICard label="Onboarding Rate" value={`${onboardingRate}%`} color="green" />
      </div>

      {/* ── Secondary Summary Row: Turnaround & Acceptance ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Avg HR Turnaround</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{avgTurnaround} <span className="text-xs font-normal text-slate-400">days</span></p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">HR referral to decision</p>
          </div>
          <span className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
            <Clock className="h-6 w-6" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Offer Acceptance Rate</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {offersGen > 0 ? `${Math.round((offersAcc / offersGen) * 100)}%` : "0%"}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">{offersAcc} of {offersGen} offers accepted</p>
          </div>
          <span className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#A9B9D0]">Active Headcount</p>
            <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-0.5">{data.total_headcount}</p>
            <p className="text-[11px] text-slate-400 dark:text-[#A9B9D0] mt-0.5">Total onboarded staff</p>
          </div>
          <span className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Building2 className="h-6 w-6" />
          </span>
        </div>
      </div>

      {/* ── Document Verification Progress ── */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FolderCheck className="h-4 w-4 text-indigo-500" />
              Candidate Document Verification Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">
              Current compliance status across Government IDs, Address Proof, Degree Certificates & Relieving Letters.
            </p>
          </div>
          <Link
            to="/hr/documents"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Review Documents →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {(data.document_verification_progress || []).map((doc) => (
            <div
              key={doc.status}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40"
            >
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="font-semibold text-slate-800 dark:text-slate-100 capitalize">{doc.status}</span>
                <span className="font-bold text-slate-900 dark:text-white">{doc.count}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#122441] overflow-hidden mb-1.5">
                <div
                  className={`h-full rounded-full ${
                    doc.status === "verified"
                      ? "bg-emerald-500"
                      : doc.status === "pending"
                      ? "bg-amber-500"
                      : doc.status === "rejected"
                      ? "bg-red-500"
                      : "bg-slate-400"
                  } transition-all duration-500`}
                  style={{ width: `${Math.min(doc.percentage, 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400 dark:text-[#A9B9D0]">{doc.percentage}% of total submissions</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Charts Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* HR Interview Outcomes */}
        {data.hr_interview_outcomes_chart && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
              HR Interview Outcomes
            </h4>
            <ChartCard data={data.hr_interview_outcomes_chart} type="bar" height={220} />
          </div>
        )}

        {/* Headcount / Onboarding Trend */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0]">
            Headcount Growth & Onboarding Trend
          </h4>
          <ChartCard data={data.headcount_trend} type="line" height={220} />
        </div>
      </div>

      {/* ── Department Distribution & Hiring Funnel ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DistributionBar data={data.department_distribution} title="Staff Headcount by Department" />
        <StatusBreakdownChart data={data.hiring_funnel} title="Recruitment-to-Hire Status Progression" />
      </div>
    </div>
  );
}
