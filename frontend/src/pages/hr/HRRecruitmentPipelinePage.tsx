import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Users,
  Search,
  Filter,
  Download,
  RefreshCw,
  ArrowLeft,
  ExternalLink,
  XCircle,
  FileText,
  Video,
  TrendingUp,
  X,
  Phone,
  Mail,
  MapPin,
  Briefcase,
} from "lucide-react";
import {
  hrApi,
  HRPipelineItem,
  HRPipelineResponse,
  HRPipelineAnalytics,
} from "../../api/hrOversight";
import { formatDateTime, formatDate } from "./hrOversightFormat";
import { downloadBlobFile, previewBlobFile } from "../../utils/fileDownload";

const STAGES = [
  { index: 0, label: "Applied", key: "applied" },
  { index: 1, label: "AI Screened", key: "screened" },
  { index: 2, label: "Recruiter Interview", key: "interviewed" },
  { index: 3, label: "Advanced to HR", key: "advanced_to_hr" },
  { index: 4, label: "HR Interview", key: "hr_interview" },
  { index: 5, label: "Hired / Rejected", key: "final" },
];

export function HRRecruitmentPipelinePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pipelineData, setPipelineData] = useState<HRPipelineResponse | null>(null);

  // Filters
  const [selectedJobId, setSelectedJobId] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [selectedCandidate, setSelectedCandidate] = useState<HRPipelineItem | null>(null);
  const [viewingRecruiterResult, setViewingRecruiterResult] = useState<HRPipelineItem | null>(null);

  const fetchPipeline = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await hrApi.getRecruitmentPipeline({
        job_id: selectedJobId !== "all" ? selectedJobId : undefined,
        status: selectedStatus !== "all" ? selectedStatus : undefined,
        search: searchQuery.trim() || undefined,
      });
      setPipelineData(res);
    } catch (err: any) {
      console.error("Failed to load recruitment pipeline:", err);
      setError(err?.response?.data?.detail || "Failed to load recruitment pipeline.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPipeline();
  }, [selectedJobId, selectedStatus]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPipeline(true);
  };

  const analytics: HRPipelineAnalytics = pipelineData?.analytics || {
    total_candidates: 0,
    applied_count: 0,
    screened_count: 0,
    interviewed_count: 0,
    shortlisted_count: 0,
    advanced_to_hr_count: 0,
    hired_count: 0,
    rejected_count: 0,
    screening_pass_rate: 0,
    interview_to_offer_rate: 0,
    overall_conversion_rate: 0,
    avg_time_to_hire_days: null,
    stage_distribution: [],
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (!pipelineData?.items || pipelineData.items.length === 0) {
      alert("No pipeline data available to export.");
      return;
    }
    const headers = [
      "Candidate Name",
      "Email",
      "Phone",
      "Job Title",
      "Company",
      "Current Stage",
      "Status",
      "Screening Score",
      "Assigned Recruiter",
      "Applied Date",
      "Time To Hire (Days)",
    ];

    const rows = pipelineData.items.map((it) => [
      `"${it.candidate_name}"`,
      `"${it.candidate_email || ""}"`,
      `"${it.candidate_phone || ""}"`,
      `"${it.job_title}"`,
      `"${it.company || ""}"`,
      `"${it.stage_label}"`,
      `"${it.status}"`,
      it.screening_score != null ? `${Math.round(it.screening_score)}%` : "N/A",
      `"${it.recruiter_name || "Unassigned"}"`,
      it.applied_at ? `"${formatDate(it.applied_at)}"` : "N/A",
      it.time_to_hire_days != null ? `${it.time_to_hire_days}` : "N/A",
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `HireCraft_Recruitment_Pipeline_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStageColor = (index: number, currentStageIndex: number, status: string) => {
    const isPast = index < currentStageIndex;
    const isCurrent = index === currentStageIndex;
    if (isCurrent) {
      if (status === "rejected") return "bg-rose-500 text-white border-rose-400";
      if (status === "hired" || status === "offer_accepted")
        return "bg-emerald-500 text-white border-emerald-400";
      return "bg-blue-600 text-white border-blue-400 shadow-md shadow-blue-500/30";
    }
    if (isPast) {
      return "bg-blue-900/60 text-blue-300 border-blue-700/50";
    }
    return "bg-[#071226] text-slate-400 border-[#203858]";
  };

  return (
    <div className="space-y-6 animate-fade-up text-slate-900 dark:text-slate-100 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-[#203858]">
        <div>
          <div className="flex items-center gap-3">
            <Link
              to="/hr/dashboard"
              className="p-1.5 rounded-xl bg-white dark:bg-[#0D1B33] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] transition-colors shadow-2xs"
              title="Back to Overview"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Recruitment Pipeline
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-300 mt-1 ml-9">
            Real-time candidate progression and end-to-end recruitment lifecycle oversight.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => fetchPipeline(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl bg-white dark:bg-[#0D1B33] hover:bg-slate-50 dark:hover:bg-[#122441] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-[#203858] transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 text-slate-400 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl bg-white dark:bg-[#0D1B33] hover:bg-slate-50 dark:hover:bg-[#122441] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-[#203858] transition-all shadow-xs cursor-pointer"
            title="Download CSV report of currently filtered candidates"
          >
            <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Export CSV
          </button>
          <Link
            to="/hr/interviews"
            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md shadow-blue-900/30 transition-all cursor-pointer"
          >
            <Video className="h-4 w-4" />
            HR Interviews
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-200 flex items-center gap-3 text-sm">
          <XCircle className="h-5 w-5 text-rose-500 dark:text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {/* Card 1: Applied */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            Applied
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {loading ? "—" : analytics.applied_count}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-300">Total</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-[#182944] h-1.5 rounded-full overflow-hidden">
            <div className="bg-slate-400 h-full w-full"></div>
          </div>
        </div>

        {/* Card 2: Screened */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            AI Screened
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-blue-600 dark:text-blue-400">
              {loading ? "—" : analytics.screened_count}
            </span>
            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
              {analytics.screening_pass_rate}% pass
            </span>
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-[#182944] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-blue-500 h-full transition-all duration-500"
              style={{ width: `${Math.min(100, analytics.screening_pass_rate ?? 0)}%` }}
            ></div>
          </div>
        </div>

        {/* Card 3: Interviewed */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            Interviewed
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
              {loading ? "—" : analytics.interviewed_count}
            </span>
            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">Rounds</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-[#182944] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-indigo-500 h-full transition-all duration-500"
              style={{
                width: `${
                  analytics.applied_count
                    ? (analytics.interviewed_count / analytics.applied_count) * 100
                    : 0
                }%`,
              }}
            ></div>
          </div>
        </div>

        {/* Card 4: Shortlisted */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            Shortlisted
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-purple-600 dark:text-purple-400">
              {loading ? "—" : analytics.shortlisted_count}
            </span>
            <span className="text-[11px] text-purple-600 dark:text-purple-400 font-medium">Vetted</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-[#182944] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-purple-500 h-full transition-all duration-500"
              style={{
                width: `${
                  analytics.applied_count
                    ? (analytics.shortlisted_count / analytics.applied_count) * 100
                    : 0
                }%`,
              }}
            ></div>
          </div>
        </div>

        {/* Card 5: Advanced to HR */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            Advanced to HR
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {loading ? "—" : analytics.advanced_to_hr_count}
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">HR Scope</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-[#182944] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full transition-all duration-500"
              style={{
                width: `${
                  analytics.applied_count
                    ? (analytics.advanced_to_hr_count / analytics.applied_count) * 100
                    : 0
                }%`,
              }}
            ></div>
          </div>
        </div>
      </div>

      {/* Analytics Banner */}
      <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#203858]">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="h-5 w-5 text-blue-500 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Pipeline Conversion Analytics</h2>
          </div>

          <div className="flex items-center gap-6 text-xs text-slate-600 dark:text-slate-300">
            <div>
              <span className="text-slate-400">Conversion Rate:</span>{" "}
              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                {analytics.overall_conversion_rate}%
              </span>
            </div>
            <div>
              <span className="text-slate-400">Interview-to-Offer:</span>{" "}
              <span className="font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                {analytics.interview_to_offer_rate}%
              </span>
            </div>
            <div>
              <span className="text-slate-400">Avg Time to Hire:</span>{" "}
              <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                {analytics.avg_time_to_hire_days !== null
                  ? `${analytics.avg_time_to_hire_days} days`
                  : "—"}
              </span>
            </div>
          </div>
        </div>

        {/* Stage Distribution Flow */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {(analytics.stage_distribution || []).map((sd, i) => (
            <div
              key={sd.stage}
              className="p-3 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] relative shadow-2xs"
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {i + 1}. {sd.label}
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-xl font-bold text-slate-900 dark:text-white">{sd.count}</span>
                <span className="text-xs font-medium text-blue-600 dark:text-blue-400">{sd.percentage}%</span>
              </div>
              <div className="mt-2 w-full bg-slate-200 dark:bg-[#182944] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-blue-500 to-indigo-500 h-full"
                  style={{ width: `${Math.min(100, sd.percentage ?? 0)}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-3">
          {/* Candidate Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by candidate name, email, or applied role..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            Search
          </button>
        </form>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Job Filter */}
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-slate-400 shrink-0" />
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Jobs ({pipelineData?.total || 0})</option>
              {(pipelineData?.jobs_filter_options || []).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.count})
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400 shrink-0" />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Stages</option>
              <option value="applied">Applied</option>
              <option value="screening_passed">AI Screened</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="interview_scheduled">Interview Scheduled</option>
              <option value="advanced_to_hr">Advanced to HR</option>
              <option value="hired">Hired</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {(selectedJobId !== "all" || selectedStatus !== "all" || searchQuery) && (
            <button
              onClick={() => {
                setSelectedJobId("all");
                setSelectedStatus("all");
                setSearchQuery("");
              }}
              className="px-2.5 py-1.5 text-xs text-rose-400 hover:text-rose-300 rounded hover:bg-rose-950/30 transition-colors"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Candidate Pipeline Table */}
      <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 space-y-3">
            <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
            <p className="text-sm font-medium">Loading candidate pipeline...</p>
          </div>
        ) : !pipelineData?.items || pipelineData.items.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <Users className="h-12 w-12 text-slate-400 dark:text-slate-500 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">No candidates found in pipeline</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {searchQuery || selectedJobId !== "all" || selectedStatus !== "all"
                ? "No applications match the current filter criteria."
                : "No applications exist in your organization scope."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#071226] text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-[#203858] text-xs uppercase tracking-wider">
                  <th className="py-3.5 px-4">Candidate</th>
                  <th className="py-3.5 px-4">Applied Role</th>
                  <th className="py-3.5 px-4 min-w-[280px]">Hiring Stage Progression</th>
                  <th className="py-3.5 px-4">Application Date</th>
                  <th className="py-3.5 px-4">Assigned Recruiter</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182944]">
                {pipelineData.items.map((item) => {
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#0D1E3A]/60 transition-colors"
                    >
                      {/* Candidate Name & Avatar */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          {item.candidate_avatar_url ? (
                            <img
                              src={item.candidate_avatar_url}
                              alt={item.candidate_name}
                              className="h-10 w-10 rounded-full object-cover border border-slate-200 dark:border-[#203858]"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white font-bold text-xs border border-blue-400/30">
                              {item.candidate_name
                                .split(" ")
                                .map((n) => n[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                          )}
                          <div>
                            <button
                              onClick={() => setSelectedCandidate(item)}
                              className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-left cursor-pointer"
                            >
                              {item.candidate_name}
                            </button>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {item.candidate_email || "No email"}
                            </p>
                            {item.screening_score != null && (
                              <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                                <span className="text-slate-400 dark:text-slate-500">Match:</span>
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {Math.round(item.screening_score)}%
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Job Role */}
                      <td className="py-4 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-200">{item.job_title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.company || "HireCraft Enterprise"}
                        </div>
                      </td>

                      {/* 6-Stage Progression Bar */}
                      <td className="py-4 px-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.stage_label}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                              Status: {item.status.replace(/_/g, " ")}
                            </span>
                          </div>

                          {/* Stepper bubbles */}
                          <div className="flex items-center gap-1">
                            {STAGES.map((st) => (
                              <div
                                key={st.index}
                                title={`${st.label} (Stage ${st.index + 1})`}
                                className={`flex-1 h-2 rounded-full border transition-all ${getStageColor(
                                  st.index,
                                  item.current_stage_index,
                                  item.status
                                )}`}
                              ></div>
                            ))}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 px-0.5">
                            <span>Applied</span>
                            <span>Screened</span>
                            <span>Recruiter</span>
                            <span>HR</span>
                            <span>Decision</span>
                          </div>
                        </div>
                      </td>

                      {/* Applied Date */}
                      <td className="py-4 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {item.applied_at ? formatDateTime(item.applied_at) : "—"}
                      </td>

                      {/* Recruiter */}
                      <td className="py-4 px-4 text-xs">
                        {item.recruiter_name ? (
                          <span className="text-slate-800 dark:text-slate-200 font-medium">
                            {item.recruiter_name}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">Unassigned</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          {/* Quick Profile Drawer */}
                          <button
                            onClick={() => setSelectedCandidate(item)}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-[#071226] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] transition-colors shadow-xs cursor-pointer"
                            title="View Candidate Profile"
                          >
                            Profile
                          </button>

                          {/* View Full Application */}
                          <Link
                            to={`/hr/applications/${item.id}`}
                            className="p-1.5 rounded-lg bg-white dark:bg-[#071226] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] transition-colors shadow-xs"
                            title="View Full Application Timeline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          {/* Recruiter Evaluation */}
                          {item.has_recruiter_interview && (
                            <button
                              onClick={() => setViewingRecruiterResult(item)}
                              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800/40 transition-colors shadow-xs cursor-pointer"
                              title="View Recruiter Interview Result"
                            >
                              Recruiter Feedback
                            </button>
                          )}

                          {/* Join HR Interview if live/scheduled */}
                          {item.hr_interview_id && (
                            <button
                              onClick={() =>
                                navigate(`/interviews/${item.hr_interview_id}/room`)
                              }
                              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs cursor-pointer"
                              title="Join HR Interview Video Room"
                            >
                              <Video className="h-3 w-3" />
                              HR Room
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Candidate Profile Drawer / Modal */}
      {selectedCandidate && (
        <div className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#203858] pb-3">
              <div className="flex items-center gap-3">
                {selectedCandidate.candidate_avatar_url ? (
                  <img
                    src={selectedCandidate.candidate_avatar_url}
                    alt={selectedCandidate.candidate_name}
                    className="h-12 w-12 rounded-full object-cover border border-slate-200 dark:border-[#203858]"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-full bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white font-bold text-sm">
                    {selectedCandidate.candidate_name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedCandidate.candidate_name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Applied for: {selectedCandidate.job_title}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCandidate(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Contact Information */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <span className="font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                  Contact & Location
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Mail className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400 shrink-0" />
                    <span>{selectedCandidate.candidate_email || "Not provided"}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                    <span>{selectedCandidate.candidate_phone || "Not provided"}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 sm:col-span-2">
                    <MapPin className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
                    <span>{selectedCandidate.candidate_location || "Not specified"}</span>
                  </div>
                </div>
              </div>

              {/* Skills */}
              {selectedCandidate.candidate_skills && selectedCandidate.candidate_skills.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                  <span className="font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                    Verified Skills
                  </span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {selectedCandidate.candidate_skills.map((sk) => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-[11px]"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Status and Recruiter */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Current Stage:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedCandidate.stage_label}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Application Status:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                    {selectedCandidate.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Assigned Recruiter:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedCandidate.recruiter_name || "Unassigned"}
                  </span>
                </div>
                {selectedCandidate.applied_at && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Applied At:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {formatDateTime(selectedCandidate.applied_at)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#203858]">
              {selectedCandidate.has_resume ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      previewBlobFile(
                        `/hr/applications/${selectedCandidate.id}/resume?inline=true`,
                        `${selectedCandidate.candidate_name || "Candidate"}_Resume.pdf`
                      )
                    }
                    className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-semibold cursor-pointer underline"
                  >
                    <FileText className="h-4 w-4" />
                    Preview
                  </button>
                  <span className="text-slate-300 dark:text-slate-600">|</span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlobFile(
                        `/hr/applications/${selectedCandidate.id}/resume`,
                        `${selectedCandidate.candidate_name || "Candidate"}_Resume.pdf`
                      )
                    }
                    className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-semibold cursor-pointer underline"
                  >
                    <Download className="h-4 w-4" />
                    Download
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400 dark:text-slate-500">No Resume Attached</span>
              )}

              <Link
                to={`/hr/applications/${selectedCandidate.id}`}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-xs"
              >
                Open Full Application
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Recruiter Evaluation Modal */}
      {viewingRecruiterResult && (
        <div className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#203858] pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Recruiter Interview Result</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {viewingRecruiterResult.candidate_name} • {viewingRecruiterResult.job_title}
                </p>
              </div>
              <button
                onClick={() => setViewingRecruiterResult(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858]">
                <span className="text-slate-500 dark:text-slate-400">Overall Score:</span>
                <span className="text-base font-extrabold text-blue-600 dark:text-blue-400">
                  {viewingRecruiterResult.recruiter_interview_score != null
                    ? `${Math.round(viewingRecruiterResult.recruiter_interview_score)}%`
                    : "Not scored"}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858]">
                <span className="text-slate-500 dark:text-slate-400">Recommendation:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
                  {viewingRecruiterResult.recruiter_interview_recommendation || "Not provided"}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858]">
                <span className="text-slate-500 dark:text-slate-400">Interview Status:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 capitalize">
                  {viewingRecruiterResult.recruiter_interview_status || "Completed"}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-[#203858]">
              <button
                onClick={() => setViewingRecruiterResult(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 cursor-pointer shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default HRRecruitmentPipelinePage;
