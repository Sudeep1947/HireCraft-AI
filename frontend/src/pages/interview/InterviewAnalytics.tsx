import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Filter,
  Lightbulb,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";

import { interviewApi } from "../../api/interview";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { getServerErrorMessage } from "../../utils/error";
import type {
  InterviewAnalytics,
  InterviewRecordItem,
} from "../../types/interview";

export function InterviewAnalyticsPage() {
  const [analytics, setAnalytics] = useState<InterviewAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Filters state
  const [timeRange, setTimeRange] = useState("all");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedInterviewerId, setSelectedInterviewerId] = useState("");

  // Search, sorting & pagination for detailed table
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<"date" | "score" | "name">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Detail Modal state
  const [selectedRecord, setSelectedRecord] = useState<InterviewRecordItem | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const params: Record<string, string | undefined> = {};
        if (timeRange && timeRange !== "all") params.time_range = timeRange;
        if (selectedJobId) params.job_id = selectedJobId;
        if (selectedStatus && selectedStatus !== "all") params.status = selectedStatus;
        if (selectedInterviewerId) params.interviewer_id = selectedInterviewerId;

        const result = await interviewApi.getAnalytics(
          Object.keys(params).length > 0 ? params : undefined,
        );
        setAnalytics(result);
      } catch (err) {
        setError(getServerErrorMessage(err, "Failed to load analytics"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [timeRange, selectedJobId, selectedStatus, selectedInterviewerId],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Export filtered CSV
  const handleExportCsv = async () => {
    try {
      const params: Record<string, string | undefined> = {};
      if (timeRange && timeRange !== "all") params.time_range = timeRange;
      if (selectedJobId) params.job_id = selectedJobId;
      if (selectedStatus && selectedStatus !== "all") params.status = selectedStatus;
      if (selectedInterviewerId) params.interviewer_id = selectedInterviewerId;

      const blob = await interviewApi.exportAnalyticsCsv(params);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `interview_analytics_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      // Fallback: generate CSV client side from current records
      if (!analytics?.interview_records) return;
      const headers = [
        "Candidate Name",
        "Candidate Email",
        "Job Position",
        "Type",
        "Status",
        "Scheduled Date",
        "Interviewer",
        "Overall Score",
        "Recommendation",
      ];
      const rows = analytics.interview_records.map((r) => [
        `"${r.candidate_name}"`,
        `"${r.candidate_email || ""}"`,
        `"${r.job_title}"`,
        `"${r.interview_type}"`,
        `"${r.status}"`,
        `"${r.scheduled_at || ""}"`,
        `"${r.interviewer_name}"`,
        r.overall_score ?? "N/A",
        `"${r.recommendation}"`,
      ]);
      const csvContent = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `interview_analytics_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Filter & sort records for table
  const filteredRecords = useMemo(() => {
    if (!analytics?.interview_records) return [];
    let list = [...analytics.interview_records];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.candidate_name.toLowerCase().includes(q) ||
          r.job_title.toLowerCase().includes(q) ||
          (r.candidate_email && r.candidate_email.toLowerCase().includes(q)) ||
          r.interviewer_name.toLowerCase().includes(q),
      );
    }

    list.sort((a, b) => {
      if (sortField === "date") {
        const da = a.scheduled_at || a.completed_at || "";
        const db = b.scheduled_at || b.completed_at || "";
        return sortOrder === "desc" ? db.localeCompare(da) : da.localeCompare(db);
      } else if (sortField === "score") {
        const sa = a.overall_score ?? -1;
        const sb = b.overall_score ?? -1;
        return sortOrder === "desc" ? sb - sa : sa - sb;
      } else {
        return sortOrder === "desc"
          ? b.candidate_name.localeCompare(a.candidate_name)
          : a.candidate_name.localeCompare(b.candidate_name);
      }
    });

    return list;
  }, [analytics?.interview_records, searchQuery, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredRecords.length / itemsPerPage) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRecords.slice(start, start + itemsPerPage);
  }, [filteredRecords, currentPage]);

  const header = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Interview Analytics</h1>
        <p className="mt-1 text-sm text-gray-500">
          Comprehensive insights into interview performance, candidate evaluations and recruitment outcomes.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50"
          title="Refresh analytics data"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-primary-600" : ""}`} />
          <span>Refresh</span>
        </button>

        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
          title="Export records to CSV"
        >
          <Download className="h-3.5 w-3.5 text-gray-500" />
          <span>Export CSV</span>
        </button>

        <button
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
          title="Print or save PDF report"
        >
          <Printer className="h-3.5 w-3.5 text-gray-500" />
          <span>Print Report</span>
        </button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center space-y-4">
        <LoadingSpinner size="lg" />
        <p className="text-sm font-medium text-gray-500">Loading interview intelligence...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-red-500" />
            <div>
              <p>{error}</p>
              <button
                onClick={() => load(false)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white shadow hover:bg-red-700 focus:outline-none"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!analytics) return null;

  // Empty state when there are no interviews
  if (analytics.total_interviews === 0) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-2xl border border-gray-200 bg-white p-16 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <Calendar className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-lg font-semibold text-gray-900">No interviews yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">
            Statistics, score distributions and trends appear here once interviews
            have been scheduled and completed.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => {
                setTimeRange("all");
                setSelectedJobId("");
                setSelectedStatus("all");
                setSelectedInterviewerId("");
              }}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>
    );
  }

  const scoreDist = analytics.score_distribution || {};
  const totalScored = Object.values(scoreDist).reduce((a, b) => a + b, 0) || 1;

  return (
    <div className="space-y-8">
      {header}

      {/* ── Filters Bar ───────────────────────────────────────── */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm print:hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
          <Filter className="h-3.5 w-3.5 text-gray-400" />
          <span>Analytics Filters</span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-gray-600">Date Range</label>
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
              className="mt-1 block w-full rounded-lg border-gray-300 bg-gray-50 px-3 py-1.5 text-xs text-gray-800 focus:border-primary-500 focus:bg-white focus:ring-primary-500"
            >
              <option value="all">All Time</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600">Job Position</label>
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="mt-1 block w-full rounded-lg border-gray-300 bg-gray-50 px-3 py-1.5 text-xs text-gray-800 focus:border-primary-500 focus:bg-white focus:ring-primary-500"
            >
              <option value="">All Job Positions</option>
              {analytics.filter_options?.jobs?.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600">Interview Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="mt-1 block w-full rounded-lg border-gray-300 bg-gray-50 px-3 py-1.5 text-xs text-gray-800 focus:border-primary-500 focus:bg-white focus:ring-primary-500"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="scheduled">Scheduled</option>
              <option value="in_progress">In Progress</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600">Interviewer</label>
            <select
              value={selectedInterviewerId}
              onChange={(e) => setSelectedInterviewerId(e.target.value)}
              className="mt-1 block w-full rounded-lg border-gray-300 bg-gray-50 px-3 py-1.5 text-xs text-gray-800 focus:border-primary-500 focus:bg-white focus:ring-primary-500"
            >
              <option value="">All Interviewers</option>
              {analytics.filter_options?.interviewers?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ── 6 KPI Cards ───────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {/* 1. Total Interviews */}
        <div className="flex flex-col justify-between rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/70 to-white p-4 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">Total Interviews</span>
            <div className="rounded-lg bg-blue-100 p-2 text-blue-600">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-blue-950">{analytics.total_interviews}</span>
            <p className="mt-1 text-xs text-gray-500">Scheduled & logged</p>
          </div>
        </div>

        {/* 2. Completed Interviews */}
        <div className="flex flex-col justify-between rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50/70 to-white p-4 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Completed</span>
            <div className="rounded-lg bg-emerald-100 p-2 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-emerald-950">
              {analytics.completed_interviews ?? analytics.status_breakdown?.completed ?? 0}
            </span>
            <p className="mt-1 text-xs text-gray-500">Conducted rounds</p>
          </div>
        </div>

        {/* 3. Completion Rate */}
        <div className="flex flex-col justify-between rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-white p-4 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Completion Rate</span>
            <div className="rounded-lg bg-indigo-100 p-2 text-indigo-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-indigo-950">{analytics.completion_rate}%</span>
            <p className="mt-1 text-xs text-gray-500">Attendance velocity</p>
          </div>
        </div>

        {/* 4. Average Score & Median */}
        <div className="flex flex-col justify-between rounded-xl border border-purple-100 bg-gradient-to-br from-purple-50/70 to-white p-4 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">Average Score</span>
            <div className="rounded-lg bg-purple-100 p-2 text-purple-600">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-purple-950">{analytics.average_score}</span>
              <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[11px] font-bold text-purple-700" title="Median Score">
                {analytics.median_score}
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500">Median score: {analytics.median_score}</p>
          </div>
        </div>

        {/* 5. Pending Interviews */}
        <div className="flex flex-col justify-between rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50/70 to-white p-4 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Pending</span>
            <div className="rounded-lg bg-amber-100 p-2 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-amber-950">
              {analytics.pending_interviews ??
                (analytics.status_breakdown?.scheduled || 0) + (analytics.status_breakdown?.in_progress || 0)}
            </span>
            <p className="mt-1 text-xs text-gray-500">Scheduled / live</p>
          </div>
        </div>

        {/* 6. Pending Evaluation Reviews */}
        <div className="flex flex-col justify-between rounded-xl border border-rose-100 bg-gradient-to-br from-rose-50/70 to-white p-4 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">Pending Reviews</span>
            <div className="rounded-lg bg-rose-100 p-2 text-rose-600">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-rose-950">{analytics.pending_evaluations ?? 0}</span>
            <p className="mt-1 text-xs text-gray-500">Awaiting scorecards</p>
          </div>
        </div>
      </div>

      {/* ── Outcome Readiness & Statutory Governance Banner ────── */}
      <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-emerald-50/50 to-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-600" />
              <h3 className="font-bold text-gray-900">Recruitment Outcome Readiness & Candidate Competency</h3>
              {analytics.outcome_readiness_summary?.sample_size_flag && (
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  {analytics.outcome_readiness_summary.sample_size_notice}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-600">
              {analytics.outcome_readiness_summary?.compliance_disclaimer ||
                "Interview evaluations reflect stage-level competency assessments. Final hiring decisions require executive HR/hiring manager review and statutory approval."}
            </p>
          </div>

          <div className="flex items-center gap-6 rounded-xl border border-teal-100 bg-white/80 p-3 shadow-xs">
            <div className="text-center">
              <span className="block text-2xl font-black text-teal-700">
                {analytics.outcome_readiness_summary?.readiness_rate ?? analytics.hiring_prediction?.likely_hire_pct ?? 0}%
              </span>
              <span className="text-[11px] font-medium text-gray-500">Competency Benchmark (≥65)</span>
            </div>
            <div className="h-8 w-px bg-teal-100" />
            <div className="text-center">
              <span className="block text-2xl font-black text-gray-900">
                {analytics.outcome_readiness_summary?.qualified_candidates ?? (scoreDist.excellent || 0) + (scoreDist.good || 0)} /{" "}
                {analytics.outcome_readiness_summary?.total_evaluated ?? totalScored}
              </span>
              <span className="text-[11px] font-medium text-gray-500">Evaluated Candidates</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Advanced Visualizations Grid ──────────────────────── */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* A. Score Distribution */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900">Score Distribution</h3>
              <p className="text-xs text-gray-500">Candidate interview performance spread across 4 competency brackets</p>
            </div>
            <span className="text-xs font-semibold text-gray-400">{totalScored} Evaluated</span>
          </div>

          <div className="space-y-4">
            {[
              { key: "excellent", label: "Excellent (80+)", count: scoreDist.excellent || 0, color: "bg-emerald-500", textCol: "text-emerald-700", bgCol: "bg-emerald-50" },
              { key: "good", label: "Good (65-79)", count: scoreDist.good || 0, color: "bg-blue-500", textCol: "text-blue-700", bgCol: "bg-blue-50" },
              { key: "average", label: "Average (45-64)", count: scoreDist.average || 0, color: "bg-amber-500", textCol: "text-amber-700", bgCol: "bg-amber-50" },
              { key: "below_average", label: "Below Average (<45)", count: scoreDist.below_average || 0, color: "bg-rose-500", textCol: "text-rose-700", bgCol: "bg-rose-50" },
            ].map((bracket) => {
              const pct = totalScored > 0 ? Math.round((bracket.count / totalScored) * 100) : 0;
              return (
                <div key={bracket.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-700">{bracket.label}</span>
                    <span className="font-semibold text-gray-900">
                      {bracket.count} candidate{bracket.count !== 1 ? "s" : ""} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${bracket.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* B. Category-wise Performance */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900">Category Averages</h3>
              <p className="text-xs text-gray-500">Evaluated score averages across core competency pillars</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>

          {!analytics.category_averages || Object.keys(analytics.category_averages).length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center text-center">
              <AlertCircle className="h-6 w-6 text-gray-300" />
              <p className="mt-2 text-xs font-medium text-gray-400">No category data yet</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {Object.entries(analytics.category_averages).map(([cat, avg]) => (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="capitalize font-medium text-gray-700">{cat.replace(/_/g, " ")}</span>
                    <span className="font-bold text-gray-900">{avg} / 100</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-primary-600 transition-all duration-500"
                      style={{ width: `${Math.min(avg, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* C. Recommendation Breakdown */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900">Recommendation Breakdown</h3>
              <p className="text-xs text-gray-500">Interview stage recommendations assigned by evaluators</p>
            </div>
            <UserCheck className="h-4 w-4 text-gray-400" />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { key: "strongly_recommend", label: "Strongly Recommend", count: analytics.recommendation_breakdown?.strongly_recommend || 0, badge: "bg-emerald-100 text-emerald-800 border-emerald-200" },
              { key: "recommend", label: "Recommend", count: analytics.recommendation_breakdown?.recommend || 0, badge: "bg-blue-100 text-blue-800 border-blue-200" },
              { key: "consider", label: "Consider", count: analytics.recommendation_breakdown?.consider || 0, badge: "bg-amber-100 text-amber-800 border-amber-200" },
              { key: "not_recommended", label: "Not Recommended", count: analytics.recommendation_breakdown?.not_recommended || 0, badge: "bg-rose-100 text-rose-800 border-rose-200" },
            ].map((rec) => (
              <div key={rec.key} className={`rounded-xl border p-3.5 text-center ${rec.badge}`}>
                <span className="block text-2xl font-black">{rec.count}</span>
                <span className="mt-1 block text-xs font-semibold leading-tight">{rec.label}</span>
              </div>
            ))}
          </div>

          {/* Hiring Prediction / Outcome Readiness Bar */}
          <div className="mt-6 border-t border-gray-100 pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-600">Hiring Prediction</h4>
            <div className="mt-2 space-y-2">
              {Object.entries(analytics.hiring_prediction || {}).map(([key, pct]) => {
                const labels: Record<string, string> = {
                  likely_hire_pct: "Likely Hire",
                  needs_review_pct: "Needs Review",
                  unlikely_hire_pct: "Unlikely Hire",
                };
                const colors: Record<string, string> = {
                  likely_hire_pct: "bg-emerald-500",
                  needs_review_pct: "bg-amber-500",
                  unlikely_hire_pct: "bg-rose-500",
                };
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-600">{labels[key] || key}</span>
                      <span className="font-semibold text-gray-900">{pct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full ${colors[key] || "bg-gray-400"}`}
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* D. Performance Trends & Session Velocity */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900">Performance Trends</h3>
              <p className="text-xs text-gray-500">Historical interview cadence and average candidate score progression</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>

          {analytics.trends && analytics.trends.length > 0 ? (
            <div className="space-y-3">
              {analytics.trends.map((t, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-white p-2 shadow-xs">
                      <Calendar className="h-4 w-4 text-primary-600" />
                    </div>
                    <div>
                      <span className="font-semibold text-gray-900 text-xs">{String(t.month || "Current Period")}</span>
                      <p className="text-[11px] text-gray-500">{Number(t.count || 0)} sessions completed</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-gray-900">{Number(t.average_score || 0)} / 100</span>
                    <span className="block text-[10px] text-gray-400">Cohort Score</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-44 flex-col items-center justify-center text-center">
              <Calendar className="h-6 w-6 text-gray-300" />
              <p className="mt-2 text-xs font-medium text-gray-400">
                Performance trends activate as multi-month interview history accumulates.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Recruitment Intelligence Insights ──────────────────── */}
      {analytics.recruitment_insights && analytics.recruitment_insights.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-amber-500" />
            <h3 className="font-bold text-gray-900 text-sm">Data-Derived Recruitment Insights</h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {analytics.recruitment_insights.map((insight, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary-600">
                      {insight.category}
                    </span>
                    {insight.metric && (
                      <span className="rounded bg-primary-50 px-2 py-0.5 text-xs font-bold text-primary-700">
                        {insight.metric}
                      </span>
                    )}
                  </div>
                  <h4 className="mt-1 font-semibold text-gray-900 text-sm">{insight.title}</h4>
                  <p className="mt-1 text-xs text-gray-600 leading-relaxed">{insight.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Detailed Candidate Interview Performance Table ─────── */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-gray-900">Detailed Candidate Interview Records</h3>
            <p className="text-xs text-gray-500">
              Verified sessions with detailed scorecard rubrics and interviewer assessments
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search candidate, job, interviewer..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-gray-300 bg-gray-50 py-1.5 pl-8 pr-3 text-xs text-gray-800 placeholder-gray-400 focus:border-primary-500 focus:bg-white focus:ring-primary-500"
              />
            </div>

            {/* Sort */}
            <select
              value={`${sortField}-${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split("-") as ["date" | "score" | "name", "asc" | "desc"];
                setSortField(f);
                setSortOrder(o);
              }}
              className="rounded-lg border border-gray-300 bg-gray-50 px-2.5 py-1.5 text-xs text-gray-800 focus:border-primary-500 focus:bg-white focus:ring-primary-500"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="score-desc">Highest Score</option>
              <option value="score-asc">Lowest Score</option>
              <option value="name-asc">Candidate Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-gray-200 bg-gray-50/80 font-semibold text-gray-600">
              <tr>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Position</th>
                <th className="px-4 py-3">Stage / Type</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Interviewer</th>
                <th className="px-4 py-3 text-center">Tech</th>
                <th className="px-4 py-3 text-center">Comm</th>
                <th className="px-4 py-3 text-center">Overall</th>
                <th className="px-4 py-3">Recommendation</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-gray-400">
                    No matching interview records found
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r) => {
                  const recColors: Record<string, string> = {
                    strongly_recommend: "bg-emerald-100 text-emerald-800",
                    recommend: "bg-blue-100 text-blue-800",
                    consider: "bg-amber-100 text-amber-800",
                    not_recommended: "bg-rose-100 text-rose-800",
                    pending: "bg-gray-100 text-gray-600",
                  };
                  const statusColors: Record<string, string> = {
                    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
                    scheduled: "bg-blue-50 text-blue-700 border-blue-200",
                    in_progress: "bg-purple-50 text-purple-700 border-purple-200",
                    cancelled: "bg-rose-50 text-rose-700 border-rose-200",
                  };

                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRecord(r)}
                      className="cursor-pointer transition-colors hover:bg-gray-50/80"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">{r.candidate_name}</div>
                        {r.candidate_email && (
                          <div className="text-[11px] text-gray-400">{r.candidate_email}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-800">{r.job_title}</td>
                      <td className="px-4 py-3">
                        <span className="capitalize text-gray-600">
                          {r.stage} ({r.interview_type.replace(/_/g, " ")})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                        {r.scheduled_at
                          ? new Date(r.scheduled_at).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "Unscheduled"}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{r.interviewer_name}</td>
                      <td className="px-4 py-3 text-center font-medium text-gray-700">
                        {r.technical_score !== null ? r.technical_score : "—"}
                      </td>
                      <td className="px-4 py-3 text-center font-medium text-gray-700">
                        {r.communication_score !== null ? r.communication_score : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {r.overall_score !== null ? (
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold ${
                              r.overall_score >= 80
                                ? "bg-emerald-100 text-emerald-800"
                                : r.overall_score >= 65
                                  ? "bg-blue-100 text-blue-800"
                                  : r.overall_score >= 45
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {r.overall_score}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            recColors[r.recommendation.toLowerCase()] || "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {r.recommendation.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                            statusColors[r.status] || "bg-gray-50 text-gray-600 border-gray-200"
                          }`}
                        >
                          {r.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRecord(r);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-200"
                        >
                          <Eye className="h-3 w-3" />
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
            <span>
              Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
              {Math.min(currentPage * itemsPerPage, filteredRecords.length)} of {filteredRecords.length} records
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center rounded border border-gray-300 p-1 hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-medium text-gray-700">
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center rounded border border-gray-300 p-1 hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Interview Detail Modal ─────────────────────────────── */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <button
              onClick={() => setSelectedRecord(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-gray-100 pb-4">
              <div className="flex items-center gap-2">
                <span className="rounded bg-primary-100 px-2 py-0.5 text-xs font-semibold text-primary-800 capitalize">
                  {selectedRecord.stage} Interview
                </span>
                <span className="text-xs text-gray-400">•</span>
                <span className="text-xs text-gray-500">
                  {selectedRecord.scheduled_at
                    ? new Date(selectedRecord.scheduled_at).toLocaleString()
                    : "Unscheduled"}
                </span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-gray-900">{selectedRecord.candidate_name}</h2>
              <p className="text-xs text-gray-500">
                Position: <span className="font-semibold text-gray-700">{selectedRecord.job_title}</span>
                {selectedRecord.candidate_email && ` • ${selectedRecord.candidate_email}`}
              </p>
            </div>

            {/* Score and Recommendation Header */}
            <div className="my-5 grid grid-cols-2 gap-4 rounded-xl border border-gray-100 bg-gray-50/70 p-4">
              <div>
                <span className="text-xs font-medium text-gray-500">Overall Score</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-gray-900">
                    {selectedRecord.overall_score !== null ? selectedRecord.overall_score : "Pending"}
                  </span>
                  {selectedRecord.overall_score !== null && (
                    <span className="text-xs text-gray-400">/ 100</span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-xs font-medium text-gray-500">Recommendation</span>
                <div className="mt-1">
                  <span className="inline-flex items-center rounded-lg bg-white px-3 py-1 text-sm font-bold capitalize text-primary-700 shadow-xs ring-1 ring-inset ring-gray-200">
                    {selectedRecord.recommendation.replace(/_/g, " ")}
                  </span>
                </div>
              </div>
            </div>

            {/* Competency Subscores */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">Competency Breakdown</h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: "Technical Skills", score: selectedRecord.technical_score },
                  { label: "Communication", score: selectedRecord.communication_score },
                  { label: "Problem Solving", score: selectedRecord.problem_solving_score },
                  { label: "Teamwork", score: selectedRecord.teamwork_score },
                  { label: "Leadership", score: selectedRecord.leadership_score },
                ].map((comp, idx) => (
                  <div key={idx} className="rounded-lg border border-gray-200 bg-white p-3">
                    <span className="block text-[11px] text-gray-500">{comp.label}</span>
                    <span className="text-lg font-bold text-gray-900">
                      {comp.score !== null ? `${comp.score} / 100` : "—"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Evaluator Notes & Feedback */}
            {selectedRecord.notes && (
              <div className="mt-5 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">Evaluator Notes</h4>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-xs text-gray-700 leading-relaxed whitespace-pre-line">
                  {selectedRecord.notes}
                </div>
              </div>
            )}

            {/* Strengths & Concerns */}
            {(selectedRecord.strengths.length > 0 || selectedRecord.concerns.length > 0) && (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {selectedRecord.strengths.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <h5 className="font-semibold text-emerald-900 text-xs flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Key Strengths
                    </h5>
                    <ul className="mt-2 space-y-1 text-xs text-emerald-800">
                      {selectedRecord.strengths.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span>•</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedRecord.concerns.length > 0 && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
                    <h5 className="font-semibold text-rose-900 text-xs flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                      Areas for Growth
                    </h5>
                    <ul className="mt-2 space-y-1 text-xs text-rose-800">
                      {selectedRecord.concerns.map((c, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span>•</span>
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Session Metadata */}
            <div className="mt-6 border-t border-gray-100 pt-4 text-[11px] text-gray-400">
              <p>
                Interviewer: <span className="text-gray-600 font-medium">{selectedRecord.interviewer_name}</span> •
                Duration: <span className="text-gray-600 font-medium">{selectedRecord.duration_minutes} minutes</span>
                {selectedRecord.room_id && (
                  <span>
                    {" "}
                    • Room ID: <code className="text-gray-600">{selectedRecord.room_id}</code>
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
