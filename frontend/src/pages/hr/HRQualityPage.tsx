import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Scale,
  RefreshCw,
  TrendingUp,
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  Search,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Award,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  Layers,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Info,
} from "lucide-react";

import { hrApi } from "../../api/hrOversight";
import type { HRHiringQuality } from "../../api/hrOversight";
import { useToast } from "../../contexts/ToastContext";
import { formatRate, formatDateTime } from "./hrOversightFormat";

const DATE_RANGE_OPTIONS = [
  { label: "All Time", value: null },
  { label: "Last 90 Days", value: 90 },
  { label: "Last 30 Days", value: 30 },
  { label: "Last 7 Days", value: 7 },
];

export function HRQualityPage() {
  const { addToast } = useToast();

  const [data, setData] = useState<HRHiringQuality | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedDays, setSelectedDays] = useState<number | null>(null);

  // Table filter & search state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(0);
  const pageSize = 10;

  const loadData = (days: number | null, isRefresh = false) => {
    if (isRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setLoadFailed(false);

    hrApi
      .getHiringQuality(days)
      .then((result) => {
        setData(result);
      })
      .catch((err) => {
        console.error("Failed to load hiring quality:", err);
        setLoadFailed(true);
        addToast("Failed to load hiring quality data", "error");
      })
      .finally(() => {
        setLoading(false);
        setIsRefreshing(false);
      });
  };

  useEffect(() => {
    loadData(selectedDays);
  }, [selectedDays]);

  const handleDateRangeChange = (days: number | null) => {
    setSelectedDays(days);
    setCurrentPage(0);
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in text-slate-900 dark:text-slate-100 pb-16">
        <div className="space-y-2">
          <div className="h-8 w-64 bg-slate-200 dark:bg-[#122441] rounded-lg animate-pulse" />
          <div className="h-4 w-96 bg-slate-200 dark:bg-[#122441] rounded animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 bg-slate-200 dark:bg-[#122441] rounded-2xl animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 bg-slate-200 dark:bg-[#122441] rounded-2xl animate-pulse" />
        <div className="h-64 bg-slate-200 dark:bg-[#122441] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (loadFailed || !data) {
    return (
      <div className="animate-fade-up py-16 text-center">
        <div className="p-6 max-w-md mx-auto bg-white dark:bg-[#0B1730] border border-rose-200 dark:border-rose-900/50 rounded-2xl shadow-xs space-y-4">
          <div className="h-12 w-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 mx-auto flex items-center justify-center">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Failed to load hiring quality
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unable to connect to the hiring quality analytics service. Please verify your connection or permissions.
          </p>
          <button
            onClick={() => loadData(selectedDays, true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  const { coverage, counts, conversions, trends, previous_period, fairness_summary, fairness_alerts } = data;
  const applications = data.applications || [];

  const totalApps = coverage.total_applications || 0;
  const screenedCount = coverage.screened_count ?? counts?.screened_count ?? 0;
  const interviewCount = coverage.interview_count ?? counts?.interview_count ?? 0;
  const decisionCount = coverage.decision_count ?? counts?.decision_count ?? 0;
  const hiredCount = coverage.hired_count ?? counts?.hired_count ?? 0;
  const uniqueCandidates = coverage.unique_candidates_count ?? counts?.unique_candidates ?? totalApps;

  // Screening States Calculation
  const screeningStatesMap = coverage.screening_by_status || {};
  const screeningEntries = Object.entries(screeningStatesMap);
  const totalScreeningEntries = screeningEntries.reduce((sum, [, count]) => sum + count, 0);

  // Filter Detailed Records
  const filteredApplications = applications.filter((app) => {
    const matchesSearch =
      searchQuery.trim() === "" ||
      app.candidate_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.candidate_email && app.candidate_email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      app.job_title.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === "screened") return app.screening_status === "completed";
    if (statusFilter === "interviewed") return ["interviewed", "interview_scheduled", "selected", "offered", "hired"].includes(app.status);
    if (statusFilter === "decided") return ["selected", "rejected", "offered", "hired"].includes(app.status);
    if (statusFilter === "hired") return app.status === "hired";

    return true;
  });

  const totalPages = Math.ceil(filteredApplications.length / pageSize);
  const paginatedApplications = filteredApplications.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize
  );

  return (
    <div className="space-y-6 animate-fade-up text-slate-900 dark:text-slate-100 pb-16">
      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 1. PAGE HEADER & FILTER CONTROLS                                  */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shadow-xs">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Hiring Quality
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Understand the quality, consistency, and effectiveness of your organization's recruitment decisions.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Range Selector */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#0B1730] p-1 border border-slate-200 dark:border-[#203858]">
            {DATE_RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                onClick={() => handleDateRangeChange(opt.value)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  selectedDays === opt.value
                    ? "bg-white dark:bg-[#122441] text-blue-600 dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Refresh Button */}
          <button
            onClick={() => loadData(selectedDays, true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1730] hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] rounded-xl transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
            title="Refresh analytics data"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-blue-500 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          {/* Back to Overview */}
          <Link
            to="/hr/oversight"
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1730] hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] rounded-xl transition-colors shadow-xs"
          >
            Back to Overview
          </Link>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 2. SCOPE AND DATA CONFIDENCE BANNER                               */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50/50 dark:from-[#0E2246] dark:to-[#0B1730] border border-blue-200/80 dark:border-[#204B7D] text-xs">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-semibold text-blue-900 dark:text-[#BFDBFE]">
            Scope: {data.is_platform_scope ? "Platform-wide (all organizations)" : "Your organizations"} ·{" "}
            <strong className="font-bold">{totalApps}</strong> application{totalApps === 1 ? "" : "s"} in reporting scope
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-white/80 dark:bg-[#122441] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 font-semibold text-[11px]">
            {uniqueCandidates} Unique Candidate{uniqueCandidates === 1 ? "" : "s"}
          </span>
          {selectedDays && (
            <span className="px-2.5 py-1 rounded-full bg-blue-600 text-white font-medium text-[11px]">
              Last {selectedDays} Days
            </span>
          )}
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 3. FOUR HIRING PIPELINE KPI CARDS                                  */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Screened (Blue) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs relative overflow-hidden transition-all hover:border-blue-300 dark:hover:border-blue-500/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Screened
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-500/20">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {formatRate(coverage.screening_rate)}
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {screenedCount} of {totalApps}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Applications with completed technical & resume AI screening.
          </p>
          {previous_period?.has_data && previous_period.screening_delta != null && (
            <div className="mt-2.5 flex items-center gap-1 text-[11px]">
              {previous_period.screening_delta >= 0 ? (
                <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ArrowUpRight className="h-3 w-3" />+{previous_period.screening_delta}%
                </span>
              ) : (
                <span className="flex items-center text-rose-600 dark:text-rose-400 font-semibold">
                  <ArrowDownRight className="h-3 w-3" />{previous_period.screening_delta}%
                </span>
              )}
              <span className="text-slate-400">vs prev period</span>
            </div>
          )}
        </div>

        {/* Card 2: Reached Interview (Purple) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs relative overflow-hidden transition-all hover:border-purple-300 dark:hover:border-purple-500/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
              Reached Interview
            </span>
            <div className="h-8 w-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-500/20">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {formatRate(coverage.interview_rate)}
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {interviewCount} of {totalApps}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Candidates advanced to live recruiter or HR interview rounds.
          </p>
          {previous_period?.has_data && previous_period.interview_delta != null && (
            <div className="mt-2.5 flex items-center gap-1 text-[11px]">
              {previous_period.interview_delta >= 0 ? (
                <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ArrowUpRight className="h-3 w-3" />+{previous_period.interview_delta}%
                </span>
              ) : (
                <span className="flex items-center text-rose-600 dark:text-rose-400 font-semibold">
                  <ArrowDownRight className="h-3 w-3" />{previous_period.interview_delta}%
                </span>
              )}
              <span className="text-slate-400">vs prev period</span>
            </div>
          )}
        </div>

        {/* Card 3: Decided (Teal/Emerald) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs relative overflow-hidden transition-all hover:border-teal-300 dark:hover:border-teal-500/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Decided
            </span>
            <div className="h-8 w-8 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center border border-teal-500/20">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {formatRate(coverage.decision_rate)}
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {decisionCount} of {totalApps}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Applications with formal selection or rejection decisions logged.
          </p>
          {previous_period?.has_data && previous_period.decision_delta != null && (
            <div className="mt-2.5 flex items-center gap-1 text-[11px]">
              {previous_period.decision_delta >= 0 ? (
                <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ArrowUpRight className="h-3 w-3" />+{previous_period.decision_delta}%
                </span>
              ) : (
                <span className="flex items-center text-rose-600 dark:text-rose-400 font-semibold">
                  <ArrowDownRight className="h-3 w-3" />{previous_period.decision_delta}%
                </span>
              )}
              <span className="text-slate-400">vs prev period</span>
            </div>
          )}
        </div>

        {/* Card 4: Hired (Amber) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs relative overflow-hidden transition-all hover:border-amber-300 dark:hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Hired
            </span>
            <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {formatRate(coverage.hire_rate)}
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {hiredCount} of {totalApps}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Candidates who accepted offers and successfully completed onboarding.
          </p>
          {previous_period?.has_data && previous_period.hire_delta != null && (
            <div className="mt-2.5 flex items-center gap-1 text-[11px]">
              {previous_period.hire_delta >= 0 ? (
                <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ArrowUpRight className="h-3 w-3" />+{previous_period.hire_delta}%
                </span>
              ) : (
                <span className="flex items-center text-rose-600 dark:text-rose-400 font-semibold">
                  <ArrowDownRight className="h-3 w-3" />{previous_period.hire_delta}%
                </span>
              )}
              <span className="text-slate-400">vs prev period</span>
            </div>
          )}
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 4. PIPELINE COVERAGE & CONVERSION FUNNEL                          */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-[#203858] pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-500" />
              Pipeline Coverage & Conversion Funnel
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Stage progression and candidate retention across each verified hiring milestone.
            </p>
          </div>
          <Link
            to="/hr/pipeline"
            className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
          >
            <span>Recruitment Pipeline</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {totalApps === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            There are no applications in your scope, so conversion rates cannot be calculated.
          </p>
        ) : (
          <div className="space-y-6">
            {/* Visual Funnel Progression Bars */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {/* Funnel Step 1: Screened */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">1. Screening</span>
                  <span className="font-extrabold text-blue-600 dark:text-blue-400">
                    {formatRate(coverage.screening_rate)}
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-[#122441] h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (coverage.screening_rate || 0) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Count: {screenedCount}</span>
                  <span>Yield: {conversions?.applied_to_screened_pct ?? 100}%</span>
                </div>
              </div>

              {/* Funnel Step 2: Interviews */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">2. Interviews</span>
                  <span className="font-extrabold text-purple-600 dark:text-purple-400">
                    {formatRate(coverage.interview_rate)}
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-[#122441] h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-purple-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (coverage.interview_rate || 0) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Count: {interviewCount}</span>
                  <span>Conv: {conversions?.screened_to_interview_pct ?? (screenedCount ? Math.round(interviewCount / screenedCount * 100) : 0)}%</span>
                </div>
              </div>

              {/* Funnel Step 3: Decided */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">3. Decided</span>
                  <span className="font-extrabold text-teal-600 dark:text-teal-400">
                    {formatRate(coverage.decision_rate)}
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-[#122441] h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-teal-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (coverage.decision_rate || 0) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Count: {decisionCount}</span>
                  <span>Conv: {conversions?.interview_to_decision_pct ?? (interviewCount ? Math.round(decisionCount / interviewCount * 100) : 0)}%</span>
                </div>
              </div>

              {/* Funnel Step 4: Hired */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">4. Hired</span>
                  <span className="font-extrabold text-amber-600 dark:text-amber-400">
                    {formatRate(coverage.hire_rate)}
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-[#122441] h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (coverage.hire_rate || 0) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Count: {hiredCount}</span>
                  <span>Conv: {conversions?.decision_to_hired_pct ?? (decisionCount ? Math.round(hiredCount / decisionCount * 100) : 0)}%</span>
                </div>
              </div>
            </div>

            {/* Stage-to-Stage Summary Note */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] flex items-center justify-between flex-wrap gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-400">
                End-to-End Funnel Yield:{" "}
                <strong className="text-slate-900 dark:text-white font-bold">
                  {conversions?.overall_conversion_pct ?? (totalApps ? Math.round(hiredCount / totalApps * 100) : 0)}%
                </strong>{" "}
                of initial applicants reached final hire.
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Rates derived from recorded application state changes, never inferred from AI scores.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 5. SCREENING COVERAGE BY STATE & QUALITY TRENDS                   */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 5A: Screening Coverage by State */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Screening Coverage by State
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Breakdown of automated NLP and skills screening execution statuses.
            </p>
          </div>

          {screeningEntries.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No screening states recorded.</p>
          ) : (
            <div className="space-y-4">
              {/* Distribution Bar */}
              <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#071226] border border-slate-200 dark:border-[#203858]">
                {screeningEntries.map(([state, count]) => {
                  const pct = totalScreeningEntries > 0 ? (count / totalScreeningEntries) * 100 : 0;
                  const colorClass =
                    state === "completed"
                      ? "bg-emerald-500"
                      : state === "pending"
                      ? "bg-amber-500"
                      : state === "processing"
                      ? "bg-blue-500"
                      : state === "failed"
                      ? "bg-rose-500"
                      : "bg-slate-400";
                  return (
                    <div
                      key={state}
                      title={`${state}: ${count} (${pct.toFixed(0)}%)`}
                      className={`${colorClass} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  );
                })}
              </div>

              {/* State Chips and Explanations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {screeningEntries.map(([state, count]) => {
                  const pct = totalScreeningEntries > 0 ? Math.round((count / totalScreeningEntries) * 100) : 0;
                  return (
                    <div
                      key={state}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              state === "completed"
                                ? "bg-emerald-500"
                                : state === "pending"
                                ? "bg-amber-500"
                                : state === "processing"
                                ? "bg-blue-500"
                                : state === "failed"
                                ? "bg-rose-500"
                                : "bg-slate-400"
                            }`}
                          />
                          <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 capitalize">
                            {state.replace(/_/g, " ")}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 mt-0.5 block">
                          {state === "completed"
                            ? "Parsed and scored against job requirements"
                            : state === "pending"
                            ? "Awaiting screening queue dispatch"
                            : state === "processing"
                            ? "Actively parsing resume & skills"
                            : state === "failed"
                            ? "Document unreadable or invalid format"
                            : "Not yet processed"}
                        </span>
                      </div>
                      <div className="text-right pl-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {count}
                        </span>
                        <span className="text-[10px] text-slate-400 block">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Section 5B: Quality Trends & Telemetry */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-500" />
                Hiring Quality Trends
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Progression of applications, screening, and hires across recording cycles.
              </p>
            </div>
          </div>

          {trends && trends.length > 0 ? (
            <div className="space-y-3">
              <div className="space-y-2">
                {trends.map((pt) => (
                  <div
                    key={pt.date}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-800 dark:text-slate-200">{pt.date}</span>
                      <span className="text-blue-600 dark:text-blue-400 font-bold">
                        {pt.total_applications} Apps
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Screened: <strong className="text-slate-700 dark:text-slate-300">{pt.screened}</strong></span>
                      <span>•</span>
                      <span>Interviews: <strong className="text-slate-700 dark:text-slate-300">{pt.interviewed}</strong></span>
                      <span>•</span>
                      <span>Decisions: <strong className="text-slate-700 dark:text-slate-300">{pt.decided}</strong></span>
                      <span>•</span>
                      <span>Hired: <strong className="text-emerald-600 dark:text-emerald-400">{pt.hired}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 text-center pt-1">
                Grounded in database timestamps. No artificial trend lines or fabricated history.
              </p>
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 space-y-2">
              <BarChart3 className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-xs">No multi-cycle historical trend data recorded yet.</p>
              <p className="text-[11px] text-slate-400">Trends populate automatically as candidate recruitment events occur.</p>
            </div>
          )}
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 6. KEY HIRING INSIGHTS                                            */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Key Hiring Quality Insights
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Automated operational observations derived from your organization's live data.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Insight 1: Screening */}
          <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 space-y-1.5">
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400 font-bold text-xs">
              <CheckCircle2 className="h-4 w-4" />
              <span>Screening Coverage</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {coverage.screening_rate === 1
                ? "100% automated screening coverage achieved across all candidates in scope."
                : `${formatRate(coverage.screening_rate)} of applications have completed automated resume screening.`}
            </p>
          </div>

          {/* Insight 2: Interview Progression */}
          <div className="p-4 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-900/40 space-y-1.5">
            <div className="flex items-center gap-2 text-purple-700 dark:text-purple-400 font-bold text-xs">
              <Users className="h-4 w-4" />
              <span>Interview Progression</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {interviewCount > 0
                ? `${interviewCount} candidates (${formatRate(coverage.interview_rate)}) progressed to live recruiter or HR interviews.`
                : "No candidates have been scheduled for live interviews in this reporting period."}
            </p>
          </div>

          {/* Insight 3: Decision Velocity */}
          <div className="p-4 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-900/40 space-y-1.5">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 font-bold text-xs">
              <Clock className="h-4 w-4" />
              <span>Decision Status</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {decisionCount} final decision{decisionCount === 1 ? "" : "s"} recorded.{" "}
              {totalApps - decisionCount > 0
                ? `${totalApps - decisionCount} applications are actively progressing in pipeline.`
                : "All active applications have resolved decisions."}
            </p>
          </div>

          {/* Insight 4: Final Yield */}
          <div className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-xs">
              <Award className="h-4 w-4" />
              <span>Hiring Conversion</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {hiredCount > 0
                ? `${hiredCount} candidate${hiredCount === 1 ? "" : "s"} successfully placed, delivering a ${formatRate(coverage.hire_rate)} overall funnel yield.`
                : "No candidates have finalized accepted offers in this cycle."}
            </p>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 7. FAIRNESS & ETHICAL OVERSIGHT REVIEW                            */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#203858] pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="h-4 w-4 text-indigo-500" />
              Fairness & Ethical Review
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live disparate impact analysis powered by the platform's core algorithmic fairness engine.
            </p>
          </div>
          <Link
            to="/hr/fairness"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors shadow-xs"
          >
            <span>Open Fairness & Ethics</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Fairness Engine Status Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Status Box */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Selection Parity Status
            </span>
            <div className="flex items-center gap-2 mt-1">
              {fairness_summary?.status === "verified" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified Parity
                </span>
              ) : fairness_summary?.status === "alert" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Review Recommended
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                  <Info className="h-3.5 w-3.5" />
                  No Active Alert Detected
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {fairness_summary?.detail || "No disparate impact alerts detected in current application cohort."}
            </p>
          </div>

          {/* Metric Box */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Disparate Impact Ratio
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {fairness_summary?.disparate_impact_ratio != null
                  ? fairness_summary.disparate_impact_ratio.toFixed(2)
                  : "—"}
              </span>
              <span className="text-xs text-slate-500">
                Floor: {data.fairness_gap_threshold.toFixed(2)} (4/5ths Rule)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              EEOC standard: A selection rate for any group below 80% (0.80) of the highest rate suggests review.
            </p>
          </div>

          {/* Educational Note */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Audit Transparency
            </span>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              A reading below 0.80 triggers a request for human review, not proof of discrimination. Demographics are strictly protected and never exposed to hiring evaluators.
            </p>
          </div>
        </div>

        {/* Active Alerts List */}
        {fairness_alerts.length > 0 && (
          <div className="space-y-3 pt-2">
            <span className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              Active Fairness Review Alerts ({fairness_alerts.length})
            </span>
            {fairness_alerts.map((alert) => (
              <div
                key={`${alert.metric}-${alert.job_id ?? "org"}`}
                className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold text-rose-900 dark:text-rose-200">
                    {alert.metric.replace(/_/g, " ").toUpperCase()}: {alert.observed_value.toFixed(2)} is below the {alert.threshold_value} threshold
                  </p>
                  {alert.detail && <p className="text-rose-700 dark:text-rose-300 mt-0.5">{alert.detail}</p>}
                </div>
                {alert.job_id && (
                  <Link
                    to={`/hr/jobs/${alert.job_id}/applications`}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold self-start sm:self-auto cursor-pointer"
                  >
                    View Job Applications
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 8. DETAILED HIRING QUALITY RECORDS TABLE                          */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-[#203858] pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-blue-500" />
              Detailed Application Records
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect application screening, interview progression, and hiring statuses within this scope.
            </p>
          </div>

          {/* Filter Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Box */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(0);
                }}
                placeholder="Search candidate, job, email..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 w-56"
              />
            </div>

            {/* Stage Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(0);
              }}
              className="px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">All Stages</option>
              <option value="screened">Screened Only</option>
              <option value="interviewed">Reached Interview</option>
              <option value="decided">Decided Only</option>
              <option value="hired">Hired Only</option>
            </select>
          </div>
        </div>

        {/* Applications Table */}
        {filteredApplications.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-2">
            <Users className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-semibold">No applications match your filter criteria.</p>
            <p className="text-[11px] text-slate-400">Try adjusting your search query or stage filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#071226] text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-[#203858] uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Applied Role</th>
                  <th className="py-3 px-4">Application Date</th>
                  <th className="py-3 px-4">Screening Status</th>
                  <th className="py-3 px-4">Interview Status</th>
                  <th className="py-3 px-4">Decision</th>
                  <th className="py-3 px-4">Hiring Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182944]">
                {paginatedApplications.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-[#0D1E3A]/60 transition-colors"
                  >
                    {/* Candidate */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {app.candidate_avatar_url ? (
                          <img
                            src={app.candidate_avatar_url}
                            alt={app.candidate_name}
                            className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-[#203858]"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 font-bold flex items-center justify-center text-[11px]">
                            {app.candidate_name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                        )}
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {app.candidate_name}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {app.candidate_email || "No email"}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Job Role */}
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                        {app.job_title}
                      </span>
                      <span className="text-[10px] text-slate-400">{app.company}</span>
                    </td>

                    {/* Applied Date */}
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                      {formatDateTime(app.applied_at)}
                    </td>

                    {/* Screening Status */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                            app.screening_status === "completed"
                              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                              : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                          }`}
                        >
                          {app.screening_status.replace(/_/g, " ")}
                        </span>
                        {app.screening_score != null && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            {Math.round(app.screening_score)}%
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Interview Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          app.interview_status === "Completed"
                            ? "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60"
                            : app.interview_status === "Scheduled"
                            ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {app.interview_status}
                      </span>
                    </td>

                    {/* Decision Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          app.decision_status === "Selected"
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                            : app.decision_status === "Rejected"
                            ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {app.decision_status}
                      </span>
                    </td>

                    {/* Hiring Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          app.hiring_status === "Hired"
                            ? "bg-emerald-500 text-white font-bold"
                            : app.hiring_status === "Offer Extended"
                            ? "bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {app.hiring_status}
                      </span>
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        to={`/hr/applications/${app.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#122441] dark:hover:bg-[#1A3158] border border-slate-200 dark:border-[#203858] text-slate-800 dark:text-slate-200 transition-colors shadow-xs"
                        title="View Full Application Timeline"
                      >
                        <span>Details</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-[#203858] pt-4 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Showing page {currentPage + 1} of {totalPages} ({filteredApplications.length} records)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                disabled={currentPage === 0}
                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#203858] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-[#122441] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                disabled={currentPage >= totalPages - 1}
                onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#203858] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-[#122441] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default HRQualityPage;
