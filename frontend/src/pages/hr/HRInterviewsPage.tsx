import React, { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Calendar,
  Clock,
  Video,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  RefreshCw,
  ArrowLeft,
  UserCheck,
  Award,
  X,
  ExternalLink,
} from "lucide-react";
import {
  hrDecisionApi,
  HRInterviewItem,
  HRInterviewList,
  HRInterviewSummary,
} from "../../api/hrOversight";
import { interviewApi } from "../../api/interview";
import { formatDateTime } from "./hrOversightFormat";

type TabCategory = "all" | "upcoming" | "scheduled" | "completed" | "overdue" | "cancelled";

export function HRInterviewsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interviewData, setInterviewData] = useState<HRInterviewList | null>(null);
  const [activeTab, setActiveTab] = useState<TabCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [evaluatingItem, setEvaluatingItem] = useState<HRInterviewItem | null>(null);
  const [decisionType, setDecisionType] = useState<"hire" | "select" | "reject" | "keep_under_review">("hire");
  const [decisionNotes, setDecisionNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const [reschedulingItem, setReschedulingItem] = useState<HRInterviewItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleDuration, setRescheduleDuration] = useState("45");
  const [rescheduleReason, setRescheduleReason] = useState("");
  const [submittingReschedule, setSubmittingReschedule] = useState(false);

  const [cancellingItem, setCancellingItem] = useState<HRInterviewItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const [viewingEvaluationItem, setViewingEvaluationItem] = useState<HRInterviewItem | null>(null);

  const fetchInterviews = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await hrDecisionApi.getHrInterviews();
      setInterviewData(res);
    } catch (err: any) {
      console.error("Failed to load HR interviews:", err);
      setError(err?.response?.data?.detail || "Failed to load HR interviews.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchInterviews();
  }, []);

  const summary: HRInterviewSummary = interviewData?.summary || {
    total: interviewData?.items?.length || 0,
    upcoming: 0,
    scheduled: 0,
    completed: 0,
    cancelled: 0,
    pending_schedule: 0,
  };

  const filteredItems = useMemo(() => {
    if (!interviewData?.items) return [];
    let items = interviewData.items;

    if (activeTab === "upcoming") {
      items = items.filter(
        (it) =>
          it.status === "in_progress" ||
          (it.status === "scheduled" && it.scheduled_at && new Date(it.scheduled_at) >= new Date())
      );
    } else if (activeTab === "scheduled") {
      items = items.filter((it) => it.status === "scheduled" || it.status === "in_progress");
    } else if (activeTab === "completed") {
      items = items.filter((it) => it.status === "completed");
    } else if (activeTab === "overdue") {
      items = items.filter((it) => it.deadline_status === "overdue");
    } else if (activeTab === "cancelled") {
      items = items.filter((it) => it.status === "cancelled");
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      items = items.filter(
        (it) =>
          it.candidate_name.toLowerCase().includes(q) ||
          (it.candidate_email && it.candidate_email.toLowerCase().includes(q)) ||
          it.job_title.toLowerCase().includes(q) ||
          (it.room_id && it.room_id.toLowerCase().includes(q))
      );
    }

    return items;
  }, [interviewData, activeTab, searchQuery]);

  const handleRecordDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatingItem) return;
    if (decisionType === "reject" && !rejectionReason) {
      alert("Please select a rejection reason before rejecting this candidate.");
      return;
    }
    setSubmittingDecision(true);
    try {
      await hrDecisionApi.recordDecision(evaluatingItem.application_id, {
        decision: decisionType,
        internal_note: decisionNotes || undefined,
        rejection_reason: decisionType === "reject" ? rejectionReason : undefined,
      });
      setEvaluatingItem(null);
      setDecisionNotes("");
      setRejectionReason("");
      await fetchInterviews(true);
    } catch (err: any) {
      alert(err?.response?.data?.detail || "Failed to record HR decision.");
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingItem || !reschedulingItem.id || !rescheduleDate) return;
    setSubmittingReschedule(true);
    try {
      await interviewApi.rescheduleApplicationInterview(
        reschedulingItem.application_id,
        reschedulingItem.id,
        {
          scheduled_at: new Date(rescheduleDate).toISOString(),
          duration_minutes: parseInt(rescheduleDuration, 10) || 45,
        }
      );
      setReschedulingItem(null);
      setRescheduleDate("");
      setRescheduleReason("");
      await fetchInterviews(true);
    } catch (err: any) {
      alert(err?.response?.data?.detail || "Failed to reschedule interview.");
    } finally {
      setSubmittingReschedule(false);
    }
  };

  const handleCancelInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingItem || !cancellingItem.id) return;
    setSubmittingCancel(true);
    try {
      await interviewApi.cancelApplicationInterview(
        cancellingItem.application_id,
        cancellingItem.id,
        {
          reason: cancelReason || "Cancelled by HR Manager",
        }
      );
      setCancellingItem(null);
      setCancelReason("");
      await fetchInterviews(true);
    } catch (err: any) {
      alert(err?.response?.data?.detail || "Failed to cancel interview.");
    } finally {
      setSubmittingCancel(false);
    }
  };

  const getStatusBadge = (status: string, scheduledAt: string | null) => {
    const isLive = status === "in_progress";
    if (isLive) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/40 animate-pulse">
          <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400"></span>
          In Progress (Live)
        </span>
      );
    }
    if (status === "scheduled") {
      const isUpcoming = scheduledAt && new Date(scheduledAt) >= new Date();
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
            isUpcoming
              ? "bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30"
              : "bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30"
          }`}
        >
          <Calendar className="h-3 w-3" />
          Scheduled
        </span>
      );
    }
    if (status === "completed") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 dark:bg-green-500/20 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-500/30">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    }
    if (status === "cancelled") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
          <XCircle className="h-3 w-3" />
          Cancelled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
        <Clock className="h-3 w-3" />
        {status.replace(/_/g, " ")}
      </span>
    );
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
              HR Interviews
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-300 mt-1 ml-9">
            Manage, schedule, and conduct live HR evaluation rounds for advanced candidates.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchInterviews(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl bg-white dark:bg-[#0D1B33] hover:bg-slate-50 dark:hover:bg-[#122441] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-[#203858] transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 text-slate-400 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            to="/hr/pipeline"
            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md shadow-blue-900/30 transition-all cursor-pointer"
          >
            <UserCheck className="h-4 w-4" />
            Recruitment Pipeline
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-200 flex items-center gap-3 text-sm">
          <AlertCircle className="h-5 w-5 text-rose-500 dark:text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Upcoming */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-xl pointer-events-none"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
              Upcoming Interviews
            </span>
            <div className="p-2 rounded-xl bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400">
              <Calendar className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {loading ? "—" : summary.upcoming}
            </span>
            <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">Ready to join</span>
          </div>
        </div>

        {/* Card 2: Scheduled */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-xl pointer-events-none"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
              Scheduled Interviews
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {loading ? "—" : summary.scheduled}
            </span>
            <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">In calendar</span>
          </div>
        </div>

        {/* Card 3: Completed */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl pointer-events-none"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
              Completed Interviews
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {loading ? "—" : summary.completed}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Evaluations saved</span>
          </div>
        </div>

        {/* Card 4: Cancelled */}
        <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/10 rounded-full blur-xl pointer-events-none"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
              Cancelled Interviews
            </span>
            <div className="p-2 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400">
              <XCircle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {loading ? "—" : summary.cancelled}
            </span>
            <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">Reschedule required</span>
          </div>
        </div>
      </div>

      {/* Tabs and Search Controls */}
      <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Categories Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              { id: "all", label: "All", count: summary.total },
              { id: "upcoming", label: "Upcoming", count: summary.upcoming },
              { id: "scheduled", label: "Scheduled", count: summary.scheduled },
              { id: "completed", label: "Completed", count: summary.completed },
              { id: "cancelled", label: "Cancelled", count: summary.cancelled },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-50 dark:bg-[#071226] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122441] hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-[#203858]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  activeTab === tab.id
                    ? "bg-blue-700 text-blue-100"
                    : "bg-slate-200 dark:bg-[#122441] text-slate-700 dark:text-slate-300"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[260px] sm:min-w-[320px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search candidate, job, email, or room..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
          />
        </div>
      </div>

      {/* Main Interviews Table */}
      <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 space-y-3">
            <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
            <p className="text-sm font-medium">Loading HR interviews...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <Calendar className="h-12 w-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">No interviews found</h3>
            <p className="text-sm text-slate-500 dark:text-slate-300 mt-1 max-w-md mx-auto">
              {searchQuery
                ? `No interviews match your search "${searchQuery}".`
                : activeTab !== "all"
                ? `There are currently no interviews in the "${activeTab}" category.`
                : "No candidates have been scheduled for an HR interview round yet."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#071226] text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-[#203858] text-xs uppercase tracking-wider">
                  <th className="py-3.5 px-4">Candidate</th>
                  <th className="py-3.5 px-4">Job Role</th>
                  <th className="py-3.5 px-4">Interview Schedule</th>
                  <th className="py-3.5 px-4">Interview ID / Room</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Evaluation Scores</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182944]">
                {filteredItems.map((item) => {
                  const canJoin =
                    item.id &&
                    (item.status === "in_progress" || item.status === "scheduled");
                  const hasEvaluation =
                    item.hr_score !== null || item.recruiter_score !== null;

                  return (
                    <tr
                      key={item.id || item.application_id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#0D1E3A]/60 transition-colors"
                    >
                      {/* Candidate Name & Avatar */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          {item.candidate_avatar_url ? (
                            <img
                              src={item.candidate_avatar_url}
                              alt={item.candidate_name}
                              className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-[#203858]"
                            />
                          ) : (
                            <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white font-bold text-xs border border-blue-400/30">
                              {item.candidate_name
                                .split(" ")
                                .map((n) => n[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                          )}
                          <div>
                            <Link
                              to={`/hr/applications/${item.application_id}`}
                              className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                            >
                              {item.candidate_name}
                            </Link>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {item.candidate_email || "No email"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Job Role */}
                      <td className="py-4 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-200">
                          {item.job_title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.organization_name || "HireCraft Enterprise"}
                        </div>
                      </td>

                      {/* Schedule */}
                      <td className="py-4 px-4">
                        {item.scheduled_at ? (
                          <div>
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                              {formatDateTime(item.scheduled_at)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Duration: {item.duration_minutes || 45} mins
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-600 dark:text-amber-300 font-medium italic">
                            Pending Schedule
                          </span>
                        )}
                      </td>

                      {/* ID / Room */}
                      <td className="py-4 px-4">
                        <div className="font-mono text-xs bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] px-2.5 py-1 rounded-lg inline-block text-slate-700 dark:text-slate-300">
                          {item.room_id ? item.room_id : item.id ? item.id.slice(0, 8) : "—"}
                        </div>
                        {item.interviewer_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            Interviewer: {item.interviewer_name}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        {getStatusBadge(item.status, item.scheduled_at)}
                      </td>

                      {/* Evaluation Scores */}
                      <td className="py-4 px-4">
                        <div className="space-y-1">
                          {item.recruiter_score !== null && (
                            <div className="text-xs flex items-center gap-1.5">
                              <span className="text-slate-500 dark:text-slate-400">Recruiter:</span>
                              <span className="font-bold text-blue-600 dark:text-blue-400">
                                {Math.round(item.recruiter_score)}%
                              </span>
                              {item.recruiter_recommendation && (
                                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">
                                  ({item.recruiter_recommendation})
                                </span>
                              )}
                            </div>
                          )}
                          {item.hr_score !== null && (
                            <div className="text-xs flex items-center gap-1.5">
                              <span className="text-slate-500 dark:text-slate-400">HR Score:</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {Math.round(item.hr_score)}%
                              </span>
                              {item.hr_recommendation && (
                                <span className="text-[10px] uppercase font-semibold text-emerald-600 dark:text-emerald-400">
                                  ({item.hr_recommendation})
                                </span>
                              )}
                            </div>
                          )}
                          {!hasEvaluation && (
                            <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          {/* Live Join Interview Button */}
                          {canJoin && (
                            <button
                              onClick={() => navigate(`/interviews/${item.id}/room`)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-2xs transition-all cursor-pointer ${
                                item.status === "in_progress"
                                  ? "bg-emerald-600 hover:bg-emerald-500 animate-pulse"
                                  : "bg-blue-600 hover:bg-blue-500"
                              }`}
                              title="Join Live WebRTC Room with Candidate"
                            >
                              <Video className="h-3.5 w-3.5" />
                              Join Room
                            </button>
                          )}

                          {/* View Candidate */}
                          <Link
                            to={`/hr/applications/${item.application_id}`}
                            className="p-1.5 rounded-lg bg-white dark:bg-[#071226] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] transition-colors cursor-pointer shadow-2xs"
                            title="View Full Application"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          {/* Reschedule */}
                          {item.id && item.status !== "completed" && (
                            <button
                              onClick={() => {
                                setReschedulingItem(item);
                                setRescheduleDate(
                                  item.scheduled_at
                                    ? new Date(item.scheduled_at).toISOString().slice(0, 16)
                                    : ""
                                );
                              }}
                              className="px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-[#071226] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] transition-colors cursor-pointer shadow-2xs"
                              title="Reschedule Interview"
                            >
                              Reschedule
                            </button>
                          )}

                          {/* Cancel */}
                          {item.id && item.status !== "completed" && item.status !== "cancelled" && (
                            <button
                              onClick={() => setCancellingItem(item)}
                              className="px-2.5 py-1 text-xs rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800/40 transition-colors cursor-pointer shadow-2xs"
                              title="Cancel Interview"
                            >
                              Cancel
                            </button>
                          )}

                          {/* Record Decision */}
                          <button
                            onClick={() => {
                              setEvaluatingItem(item);
                              setDecisionType("hire");
                              setDecisionNotes("");
                            }}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-purple-50 dark:bg-purple-600/30 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-600/50 border border-purple-200 dark:border-purple-500/40 transition-colors cursor-pointer shadow-2xs"
                            title="Record Final Decision"
                          >
                            Decision
                          </button>

                          {/* View Evaluation Details */}
                          {hasEvaluation && (
                            <button
                              onClick={() => setViewingEvaluationItem(item)}
                              className="p-1.5 rounded-lg bg-white dark:bg-[#071226] text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] transition-colors cursor-pointer shadow-2xs"
                              title="View Evaluation Notes"
                            >
                              <Award className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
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

      {/* Decision Modal */}
      {evaluatingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl relative text-slate-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#203858] pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Record HR Decision</h3>
                <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                  Candidate: {evaluatingItem.candidate_name} • {evaluatingItem.job_title}
                </p>
              </div>
              <button
                onClick={() => setEvaluatingItem(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordDecision} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Final Decision
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "hire", label: "Hire Candidate", color: "border-green-200 dark:border-green-500/50 text-green-700 dark:text-green-300 bg-green-50/50" },
                      { id: "select", label: "Select (Offer)", color: "border-blue-200 dark:border-blue-500/50 text-blue-700 dark:text-blue-300 bg-blue-50/50" },
                      { id: "keep_under_review", label: "Keep Under Review", color: "border-amber-200 dark:border-amber-500/50 text-amber-700 dark:text-amber-300 bg-amber-50/50" },
                      { id: "reject", label: "Reject Candidate", color: "border-rose-200 dark:border-rose-500/50 text-rose-700 dark:text-rose-300 bg-rose-50/50" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDecisionType(opt.id)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border text-center transition-all cursor-pointer ${
                        decisionType === opt.id
                          ? "bg-blue-600 text-white border-blue-500 shadow-md"
                          : `${opt.color} hover:bg-slate-100 dark:hover:bg-[#122441]`
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {decisionType === "reject" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Rejection Reason
                  </label>
                  <input
                    type="text"
                    required
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="e.g. Insufficient technical competency or mismatched expectations"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-300 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Evaluation & Internal Notes
                </label>
                <textarea
                  rows={3}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Add evaluation summary, compensation remarks, or next steps..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-300 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-[#203858]">
                <button
                  type="button"
                  onClick={() => setEvaluatingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122441] bg-white dark:bg-[#071226] border border-slate-200 dark:border-[#203858] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDecision}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-md transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submittingDecision ? "Saving..." : "Confirm Decision"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedulingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-slate-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#203858] pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Reschedule Interview</h3>
              <button
                onClick={() => setReschedulingItem(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleReschedule} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Date & Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-300 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Duration (Minutes)
                </label>
                <select
                  value={rescheduleDuration}
                  onChange={(e) => setRescheduleDuration(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-300 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="30">30 minutes</option>
                  <option value="45">45 minutes</option>
                  <option value="60">60 minutes</option>
                  <option value="90">90 minutes</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Rescheduling
                </label>
                <input
                  type="text"
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="e.g. Schedule conflict or candidate requested change"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-300 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-[#203858]">
                <button
                  type="button"
                  onClick={() => setReschedulingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#071226] border border-slate-200 dark:border-[#203858] hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingReschedule}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submittingReschedule ? "Saving..." : "Save New Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {cancellingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1730] border border-rose-200 dark:border-rose-800/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-slate-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#203858] pb-3">
              <h3 className="text-base font-bold text-rose-600 dark:text-rose-400">Cancel Interview</h3>
              <button
                onClick={() => setCancellingItem(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Are you sure you want to cancel the interview for{" "}
              <span className="font-bold text-slate-900 dark:text-white">{cancellingItem.candidate_name}</span>?
              The room session will be invalidated and notifications dispatched.
            </p>

            <form onSubmit={handleCancelInterview} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cancellation Reason
                </label>
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Role filled or candidate requested cancellation"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#071226] border border-slate-300 dark:border-[#203858] rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-[#203858]">
                <button
                  type="button"
                  onClick={() => setCancellingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#071226] border border-slate-200 dark:border-[#203858] hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
                >
                  Keep Interview
                </button>
                <button
                  type="submit"
                  disabled={submittingCancel}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submittingCancel ? "Cancelling..." : "Confirm Cancellation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Evaluation Modal */}
      {viewingEvaluationItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1730] border border-slate-200 dark:border-[#203858] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl text-slate-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#203858] pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Interview Evaluations</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {viewingEvaluationItem.candidate_name} • {viewingEvaluationItem.job_title}
                </p>
              </div>
              <button
                onClick={() => setViewingEvaluationItem(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Recruiter Evaluation */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                    Recruiter Round
                  </span>
                  {viewingEvaluationItem.recruiter_score !== null && (
                    <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 font-bold">
                      {Math.round(viewingEvaluationItem.recruiter_score)}% Score
                    </span>
                  )}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  <span className="text-slate-500">Recommendation:</span>{" "}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {viewingEvaluationItem.recruiter_recommendation || "Not specified"}
                  </span>
                </div>
                {viewingEvaluationItem.recruiter_notes && (
                  <div className="mt-2 text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1730] p-2 rounded-lg border border-slate-200 dark:border-[#203858]">
                    {viewingEvaluationItem.recruiter_notes}
                  </div>
                )}
              </div>

              {/* HR Evaluation */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#071226] border border-slate-200 dark:border-[#203858] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                    HR Round
                  </span>
                  {viewingEvaluationItem.hr_score !== null && (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-bold">
                      {Math.round(viewingEvaluationItem.hr_score)}% Score
                    </span>
                  )}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  <span className="text-slate-500">Recommendation:</span>{" "}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {viewingEvaluationItem.hr_recommendation || "Pending HR feedback"}
                  </span>
                </div>
                {viewingEvaluationItem.hr_notes && (
                  <div className="mt-2 text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1730] p-2 rounded-lg border border-slate-200 dark:border-[#203858]">
                    {viewingEvaluationItem.hr_notes}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-[#203858]">
              <button
                onClick={() => setViewingEvaluationItem(null)}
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

export default HRInterviewsPage;
