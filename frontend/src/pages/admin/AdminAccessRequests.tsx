import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Sparkles,
  Search,
  RefreshCw,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Check,
  X,
  ShieldCheck,
  AlertCircle,
  Mail,
  UserCheck,
  Inbox,
  ExternalLink,
} from "lucide-react";

import {
  accessRequestsApi,
  type AccessRequest,
  type AccessRequestStats,
} from "../../api/accessRequests";
import { formatDate, formatDateTime, formatTimeAgo } from "../../utils/dateTime";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";

// Status configuration metadata
const STATUS_CONFIG: Record<
  string,
  { label: string; badgeClass: string; icon: typeof Clock }
> = {
  pending_email_verification: {
    label: "Awaiting Email",
    badgeClass: "bg-amber-950/40 text-amber-300 border-amber-800/60",
    icon: Mail,
  },
  email_verified: {
    label: "Email Verified",
    badgeClass: "bg-sky-950/40 text-sky-300 border-sky-800/60",
    icon: CheckCircle2,
  },
  pending_admin_approval: {
    label: "Needs Review",
    badgeClass: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    icon: Clock,
  },
  approved: {
    label: "Approved",
    badgeClass: "bg-emerald-950/40 text-emerald-300 border-emerald-800/60",
    icon: CheckCircle2,
  },
  account_activation_pending: {
    label: "Activation Pending",
    badgeClass: "bg-blue-950/40 text-blue-300 border-blue-800/60",
    icon: Sparkles,
  },
  rejected: {
    label: "Rejected",
    badgeClass: "bg-rose-950/40 text-rose-300 border-rose-800/60",
    icon: XCircle,
  },
  activated: {
    label: "Activated",
    badgeClass: "bg-purple-950/40 text-purple-300 border-purple-800/60",
    icon: UserCheck,
  },
  expired: {
    label: "Expired",
    badgeClass: "bg-slate-800/60 text-slate-400 border-slate-700/60",
    icon: AlertCircle,
  },
};

