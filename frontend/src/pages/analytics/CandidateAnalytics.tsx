import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  TrendingUp,
  Briefcase,
  Calendar,
  Award,
  FileCheck,
  Target,
  Sparkles,
  AlertCircle,
  HelpCircle,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import { KPICard } from "../../components/analytics/KPICard";
import { ChartCard } from "../../components/analytics/ChartCard";
import { DistributionBar } from "../../components/analytics/DistributionBar";
import { StatusBreakdownChart } from "../../components/analytics/StatusBreakdownChart";
import type { CandidatePerformance } from "../../types/analytics";

export function CandidateAnalytics() {
  const [data, setData] = useState<CandidatePerformance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<"30d" | "90d" | "all">("30d");

  useEffect(() => {
    analyticsApi
      .getCandidatePerformance()
      .then(setData)
      .catch((err) => {
        console.error("Candidate analytics error:", err);
        setError("Failed to load your performance analytics. Please try again.");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-10 w-72" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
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

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-6 text-center text-red-700 dark:text-red-400">
        <AlertCircle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const hasApplications = data.application_count > 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-blue-100 dark:bg-blue-950/70 p-2 text-blue-600 dark:text-blue-400">
              <TrendingUp className="h-5 w-5" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
              Candidate Performance Analytics
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A9B9D0]">
            Track your verified job application pipeline, technical assessments, and evaluation metrics in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#122441] p-1 border border-slate-200 dark:border-[#203858] text-xs font-medium">
            <button
              onClick={() => setTimeRange("30d")}
              className={`px-3 py-1 rounded-lg transition-colors ${
                timeRange === "30d"
                  ? "bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs font-semibold"
                  : "text-slate-600 dark:text-[#A9B9D0] hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              30 Days
            </button>
            <button
              onClick={() => setTimeRange("90d")}
              className={`px-3 py-1 rounded-lg transition-colors ${
                timeRange === "90d"
                  ? "bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs font-semibold"
                  : "text-slate-600 dark:text-[#A9B9D0] hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              90 Days
            </button>
            <button
              onClick={() => setTimeRange("all")}
              className={`px-3 py-1 rounded-lg transition-colors ${
                timeRange === "all"
                  ? "bg-white dark:bg-[#2563EB] text-slate-900 dark:text-white shadow-xs font-semibold"
                  : "text-slate-600 dark:text-[#A9B9D0] hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              All Time
            </button>
          </div>

          <Link
            to="/candidate/insights"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-xs transition-all"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Insights & Recommendations →</span>
          </Link>
        </div>
      </div>

      {/* ── 8 Core Metric Cards ── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          label="Total Applications"
          value={data.application_count}
          unit="submitted"
          color="primary"
        />
        <KPICard
          label="Under Review"
          value={data.applications_under_review ?? 0}
          unit="in progress"
          color="yellow"
        />
        <KPICard
          label="Shortlisted"
          value={data.applications_shortlisted ?? 0}
          unit="selected"
          color="green"
        />
        <KPICard
          label="Interviews"
          value={`${data.interviews_completed ?? 0} Done`}
          unit={data.interviews_upcoming ? `${data.interviews_upcoming} upcoming` : "completed"}
          color="blue"
        />
        <KPICard
          label="Assessments"
          value={`${data.assessments_completed ?? 0} Passed`}
          unit={data.assessments_pending ? `${data.assessments_pending} pending` : "submitted"}
          color="purple"
        />
        <KPICard
          label="Job Offers"
          value={data.offers_received ?? 0}
          unit={`${data.offers_accepted ?? 0} accepted`}
          color="green"
        />
        <KPICard
          label="Avg Skill Match"
          value={data.skill_match_pct > 0 ? `${data.skill_match_pct}%` : "0%"}
          unit="compatibility"
          color="primary"
        />
        <KPICard
          label="Overall Score"
          value={data.overall_score > 0 ? `${data.overall_score}%` : "0%"}
          unit={data.rank_percentile > 0 ? `P${data.rank_percentile.toFixed(0)}` : "unranked"}
          color="purple"
        />
      </div>

      {!hasApplications && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#203858] bg-slate-50/60 dark:bg-[#0D1B33]/60 p-8 text-center">
          <Briefcase className="mx-auto h-10 w-10 text-slate-400 dark:text-[#A9B9D0] mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No Job Applications Recorded Yet
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#A9B9D0] max-w-md mx-auto">
            Apply to active requisitions on the job board to begin recording application progression, skill benchmarks, and interview scores.
          </p>
          <Link
            to="/jobs"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            Explore Active Jobs
          </Link>
        </div>
      )}

      {/* ── Charts Row 1: Application Activity & Status Distribution ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h4 className="section-title text-sm font-semibold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400">
                <Calendar className="h-4 w-4" />
              </span>
              Application Activity Timeline
            </h4>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Activity Trend</span>
          </div>
          <ChartCard data={data.score_trend} type="line" height={220} />
        </div>

        <div className="card p-5">
          <StatusBreakdownChart
            data={data.applications_by_status}
            title="Application Status Distribution"
          />
        </div>
      </div>

      {/* ── Charts Row 2: Assessment Performance & Skill Readiness ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h4 className="section-title text-sm font-semibold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400">
                <Award className="h-4 w-4" />
              </span>
              Assessment Evaluation Scores
            </h4>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {data.assessment_completion_rate}% Completion Rate
            </span>
          </div>
          {data.assessment_performance_chart ? (
            <ChartCard data={data.assessment_performance_chart} type="bar" height={220} />
          ) : (
            <div className="flex h-52 items-center justify-center text-sm text-slate-400 dark:text-[#A9B9D0]">
              No assessment scores recorded yet.
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h4 className="section-title text-sm font-semibold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400">
                <Target className="h-4 w-4" />
              </span>
              Skill Match & Readiness Breakdown
            </h4>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Requisition Fit</span>
          </div>
          {data.skill_readiness_chart ? (
            <ChartCard data={data.skill_readiness_chart} type="bar" height={220} />
          ) : (
            <div className="flex h-52 items-center justify-center text-sm text-slate-400 dark:text-[#A9B9D0]">
              Skill readiness analysis will appear once candidate profile is screened.
            </div>
          )}
        </div>
      </div>

      {/* ── Skills & Missing Skills Detail Row ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h4 className="section-title mb-4 flex items-center gap-2 text-sm font-semibold">
            <span className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400">
              <FileCheck className="h-4 w-4" />
            </span>
            Top Verified / Matched Skills
          </h4>
          {data.strongest_skills.length > 0 ? (
            <DistributionBar data={data.strongest_skills} title="Core Skills Match" />
          ) : (
            <div className="py-8 text-center text-sm text-slate-400 dark:text-[#A9B9D0]">
              Apply to jobs matching your profile to populate verified skill proficiencies.
            </div>
          )}
        </div>

        <div className="card p-5">
          <h4 className="section-title mb-4 flex items-center gap-2 text-sm font-semibold">
            <span className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400">
              <HelpCircle className="h-4 w-4" />
            </span>
            Frequently Missing Skills across Requisitions
          </h4>
          {data.frequently_missing_skills && data.frequently_missing_skills.length > 0 ? (
            <DistributionBar data={data.frequently_missing_skills} title="Targeted Gap Areas" />
          ) : (
            <div className="py-8 text-center text-sm text-slate-400 dark:text-[#A9B9D0]">
              No recurring skill gaps detected in your active applications.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}