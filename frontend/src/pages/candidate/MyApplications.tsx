import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { candidateJobApi } from "../../api/jobs";
import postHiringApi from "../../api/postHiring";
import { interviewApi } from "../../api/interview";
import { getErrorMessage } from "../../utils/error";
import { formatDate } from "../../utils/dateTime";
import type { JobApplication, CandidateApplicationTrack } from "../../types/jobs";
import type { CandidateApplicationDecision } from "../../types/applicationDecision";
import type { JobOffer } from "../../types/postHiring";
import type { InterviewListItem } from "../../types/interview";

// 6-stage lifecycle configuration
const LIFECYCLE_STAGES = [
  { key: "applied", label: "Application" },
  { key: "screening", label: "Screening" },
  { key: "interview", label: "Interview" },
  { key: "decision", label: "HR Decision" },
  { key: "offer", label: "Offer" },
  { key: "onboarding", label: "Onboarding" },
] as const;

export function MyApplications() {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [decisions, setDecisions] = useState<CandidateApplicationDecision[]>([]);
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [interviews, setInterviews] = useState<InterviewListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilterTab, setStatusFilterTab] = useState<string>("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<string>("all");

  // Drawer / Details modal state
  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [selectedAppTrack, setSelectedAppTrack] = useState<CandidateApplicationTrack | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [appsData, decisionsData, offersData, interviewsData] = await Promise.all([
        candidateJobApi.getMyApplications().catch(() => []),
        candidateJobApi.getMyApplicationDecisions().catch(() => []),
        postHiringApi.candidateGetOffers().catch(() => []),
        interviewApi.listInterviews().catch(() => ({ items: [], total: 0 })),
      ]);

      setApplications(appsData);
      setDecisions(decisionsData);
      setOffers(offersData);
      setInterviews(interviewsData.items || []);

      if (isRefresh) {
        addToast("Applications updated successfully", "success");
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load application data"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [addToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Lookup Maps
  const decisionByApplication = useMemo(() => {
    const map = new Map<string, CandidateApplicationDecision>();
    for (const d of decisions) {
      map.set(d.application_id, d);
    }
    return map;
  }, [decisions]);

  const offerByApplication = useMemo(() => {
    const map = new Map<string, JobOffer>();
    for (const o of offers) {
      if (o.application_id) map.set(o.application_id, o);
      if (o.job_id) map.set(`job_${o.job_id}`, o);
    }
    return map;
  }, [offers]);

  const interviewByApplication = useMemo(() => {
    const map = new Map<string, InterviewListItem>();
    for (const i of interviews) {
      if (i.application_id) map.set(i.application_id, i);
      if (i.job_id) map.set(`job_${i.job_id}`, i);
    }
    return map;
  }, [interviews]);

  // Handle application detail selection for Drawer
  const handleOpenDetails = useCallback(async (app: JobApplication) => {
    setSelectedApp(app);
    setTrackLoading(true);
    try {
      const track = await candidateJobApi.getMyApplicationTrack(app.id);
      setSelectedAppTrack(track);
    } catch {
      setSelectedAppTrack(null);
    } finally {
      setTrackLoading(false);
    }
  }, []);

  const handleCloseDetails = () => {
    setSelectedApp(null);
    setSelectedAppTrack(null);
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    addToast("Application ID copied to clipboard", "info");
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleWithdraw = async (id: string) => {
    if (!window.confirm("Are you sure you want to withdraw this application? This action cannot be reversed.")) {
      return;
    }
    try {
      await candidateJobApi.withdrawApplication(id);
      setApplications((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: "withdrawn" } : a))
      );
      try {
        setDecisions(await candidateJobApi.getMyApplicationDecisions());
      } catch {
        // stale label non-critical
      }
      addToast("Application withdrawn successfully", "success");
      if (selectedApp?.id === id) {
        setSelectedApp((prev) => (prev ? { ...prev, status: "withdrawn" } : null));
      }
    } catch (err) {
      addToast(getErrorMessage(err, "Failed to withdraw application"), "error");
    }
  };

  // 6 Summary KPIs
  const stats = useMemo(() => {
    const total = applications.length;
    let inProgress = 0;
    let hired = 0;
    let rejected = 0;

    for (const app of applications) {
      const st = app.status.toLowerCase();
      if (st === "hired" || st === "selected") {
        hired++;
      } else if (st === "rejected") {
        rejected++;
      } else if (st !== "withdrawn") {
        inProgress++;
      }
    }

    const offersCount = offers.length;
    const scheduledInterviewsCount = interviews.filter(
      (i) => i.status === "scheduled" || i.status === "in_progress" || i.status === "pending"
    ).length || interviews.length;

    return {
      total,
      inProgress,
      hired,
      rejected,
      offersReceived: offersCount,
      interviewsScheduled: scheduledInterviewsCount,
    };
  }, [applications, offers, interviews]);

  // Date filtering
  const filteredByDate = useMemo(() => {
    if (dateRangeFilter === "all") return applications;
    const now = new Date().getTime();
    let days = 30;
    if (dateRangeFilter === "7d") days = 7;
    if (dateRangeFilter === "30d") days = 30;
    if (dateRangeFilter === "90d") days = 90;

    const threshold = now - days * 24 * 60 * 60 * 1000;
    return applications.filter((app) => {
      if (!app.created_at) return true;
      const appTime = new Date(app.created_at).getTime();
      return appTime >= threshold;
    });
  }, [applications, dateRangeFilter]);

  // Tab & search filtering
  const visibleApplications = useMemo(() => {
    return filteredByDate.filter((app) => {
      const st = app.status.toLowerCase();
      const hasOffer = offerByApplication.has(app.id) || offerByApplication.has(`job_${app.job_id}`);
      const hasInterview = interviewByApplication.has(app.id) || interviewByApplication.has(`job_${app.job_id}`);

      // Filter Tab matching
      if (statusFilterTab === "in_progress") {
        if (st === "hired" || st === "selected" || st === "rejected" || st === "withdrawn") return false;
      } else if (statusFilterTab === "interviews") {
        if (!hasInterview && !st.includes("interview")) return false;
      } else if (statusFilterTab === "selected_hired") {
        if (st !== "hired" && st !== "selected") return false;
      } else if (statusFilterTab === "offers") {
        if (!hasOffer && st !== "offered") return false;
      } else if (statusFilterTab === "rejected") {
        if (st !== "rejected") return false;
      } else if (statusFilterTab === "withdrawn") {
        if (st !== "withdrawn") return false;
      }

      // Search Query matching
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (app.job_title || "").toLowerCase().includes(q);
        const compMatch = (app.company || "").toLowerCase().includes(q);
        const locMatch = (app.location || "").toLowerCase().includes(q);
        const idMatch = app.id.toLowerCase().includes(q);
        if (!titleMatch && !compMatch && !locMatch && !idMatch) return false;
      }

      return true;
    });
  }, [filteredByDate, statusFilterTab, searchQuery, offerByApplication, interviewByApplication]);

  // Tab counts for badge labels
  const tabCounts = useMemo(() => {
    let inProgress = 0;
    let interviewCount = 0;
    let selectedHired = 0;
    let offerCount = 0;
    let rejected = 0;
    let withdrawn = 0;

    for (const app of applications) {
      const st = app.status.toLowerCase();
      const hasOffer = offerByApplication.has(app.id) || offerByApplication.has(`job_${app.job_id}`);
      const hasInterview = interviewByApplication.has(app.id) || interviewByApplication.has(`job_${app.job_id}`);

      if (st === "hired" || st === "selected") selectedHired++;
      else if (st === "rejected") rejected++;
      else if (st === "withdrawn") withdrawn++;
      else inProgress++;

      if (hasInterview || st.includes("interview")) interviewCount++;
      if (hasOffer || st === "offered") offerCount++;
    }

    return {
      all: applications.length,
      in_progress: inProgress,
      interviews: interviewCount,
      selected_hired: selectedHired,
      offers: offerCount,
      rejected: rejected,
      withdrawn: withdrawn,
    };
  }, [applications, offerByApplication, interviewByApplication]);

  // Lifecycle progression helper for modular card pipeline
  const getStageStatus = (
    stageKey: string,
    app: JobApplication,
    offer?: JobOffer,
    interview?: InterviewListItem
  ): "completed" | "active" | "pending" | "failed" => {
    const st = app.status.toLowerCase();

    if (stageKey === "applied") {
      return "completed";
    }

    if (stageKey === "screening") {
      if (app.screening_status === "failed") return "failed";
      if (app.screening_status === "completed") return "completed";
      if (app.screening_status === "running" || app.screening_status === "queued") return "active";
      if (st !== "applied") return "completed";
      return "active";
    }

    if (stageKey === "interview") {
      if (st === "rejected" && !interview) return "pending";
      if (st === "hired" || st === "selected" || st === "offered") return "completed";
      if (interview) {
        if (interview.status === "completed") return "completed";
        if (interview.status === "scheduled" || interview.status === "in_progress") return "active";
      }
      if (st.includes("interview")) return "active";
      if (st === "shortlisted" || st === "advanced_to_hr") return "active";
      return "pending";
    }

    if (stageKey === "decision") {
      if (st === "rejected") return "failed";
      if (st === "hired" || st === "selected" || st === "offered") return "completed";
      if (st === "shortlisted" || st === "under_review" || st === "advanced_to_hr") return "active";
      return "pending";
    }

    if (stageKey === "offer") {
      if (st === "hired") return "completed";
      if (offer) {
        if (offer.status === "accepted") return "completed";
        if (offer.status === "declined") return "failed";
        return "active";
      }
      if (st === "offered") return "active";
      return "pending";
    }

    if (stageKey === "onboarding") {
      if (st === "hired" || offer?.status === "accepted") return "completed";
      return "pending";
    }

    return "pending";
  };

  // Color badges helpers
  const getApplicationStatusBadge = (status: string, label?: string) => {
    const st = status.toLowerCase();
    let bg = "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    let dot = "bg-slate-400";

    if (st === "hired" || st === "selected") {
      bg = "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800";
      dot = "bg-emerald-500";
    } else if (st === "offered") {
      bg = "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-800";
      dot = "bg-purple-500";
    } else if (st === "rejected") {
      bg = "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800";
      dot = "bg-rose-500";
    } else if (st.includes("interview") || st === "shortlisted") {
      bg = "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800";
      dot = "bg-blue-500";
    } else if (st === "under_review") {
      bg = "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800";
      dot = "bg-amber-500";
    }

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${bg}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
        {label || status.replace(/_/g, " ")}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="h-20 bg-slate-200/70 dark:bg-slate-800/60 rounded-xl animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 bg-slate-200/70 dark:bg-slate-800/60 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-slate-200/70 dark:bg-slate-800/60 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl py-12 animate-fade-up">
        <div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/90 dark:border-rose-900/40 dark:bg-rose-950/30 p-8 text-center shadow-xs">
          <AlertCircle className="w-10 h-10 text-rose-600 dark:text-rose-400" />
          <p className="text-base font-semibold text-rose-900 dark:text-rose-300">
            Could not load your applications
          </p>
          <p className="text-sm text-rose-700 dark:text-rose-400">{error}</p>
          <Button variant="secondary" className="rounded-lg mt-2" onClick={() => void loadData(false)}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ───────────────────────────────────────────────────────────── */}
      {/* 1. PAGE HEADER                                                */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              My Applications
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
              {applications.length} Active Tracked
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track your job applications, selection progress, interviews, offers, and hiring status.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={() => void loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-[#0B1528] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-2xs"
            title="Refresh application data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
            Refresh
          </button>
          <button
            onClick={() => navigate("/candidate/jobs")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-xs"
          >
            <Briefcase className="w-3.5 h-3.5" />
            Browse More Jobs
          </button>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 2. 6 SUMMARY KPI CARDS                                        */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Total Applications */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Applications</span>
            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats.total}</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">submitted</span>
          </div>
        </div>

        {/* In Progress */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">In Progress</span>
            <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats.inProgress}</span>
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">reviewing</span>
          </div>
        </div>

        {/* Hired / Selected */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Hired</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              <BadgeCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats.hired}</span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">accepted</span>
          </div>
        </div>

        {/* Rejected */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Rejected</span>
            <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats.rejected}</span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">closed</span>
          </div>
        </div>

        {/* Offers Received */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Offers</span>
            <div className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats.offersReceived}</span>
            <span className="text-[11px] text-purple-600 dark:text-purple-400 font-medium">formal</span>
          </div>
        </div>

        {/* Interviews Scheduled */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Interviews</span>
            <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats.interviewsScheduled}</span>
            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">scheduled</span>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 3. SEARCH, STATUS TABS & DATE FILTER                          */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs font-medium no-scrollbar">
            {[
              { id: "all", label: "All Applications", count: tabCounts.all },
              { id: "in_progress", label: "In Progress", count: tabCounts.in_progress },
              { id: "interviews", label: "Interviews", count: tabCounts.interviews },
              { id: "selected_hired", label: "Selected / Hired", count: tabCounts.selected_hired },
              { id: "offers", label: "Offers", count: tabCounts.offers },
              { id: "rejected", label: "Rejected", count: tabCounts.rejected },
              { id: "withdrawn", label: "Withdrawn", count: tabCounts.withdrawn },
            ].map((tab) => {
              const active = statusFilterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilterTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors ${
                    active
                      ? "bg-blue-600 text-white font-semibold shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Date Controls */}
          <div className="flex items-center gap-2 self-stretch md:self-auto">
            {/* Search Input */}
            <div className="relative flex-1 md:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search job, company, ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Date Range Dropdown */}
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-xs text-slate-700 dark:text-slate-300 shadow-2xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Time</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 4. APPLICATION CARDS LIST                                     */}
      {/* ───────────────────────────────────────────────────────────── */}
      {visibleApplications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/20 px-6 py-16 text-center">
          <Briefcase className="w-12 h-12 text-slate-400 mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {applications.length === 0 ? "No applications yet" : "No applications found"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
            {applications.length === 0
              ? "You haven't submitted any job applications yet. Discover matching job openings and apply to start your journey."
              : "No applications match your active search and filter criteria. Try resetting your filters to see all applications."}
          </p>
          {applications.length === 0 ? (
            <button
              onClick={() => navigate("/candidate/jobs")}
              className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white shadow-xs"
            >
              Explore Job Openings
            </button>
          ) : (
            <button
              onClick={() => {
                setStatusFilterTab("all");
                setSearchQuery("");
                setDateRangeFilter("all");
              }}
              className="mt-4 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-xs font-medium text-slate-700 dark:text-slate-300 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleApplications.map((app) => {
            const decision = decisionByApplication.get(app.id) ?? null;
            const offer = offerByApplication.get(app.id) || offerByApplication.get(`job_${app.job_id}`);
            const interview = interviewByApplication.get(app.id) || interviewByApplication.get(`job_${app.job_id}`);

            // Match score calculation
            const matchScore = app.overall_match_score ?? app.score ?? null;
            const companyInitial = (app.company || "C").trim().charAt(0).toUpperCase();

            return (
              <div
                key={app.id}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 shadow-xs transition-all hover:border-blue-300 dark:hover:border-blue-700/60 hover:shadow-sm"
              >
                {/* Header row: Company initial avatar, Job details, Status Badges, Match score */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    {/* Company Initial Badge */}
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-base flex items-center justify-center shrink-0 shadow-2xs">
                      {companyInitial}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {app.job_title || "Unknown Position"}
                        </h3>
                        {app.employment_type && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                            {app.employment_type.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          {app.company || "Company"}
                        </span>
                        {app.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {app.location}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Applied {formatDate(app.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Badges Column: Match score & Distinct Status Badges */}
                  <div className="flex flex-wrap items-center sm:flex-col sm:items-end gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      {matchScore !== null && matchScore > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                          <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          {Math.round(matchScore <= 1 ? matchScore * 100 : matchScore)}% Match
                        </span>
                      )}
                      {getApplicationStatusBadge(app.status, decision?.status_label)}
                    </div>

                    {/* Independent secondary badges */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {interview && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          <Calendar className="w-3 h-3" />
                          Interview {interview.status}
                        </span>
                      )}
                      {offer && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          <Award className="w-3 h-3" />
                          Offer {offer.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 6-Stage Progress Pipeline */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5">
                    Hiring Progress
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    {LIFECYCLE_STAGES.map((stage, idx) => {
                      const stageStatus = getStageStatus(stage.key, app, offer, interview);
                      let stageBox = "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 text-slate-400";
                      let stageDot = "bg-slate-300 dark:bg-slate-700";

                      if (stageStatus === "completed") {
                        stageBox = "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400";
                        stageDot = "bg-emerald-500 text-white";
                      } else if (stageStatus === "active") {
                        stageBox = "border-blue-300 dark:border-blue-700 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 ring-1 ring-blue-400/30";
                        stageDot = "bg-blue-600 text-white animate-pulse";
                      } else if (stageStatus === "failed") {
                        stageBox = "border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400";
                        stageDot = "bg-rose-500 text-white";
                      }

                      return (
                        <div
                          key={stage.key}
                          className={`flex items-center gap-1.5 p-2 rounded-lg border text-xs font-medium ${stageBox}`}
                        >
                          <div className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] shrink-0 font-bold ${stageDot}`}>
                            {stageStatus === "completed" ? (
                              <Check className="w-2.5 h-2.5" />
                            ) : stageStatus === "failed" ? (
                              <X className="w-2.5 h-2.5" />
                            ) : (
                              idx + 1
                            )}
                          </div>
                          <span className="truncate">{stage.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Official candidate decision message banner */}
                {decision?.candidate_message && (
                  <div className="mt-3.5 rounded-lg border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/30 px-3.5 py-2.5 flex items-start gap-2.5">
                    <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        Official Decision Update
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                        {decision.candidate_message}
                      </p>
                      {decision.decided_at && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                          Decided on {formatDate(decision.decided_at)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Identification and Action Footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  {/* Application ID reference */}
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-600 dark:text-slate-300">ID:</span>
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                      {app.id.slice(0, 12)}...
                    </code>
                    <button
                      onClick={() => handleCopyId(app.id)}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                      title="Copy full Application ID"
                    >
                      {copiedId === app.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Actions Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* CRITICAL: Preserved Explanation Button */}
                    {app.status !== "withdrawn" && (
                      <button
                        onClick={() => navigate(`/candidate/applications/${app.id}/explanation`)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        How does my profile match?
                      </button>
                    )}

                    {/* CRITICAL: Preserved Status & Activity Button */}
                    <button
                      onClick={() => navigate(`/candidate/applications/${app.id}`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shadow-2xs"
                    >
                      View status &amp; activity
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {/* View Details Modal / Drawer Button */}
                    <button
                      onClick={() => void handleOpenDetails(app)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Details
                    </button>

                    {/* View Offer Button (when offer exists) */}
                    {offer && (
                      <button
                        onClick={() => navigate("/candidate/offers-onboarding")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white transition-colors shadow-2xs"
                      >
                        <Award className="w-3.5 h-3.5" />
                        View Offer
                      </button>
                    )}

                    {/* Withdraw Button */}
                    {(app.status === "applied" || app.status === "under_review") && (
                      <button
                        onClick={() => handleWithdraw(app.id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 5. APPLICATION DETAILS SLIDE-OVER DRAWER / MODAL              */}
      {/* ───────────────────────────────────────────────────────────── */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-xs flex justify-end animate-fade-in">
          <div className="relative w-full max-w-2xl bg-white dark:bg-[#0B1528] h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800 animate-slide-left">
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                  Application Details
                </span>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedApp.job_title || "Job Position"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedApp.company} &middot; Applied on {formatDate(selectedApp.created_at)}
                </p>
              </div>
              <button
                onClick={handleCloseDetails}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {trackLoading ? (
                <div className="flex items-center justify-center py-16">
                  <LoadingSpinner size="md" />
                </div>
              ) : (
                <>
                  {/* Section A: Job Information */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/40">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-blue-500" />
                      Job Information
                    </h3>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400">Job Title:</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedApp.job_title}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Company:</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedApp.company}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Location:</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedApp.location || "Remote / Undisclosed"}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Employment Type:</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                          {selectedApp.employment_type?.replace(/_/g, " ") || "Full Time"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Section B: Application & Screening Status */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-emerald-500" />
                      Application &amp; Screening
                    </h3>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400">Application ID:</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <code className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                            {selectedApp.id}
                          </code>
                          <button
                            onClick={() => handleCopyId(selectedApp.id)}
                            className="p-1 text-slate-400 hover:text-slate-600"
                            title="Copy ID"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-400">Screening Status:</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize mt-0.5">
                          {selectedApp.screening_status?.replace(/_/g, " ") || "Completed"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Match Score:</span>
                        <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {selectedApp.overall_match_score || selectedApp.score
                            ? `${Math.round(
                                (selectedApp.overall_match_score || selectedApp.score || 0) <= 1
                                  ? (selectedApp.overall_match_score || selectedApp.score || 0) * 100
                                  : (selectedApp.overall_match_score || selectedApp.score || 0)
                              )}% Overall Match`
                            : "Profile Evaluated"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Profile Match Analysis:</span>
                        <div className="mt-0.5">
                          <button
                            onClick={() => {
                              handleCloseDetails();
                              navigate(`/candidate/applications/${selectedApp.id}/explanation`);
                            }}
                            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                          >
                            View AI Match Report
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section C: Hiring Timeline */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-indigo-500" />
                      Hiring Timeline
                    </h3>
                    <div className="space-y-3">
                      {selectedAppTrack?.timeline && selectedAppTrack.timeline.length > 0 ? (
                        selectedAppTrack.timeline.map((evt, idx) => (
                          <div key={idx} className="flex items-start gap-3 text-xs">
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-600 mt-1 shrink-0" />
                            <div className="flex-1">
                              <p className="font-semibold text-slate-800 dark:text-slate-200">{evt.status_label}</p>
                              {evt.message && <p className="text-slate-500 dark:text-slate-400">{evt.message}</p>}
                              <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(evt.occurred_at)}</p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex items-start gap-3 text-xs">
                            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">Application Submitted</p>
                              <p className="text-[10px] text-slate-400">{formatDate(selectedApp.created_at)}</p>
                            </div>
                          </div>
                          {selectedApp.status !== "applied" && (
                            <div className="flex items-start gap-3 text-xs">
                              <div className="w-2.5 h-2.5 rounded-full bg-blue-500 mt-1 shrink-0" />
                              <div>
                                <p className="font-semibold text-slate-800 dark:text-slate-200">
                                  Current Status: {selectedApp.status.replace(/_/g, " ")}
                                </p>
                                <p className="text-[10px] text-slate-400">{formatDate(selectedApp.updated_at)}</p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section D: Interview Information */}
                  {(() => {
                    const interview = interviewByApplication.get(selectedApp.id) || interviewByApplication.get(`job_${selectedApp.job_id}`);
                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-purple-500" />
                          Interview Details
                        </h3>
                        {interview ? (
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-slate-400">Interview Type:</span>
                              <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                                {interview.interview_type?.replace(/_/g, " ")}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-400">Status:</span>
                              <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                                {interview.status}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-400">Scheduled Date:</span>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {formatDate(interview.scheduled_at) || "To be confirmed"}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-400">Duration:</span>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {interview.duration_minutes ? `${interview.duration_minutes} mins` : "45 mins"}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No interview has been scheduled yet for this application.
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Section E: Offer Information */}
                  {(() => {
                    const offer = offerByApplication.get(selectedApp.id) || offerByApplication.get(`job_${selectedApp.job_id}`);
                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-emerald-500" />
                          Offer &amp; Compensation
                        </h3>
                        {offer ? (
                          <div className="space-y-3 text-xs">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <span className="text-slate-400">Designation:</span>
                                <p className="font-semibold text-slate-800 dark:text-slate-200">{offer.designation}</p>
                              </div>
                              <div>
                                <span className="text-slate-400">Offered Salary:</span>
                                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {offer.currency} {Number(offer.offered_salary).toLocaleString()} / year
                                </p>
                              </div>
                              <div>
                                <span className="text-slate-400">Status:</span>
                                <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                                  {offer.status}
                                </p>
                              </div>
                              <div>
                                <span className="text-slate-400">Joining Date:</span>
                                <p className="font-semibold text-slate-800 dark:text-slate-200">
                                  {formatDate(offer.joining_date) || "Upon Agreement"}
                                </p>
                              </div>
                            </div>
                            <div className="pt-2">
                              <button
                                onClick={() => {
                                  handleCloseDetails();
                                  navigate("/candidate/offers-onboarding");
                                }}
                                className="w-full py-2 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs text-center shadow-xs"
                              >
                                View Formal Offer Letter in Onboarding Portal &rarr;
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No offer extended yet.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-2">
              <button
                onClick={() => {
                  handleCloseDetails();
                  navigate(`/candidate/applications/${selectedApp.id}`);
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-slate-700 dark:text-slate-200 shadow-2xs hover:bg-slate-50"
              >
                Full Status &amp; Activity Page &rarr;
              </button>
              <button
                onClick={handleCloseDetails}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-xs"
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