export function AdminAccessRequests() {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [stats, setStats] = useState<AccessRequestStats>({
    total: 0,
    needs_review: 0,
    approved: 0,
    rejected: 0,
    activated: 0,
  });
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters & Pagination State
  const [activeTab, setActiveTab] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [currentPage, setCurrentPage] = useState(0);
  const pageSize = 15;

  // Selection for Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkActionRole, setBulkActionRole] = useState<"hr_manager" | "recruiter">("recruiter");
  const [bulkApproveModalOpen, setBulkApproveModalOpen] = useState(false);
  const [bulkRejectModalOpen, setBulkRejectModalOpen] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState("");
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);

  // Modals / Details Drawer State
  const [detailRequest, setDetailRequest] = useState<AccessRequest | null>(null);
  const [singleApproveModal, setSingleApproveModal] = useState<AccessRequest | null>(null);
  const [singleApproveRole, setSingleApproveRole] = useState<"hr_manager" | "recruiter">("recruiter");
  const [singleRejectModal, setSingleRejectModal] = useState<AccessRequest | null>(null);
  const [singleRejectReason, setSingleRejectReason] = useState("");
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  // Fetch Requests & Statistics
  const loadData = async (showRefreshIndicator = false) => {
    if (showRefreshIndicator) setIsRefreshing(true);
    else setIsLoading(true);
    setErrorMessage(null);

    try {
      const statusFilter =
        activeTab === "all" ? undefined : activeTab;

      const res = await accessRequestsApi.list({
        status: statusFilter,
        role: selectedRole || undefined,
        search: searchQuery.trim() || undefined,
        sort: sortOrder,
        offset: currentPage * pageSize,
        limit: pageSize,
      });

      setRequests(res.requests || []);
      setTotalCount(res.total || 0);
      if (res.stats) {
        setStats(res.stats);
      }
    } catch (err: unknown) {
      console.error("Failed to load access requests:", err);
      setErrorMessage("Unable to fetch access requests. Please check connection and permissions.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeTab, selectedRole, sortOrder, currentPage]);

  // Debounced Search Effect
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(0);
      loadData();
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle Quick / Single Approve
  const handleConfirmSingleApprove = async () => {
    if (!singleApproveModal) return;
    setIsActionSubmitting(true);
    try {
      await accessRequestsApi.approve(singleApproveModal.id, singleApproveRole);
      setSingleApproveModal(null);
      if (detailRequest?.id === singleApproveModal.id) {
        setDetailRequest(null);
      }
      loadData(true);
    } catch (err: unknown) {
      console.error("Failed to approve access request:", err);
      alert("Error approving access request. Please verify status and try again.");
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Handle Quick / Single Reject
  const handleConfirmSingleReject = async () => {
    if (!singleRejectModal) return;
    setIsActionSubmitting(true);
    try {
      await accessRequestsApi.reject(singleRejectModal.id, singleRejectReason || undefined);
      setSingleRejectModal(null);
      setSingleRejectReason("");
      if (detailRequest?.id === singleRejectModal.id) {
        setDetailRequest(null);
      }
      loadData(true);
    } catch (err: unknown) {
      console.error("Failed to reject access request:", err);
      alert("Error rejecting access request. Please try again.");
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Handle Bulk Approve
  const handleConfirmBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setIsProcessingBulk(true);
    try {
      await accessRequestsApi.bulkApprove(selectedIds, bulkActionRole);
      setBulkApproveModalOpen(false);
      setSelectedIds([]);
      loadData(true);
    } catch (err: unknown) {
      console.error("Failed to bulk approve:", err);
      alert("Bulk approval encountered an issue. Some requests may require individual review.");
    } finally {
      setIsProcessingBulk(false);
    }
  };

  // Handle Bulk Reject
  const handleConfirmBulkReject = async () => {
    if (selectedIds.length === 0) return;
    setIsProcessingBulk(true);
    try {
      await accessRequestsApi.bulkReject(selectedIds, bulkRejectReason || undefined);
      setBulkRejectModalOpen(false);
      setBulkRejectReason("");
      setSelectedIds([]);
      loadData(true);
    } catch (err: unknown) {
      console.error("Failed to bulk reject:", err);
      alert("Bulk rejection encountered an issue. Please try again.");
    } finally {
      setIsProcessingBulk(false);
    }
  };

  // Checkbox helpers
  const handleToggleSelectAll = () => {
    const pendingRequests = requests.filter((r) => r.status === "pending_admin_approval");
    if (selectedIds.length === pendingRequests.length && pendingRequests.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingRequests.map((r) => r.id));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const clearAllFilters = () => {
    setActiveTab("all");
    setSearchQuery("");
    setSelectedRole("");
    setSortOrder("newest");
    setCurrentPage(0);
  };

  const isFilteringActive =
    activeTab !== "all" || searchQuery.trim().length > 0 || selectedRole !== "";

  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <div className="space-y-6 animate-fade-in text-slate-900 dark:text-slate-100 pb-16">
      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 1. PAGE HEADER                                                    */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shadow-xs">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Access Requests
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Review, approve and manage user registration and platform access requests.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => loadData(true)}
            disabled={isRefreshing || isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0D1B33] hover:bg-slate-50 dark:hover:bg-[#122441] border border-slate-200 dark:border-[#203858] rounded-xl transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
            title="Refresh records"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-blue-500 dark:text-blue-400 ${
                isRefreshing ? "animate-spin" : ""
              }`}
            />
            <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          <Link
            to="/admin/users"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs"
          >
            <Users className="h-3.5 w-3.5" />
            <span>User Management</span>
          </Link>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 2. SUMMARY STATISTIC CARDS (5 REAL METRIC CARDS)                  */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Total Requests (Blue) */}
        <div
          onClick={() => {
            setActiveTab("all");
            setCurrentPage(0);
          }}
          className={`p-4 rounded-2xl bg-white dark:bg-[#0D1B33] border transition-all cursor-pointer shadow-xs ${
            activeTab === "all"
              ? "border-blue-500 ring-2 ring-blue-500/20"
              : "border-slate-200 dark:border-[#203858] hover:border-blue-400 dark:hover:border-blue-500/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Requests
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-500/20">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {stats.total.toLocaleString()}
            </span>
            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">Platform Total</span>
          </div>
        </div>

        {/* Card 2: Needs Review (Amber) */}
        <div
          onClick={() => {
            setActiveTab("needs_review");
            setCurrentPage(0);
          }}
          className={`p-4 rounded-2xl bg-white dark:bg-[#0D1B33] border transition-all cursor-pointer shadow-xs ${
            activeTab === "needs_review"
              ? "border-amber-500 ring-2 ring-amber-500/20"
              : "border-slate-200 dark:border-[#203858] hover:border-amber-400 dark:hover:border-amber-500/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
              Needs Review
            </span>
            <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {stats.needs_review.toLocaleString()}
            </span>
            <span className="text-[10px] text-amber-600/80 dark:text-amber-300/80 font-medium">Pending Action</span>
          </div>
        </div>

        {/* Card 3: Approved (Green) */}
        <div
          onClick={() => {
            setActiveTab("approved");
            setCurrentPage(0);
          }}
          className={`p-4 rounded-2xl bg-white dark:bg-[#0D1B33] border transition-all cursor-pointer shadow-xs ${
            activeTab === "approved"
              ? "border-emerald-500 ring-2 ring-emerald-500/20"
              : "border-slate-200 dark:border-[#203858] hover:border-emerald-400 dark:hover:border-emerald-500/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
              Approved
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.approved.toLocaleString()}
            </span>
            <span className="text-[10px] text-emerald-600/80 dark:text-emerald-300/80 font-medium">Tokens Issued</span>
          </div>
        </div>

        {/* Card 4: Rejected (Red) */}
        <div
          onClick={() => {
            setActiveTab("rejected");
            setCurrentPage(0);
          }}
          className={`p-4 rounded-2xl bg-white dark:bg-[#0D1B33] border transition-all cursor-pointer shadow-xs ${
            activeTab === "rejected"
              ? "border-rose-500 ring-2 ring-rose-500/20"
              : "border-slate-200 dark:border-[#203858] hover:border-rose-400 dark:hover:border-rose-500/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-300">
              Rejected
            </span>
            <div className="h-8 w-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/20">
              <XCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">
              {stats.rejected.toLocaleString()}
            </span>
            <span className="text-[10px] text-rose-600/80 dark:text-rose-300/80 font-medium">Declined</span>
          </div>
        </div>

        {/* Card 5: Activated (Purple) */}
        <div
          onClick={() => {
            setActiveTab("activated");
            setCurrentPage(0);
          }}
          className={`p-4 rounded-2xl bg-white dark:bg-[#0D1B33] border transition-all cursor-pointer shadow-xs ${
            activeTab === "activated"
              ? "border-purple-500 ring-2 ring-purple-500/20"
              : "border-slate-200 dark:border-[#203858] hover:border-purple-400 dark:hover:border-purple-500/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-300">
              Activated
            </span>
            <div className="h-8 w-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-500/20">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-purple-600 dark:text-purple-400">
              {stats.activated.toLocaleString()}
            </span>
            <span className="text-[10px] text-purple-600/80 dark:text-purple-300/80 font-medium">Live Accounts</span>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 3. TOOLBAR: TABS, SEARCH, FILTERS & BULK ACTIONS                  */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl p-4 space-y-4 shadow-xs">
        {/* Row 1: Status Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#203858] pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "All Requests", count: stats.total },
              { id: "needs_review", label: "Needs Review", count: stats.needs_review },
              { id: "approved", label: "Approved", count: stats.approved },
              { id: "rejected", label: "Rejected", count: stats.rejected },
              { id: "activated", label: "Activated", count: stats.activated },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setCurrentPage(0);
                    setSelectedIds([]);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#122441]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 dark:bg-[#122441] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#203858]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Clear Filter */}
          {isFilteringActive && (
            <button
              onClick={clearAllFilters}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Row 2: Search & Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Search Box */}
          <div className="md:col-span-5 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by candidate name, email, or company..."
              className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-900 dark:text-white text-xs rounded-xl pl-9 pr-3.5 py-2.5 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all"
            />
          </div>

          {/* Role Filter */}
          <div className="md:col-span-3">
            <select
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value);
                setCurrentPage(0);
              }}
              className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-800 dark:text-white text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">All Requested Roles</option>
              <option value="hr_manager">HR Manager</option>
              <option value="recruiter">Recruiter</option>
            </select>
          </div>

          {/* Sort Order */}
          <div className="md:col-span-2">
            <select
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as "newest" | "oldest");
                setCurrentPage(0);
              }}
              className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-800 dark:text-white text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>

          {/* Results Count Meta */}
          <div className="md:col-span-2 text-right text-xs text-slate-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-slate-900 dark:text-white">{requests.length}</strong> of{" "}
              <strong className="text-slate-900 dark:text-white">{totalCount}</strong>
            </span>
          </div>
        </div>

        {/* Bulk Action Bar (Visible when items selected) */}
        {selectedIds.length > 0 && (
          <div className="bg-blue-950/40 border border-blue-800/60 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-blue-200">
                {selectedIds.length} request(s) selected
              </span>
              <button
                onClick={() => setSelectedIds([])}
                className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setBulkApproveModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Bulk Approve</span>
              </button>
              <button
                onClick={() => setBulkRejectModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Bulk Reject</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 4. ACCESS REQUESTS DATA TABLE                                     */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center space-y-3">
            <LoadingSpinner size="lg" />
            <p className="text-xs text-slate-500 dark:text-slate-400">Loading access requests from database...</p>
          </div>
        ) : errorMessage ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="h-10 w-10 text-rose-500 dark:text-rose-400 mx-auto" />
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-300">{errorMessage}</p>
            <button
              onClick={() => loadData()}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] text-xs font-semibold text-slate-800 dark:text-slate-200 rounded-xl dark:hover:bg-[#1A3158]"
            >
              Try Again
            </button>
          </div>
        ) : requests.length === 0 ? (
          /* ═════════════════════════════════════════════════════════════ */
          /* 5. PROFESSIONAL EMPTY STATE                                   */
          /* ═════════════════════════════════════════════════════════════ */
          <div className="py-16 px-6 text-center max-w-xl mx-auto space-y-4">
            <div className="h-16 w-16 rounded-2xl bg-blue-600/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto shadow-xs">
              <Inbox className="h-8 w-8" />
            </div>

            {isFilteringActive ? (
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  No requests match your selected filters.
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Try clearing your search term, role filter, or status tab to view all access requests.
                </p>
                <button
                  onClick={clearAllFilters}
                  className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    No access requests yet
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    New user registration and team access requests will appear here when submitted via the platform onboarding portal.
                  </p>
                </div>

                {/* Workflow Explainer */}
                <div className="bg-slate-50 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] rounded-xl p-4 text-left space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block">
                    Access Request Lifecycle
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="bg-white dark:bg-[#0D1B33] p-2.5 rounded-lg border border-slate-200 dark:border-[#203858]">
                      <span className="text-blue-600 dark:text-blue-400 font-bold block mb-1">1. Submit</span>
                      <p className="text-slate-500 dark:text-slate-400 text-[10px]">
                        Applicant submits details at /request-access
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#0D1B33] p-2.5 rounded-lg border border-slate-200 dark:border-[#203858]">
                      <span className="text-sky-600 dark:text-sky-400 font-bold block mb-1">2. Verify</span>
                      <p className="text-slate-500 dark:text-slate-400 text-[10px]">
                        Company email link verified by applicant
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#0D1B33] p-2.5 rounded-lg border border-slate-200 dark:border-[#203858]">
                      <span className="text-amber-600 dark:text-amber-400 font-bold block mb-1">3. Review</span>
                      <p className="text-slate-500 dark:text-slate-400 text-[10px]">
                        Appears here for Super Admin approval
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#0D1B33] p-2.5 rounded-lg border border-slate-200 dark:border-[#203858]">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold block mb-1">4. Activate</span>
                      <p className="text-slate-500 dark:text-slate-400 text-[10px]">
                        Token dispatched; account activated
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => loadData(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] dark:hover:bg-[#1A3158] text-slate-800 dark:text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                    <span>Check Again</span>
                  </button>
                  <Link
                    to="/admin/users"
                    className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                  >
                    <span>View Registered Users</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#122441]/80 border-b border-slate-200 dark:border-[#203858] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        selectedIds.length > 0 &&
                        selectedIds.length ===
                          requests.filter((r) => r.status === "pending_admin_approval").length
                      }
                      onChange={handleToggleSelectAll}
                      className="rounded border-[#203858] bg-[#0D1B33] text-blue-600 focus:ring-0 cursor-pointer"
                      title="Select all pending"
                    />
                  </th>
                  <th className="py-3.5 px-4">Applicant</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Requested Role</th>
                  <th className="py-3.5 px-4">Organization</th>
                  <th className="py-3.5 px-4">Submitted</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#203858]/60">
                {requests.map((req) => {
                  const statusInfo =
                    STATUS_CONFIG[req.status] || {
                      label: req.status,
                      badgeClass: "bg-slate-800 text-slate-300 border-slate-700",
                      icon: Clock,
                    };
                  const StatusIcon = statusInfo.icon;
                  const isPending = req.status === "pending_admin_approval";
                  const isSelected = selectedIds.includes(req.id);

                  return (
                    <tr
                      key={req.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-[#122441]/50 transition-colors ${
                        isSelected ? "bg-blue-50/60 dark:bg-blue-950/20" : ""
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          disabled={!isPending}
                          checked={isSelected}
                          onChange={() => handleToggleSelectOne(req.id)}
                          className="rounded border-slate-300 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-blue-600 focus:ring-0 disabled:opacity-30 cursor-pointer"
                        />
                      </td>

                      {/* User Avatar + Name */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0">
                            {req.full_name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white block">
                              {req.full_name}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                              ID: {req.id.slice(0, 8)}...
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                        {req.email}
                      </td>

                      {/* Requested Role */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 dark:bg-[#122441] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-[#203858]">
                          {req.requested_role === "hr_manager"
                            ? "HR Manager"
                            : req.requested_role === "recruiter"
                            ? "Recruiter"
                            : req.approved_role || "Pending Role"}
                        </span>
                      </td>

                      {/* Organization */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[140px] font-medium">
                            {req.organization_name || "Platform / Organization"}
                          </span>
                        </div>
                      </td>

                      {/* Submitted Date */}
                      <td className="py-3.5 px-4">
                        <span className="text-slate-800 dark:text-slate-300 block">
                          {formatDate(req.created_at)}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {formatTimeAgo(req.created_at)}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${statusInfo.badgeClass}`}
                        >
                          <StatusIcon className="h-3 w-3" />
                          <span>{statusInfo.label}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setDetailRequest(req)}
                            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-[#122441] dark:hover:bg-[#1A3158] border border-slate-200 dark:border-[#203858] rounded-lg transition-colors cursor-pointer"
                            title="View full request details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {isPending && (
                            <>
                              <button
                                onClick={() => {
                                  setSingleApproveModal(req);
                                  setSingleApproveRole(
                                    (req.requested_role as "hr_manager" | "recruiter") || "recruiter"
                                  );
                                }}
                                className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:text-white bg-emerald-50 hover:bg-emerald-600 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-lg transition-colors cursor-pointer"
                                title="Approve Request"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setSingleRejectModal(req);
                                  setSingleRejectReason("");
                                }}
                                className="p-1.5 text-rose-600 dark:text-rose-400 hover:text-white bg-rose-50 hover:bg-rose-600 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg transition-colors cursor-pointer"
                                title="Reject Request"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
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

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#203858] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-transparent">
            <div>
              <span>
                Page <strong className="text-slate-900 dark:text-white">{currentPage + 1}</strong> of{" "}
                <strong className="text-slate-900 dark:text-white">{totalPages}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                disabled={currentPage === 0 || isLoading}
                className="px-2.5 py-1.5 bg-white dark:bg-[#122441] border border-slate-300 dark:border-[#203858] rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={currentPage >= totalPages - 1 || isLoading}
                className="px-2.5 py-1.5 bg-white dark:bg-[#122441] border border-slate-300 dark:border-[#203858] rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 5. REQUEST DETAILS DRAWER / MODAL                                 */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {detailRequest && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="bg-slate-50 dark:bg-[#0B1730] px-6 py-4 border-b border-slate-200 dark:border-[#203858] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold">
                  {detailRequest.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {detailRequest.full_name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {detailRequest.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDetailRequest(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#122441] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* Status Banner */}
              <div className="flex items-center justify-between bg-slate-50 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] p-3.5 rounded-xl">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Current Status</span>
                  <span className="font-bold text-slate-900 dark:text-white text-sm capitalize">
                    {detailRequest.status.replace(/_/g, " ")}
                  </span>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                    STATUS_CONFIG[detailRequest.status]?.badgeClass || "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-white"
                  }`}
                >
                  {STATUS_CONFIG[detailRequest.status]?.label || detailRequest.status}
                </span>
              </div>

              {/* User Information Grid */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  User Information
                </h4>
                <div className="grid grid-cols-2 gap-3 bg-slate-50/70 dark:bg-[#122441]/60 border border-slate-200 dark:border-[#203858] p-3.5 rounded-xl">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Full Name</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{detailRequest.full_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Registered Email</span>
                    <span className="font-semibold text-slate-900 dark:text-white font-mono">{detailRequest.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Requested Role</span>
                    <span className="font-semibold text-blue-600 dark:text-blue-300">
                      {detailRequest.requested_role === "hr_manager"
                        ? "HR Manager"
                        : detailRequest.requested_role === "recruiter"
                        ? "Recruiter"
                        : "General Access"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Approved Role</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-300">
                      {detailRequest.approved_role || "Pending Evaluation"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Organization Information Grid */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Organization Information
                </h4>
                <div className="grid grid-cols-2 gap-3 bg-slate-50/70 dark:bg-[#122441]/60 border border-slate-200 dark:border-[#203858] p-3.5 rounded-xl">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Organization Name</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {detailRequest.organization_name || "Platform Organization"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Organization ID</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 text-[10px]">
                      {detailRequest.organization_id}
                    </span>
                  </div>
                </div>
              </div>

              {/* Request Metadata Grid */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Request Metadata & Audit
                </h4>
                <div className="grid grid-cols-2 gap-3 bg-slate-50/70 dark:bg-[#122441]/60 border border-slate-200 dark:border-[#203858] p-3.5 rounded-xl">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Request Identifier</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 text-[10px]">
                      {detailRequest.id}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Registration Date</span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {formatDateTime(detailRequest.created_at)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Email Verified At</span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {detailRequest.email_verified_at
                        ? formatDateTime(detailRequest.email_verified_at)
                        : "Not verified yet"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Reviewed At</span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {detailRequest.reviewed_at
                        ? formatDateTime(detailRequest.reviewed_at)
                        : "Pending admin review"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Rejection Reason (If present) */}
              {detailRequest.rejection_reason && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl space-y-1">
                  <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                    Recorded Rejection Reason:
                  </span>
                  <p className="text-rose-900 dark:text-slate-200 text-xs">{detailRequest.rejection_reason}</p>
                </div>
              )}
            </div>

            {/* Footer Action Buttons */}
            <div className="bg-slate-50 dark:bg-[#0B1730] px-6 py-4 border-t border-slate-200 dark:border-[#203858] flex items-center justify-between">
              <button
                onClick={() => setDetailRequest(null)}
                className="px-4 py-2 bg-white dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close Drawer
              </button>

              {detailRequest.status === "pending_admin_approval" && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSingleRejectModal(detailRequest);
                      setSingleRejectReason("");
                    }}
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-600/20 dark:hover:bg-rose-600 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:text-rose-800 dark:hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Reject Request
                  </button>
                  <button
                    onClick={() => {
                      setSingleApproveModal(detailRequest);
                      setSingleApproveRole(
                        (detailRequest.requested_role as "hr_manager" | "recruiter") || "recruiter"
                      );
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    Approve Request
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 6. SINGLE APPROVE MODAL                                           */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {singleApproveModal && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl space-y-4 p-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Approve Access Request</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {singleApproveModal.full_name} ({singleApproveModal.email})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Confirming approval will issue a secure 7-day activation token to the applicant. Choose the official organizational role to assign:
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                Assign System Role *
              </label>
              <select
                value={singleApproveRole}
                onChange={(e) =>
                  setSingleApproveRole(e.target.value as "hr_manager" | "recruiter")
                }
                className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-900 dark:text-white text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="recruiter">Recruiter (Screening, Sourcing, Interviews)</option>
                <option value="hr_manager">HR Manager (Recruitment Oversight, Offers, Team)</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#203858]">
              <button
                type="button"
                onClick={() => setSingleApproveModal(null)}
                disabled={isActionSubmitting}
                className="px-4 py-2 bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSingleApprove}
                disabled={isActionSubmitting}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isActionSubmitting ? "Approving..." : "Confirm & Send Activation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 7. SINGLE REJECT MODAL                                            */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {singleRejectModal && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl space-y-4 p-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-600/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center">
                <XCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Reject Access Request</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {singleRejectModal.full_name} ({singleRejectModal.email})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to decline this access request? You may specify an optional administrative reason:
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                Rejection Reason (Optional)
              </label>
              <textarea
                value={singleRejectReason}
                onChange={(e) => setSingleRejectReason(e.target.value)}
                placeholder="e.g. Unverified organizational affiliation, duplicate account, etc."
                rows={3}
                className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-900 dark:text-white text-xs rounded-xl p-3 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#203858]">
              <button
                type="button"
                onClick={() => setSingleRejectModal(null)}
                disabled={isActionSubmitting}
                className="px-4 py-2 bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSingleReject}
                disabled={isActionSubmitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isActionSubmitting ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 8. BULK APPROVE MODAL                                             */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {bulkApproveModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl space-y-4 p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span>Bulk Approve ({selectedIds.length}) Requests</span>
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              You are about to approve <strong>{selectedIds.length}</strong> selected access requests. Each approved applicant will receive an activation email link.
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                Assign Role to All Selected
              </label>
              <select
                value={bulkActionRole}
                onChange={(e) =>
                  setBulkActionRole(e.target.value as "hr_manager" | "recruiter")
                }
                className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-900 dark:text-white text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="recruiter">Recruiter</option>
                <option value="hr_manager">HR Manager</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#203858]">
              <button
                type="button"
                onClick={() => setBulkApproveModalOpen(false)}
                disabled={isProcessingBulk}
                className="px-4 py-2 bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkApprove}
                disabled={isProcessingBulk}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isProcessingBulk ? "Processing..." : "Approve Selected"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════ */}
      {/* 9. BULK REJECT MODAL                                              */}
      {/* ═════════════════════════════════════════════════════════════════ */}
      {bulkRejectModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl space-y-4 p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              <span>Bulk Reject ({selectedIds.length}) Requests</span>
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to reject <strong>{selectedIds.length}</strong> selected access requests?
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                Rejection Reason (Optional)
              </label>
              <textarea
                value={bulkRejectReason}
                onChange={(e) => setBulkRejectReason(e.target.value)}
                placeholder="Reason applied to all selected requests..."
                rows={3}
                className="w-full bg-slate-50 dark:bg-[#122441] border border-slate-300 dark:border-[#203858] text-slate-900 dark:text-white text-xs rounded-xl p-3 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#203858]">
              <button
                type="button"
                onClick={() => setBulkRejectModalOpen(false)}
                disabled={isProcessingBulk}
                className="px-4 py-2 bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkReject}
                disabled={isProcessingBulk}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isProcessingBulk ? "Processing..." : "Reject Selected"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
