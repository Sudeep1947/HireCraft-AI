import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  Ban,
  Building2,
  RefreshCw,
  Eye,
  Edit2,
  X,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { useAuth } from "../../hooks/useAuth";
import { dashboardApi } from "../../api/dashboard";
import type {
  AdminUserItem,
  AdminUserStats,
  AdminUserDetails,
} from "../../api/dashboard";
import { formatDate, formatDateTime } from "../../utils/dateTime";

const ROLE_CONFIG: Record<string, { label: string; badgeClass: string }> = {
  super_admin: { label: "Super Admin", badgeClass: "bg-purple-50 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/40" },
  admin: { label: "Super Admin", badgeClass: "bg-purple-50 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/40" },
  organization_admin: { label: "Org Admin", badgeClass: "bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40" },
  hr_manager: { label: "HR Manager", badgeClass: "bg-sky-50 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40" },
  hr: { label: "HR Manager", badgeClass: "bg-sky-50 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40" },
  recruiter: { label: "Recruiter", badgeClass: "bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40" },
  candidate: { label: "Candidate", badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700" },
};

function getRoleBadge(role: string) {
  const cfg = ROLE_CONFIG[role] || { label: role, badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700" };
  return (
    <span
      key={role}
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium border ${cfg.badgeClass}`}
    >
      {cfg.label}
    </span>
  );
}

export function UserManagement() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filters & Pagination State
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [roleFilter, setRoleFilter] = useState(searchParams.get("role") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [sortBy, setSortBy] = useState(searchParams.get("sort_by") || "newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Data State
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<AdminUserStats>({
    total_users: 0,
    active_users: 0,
    pending_approval: 0,
    suspended_users: 0,
    role_breakdown: {},
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals & Drawers
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetails, setUserDetails] = useState<AdminUserDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);
  const [editForm, setEditForm] = useState({ full_name: "", email: "", roles: [] as string[] });
  const [savingEdit, setSavingEdit] = useState(false);

  const [statusModalUser, setStatusModalUser] = useState<AdminUserItem | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load Users
  const loadUsers = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await dashboardApi.getAdminUsersPaginated({
          page,
          page_size: pageSize,
          q: debouncedSearch || undefined,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          sort_by: sortBy,
        });

        setUsers(res.items);
        setTotal(res.total);
        setTotalPages(res.total_pages);
        setStats(res.stats);
      } catch {
        addToast("Failed to load users", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, pageSize, debouncedSearch, roleFilter, statusFilter, sortBy, addToast]
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Sync state to URL params
  useEffect(() => {
    const p = new URLSearchParams();
    if (debouncedSearch) p.set("q", debouncedSearch);
    if (roleFilter) p.set("role", roleFilter);
    if (statusFilter) p.set("status", statusFilter);
    if (sortBy !== "newest") p.set("sort_by", sortBy);
    setSearchParams(p, { replace: true });
  }, [debouncedSearch, roleFilter, statusFilter, sortBy, setSearchParams]);

  // View User Details
  const handleViewDetails = async (userId: string) => {
    setSelectedUserId(userId);
    setDetailsLoading(true);
    try {
      const details = await dashboardApi.getAdminUserDetail(userId);
      setUserDetails(details);
    } catch {
      addToast("Failed to load user details", "error");
      setSelectedUserId(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (user: AdminUserItem) => {
    setEditingUser(user);
    setEditForm({
      full_name: user.full_name,
      email: user.email,
      roles: [...user.roles],
    });
  };

  // Submit Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    try {
      await dashboardApi.updateAdminUser(editingUser.id, editForm);
      addToast("User updated successfully", "success");
      setEditingUser(null);
      loadUsers(true);
      if (selectedUserId === editingUser.id) {
        handleViewDetails(editingUser.id);
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || "Failed to update user";
      addToast(msg, "error");
    } finally {
      setSavingEdit(false);
    }
  };

  // Open Suspend / Reactivate Modal
  const handleOpenStatusModal = (user: AdminUserItem) => {
    setStatusModalUser(user);
    setStatusReason("");
  };

  // Submit Status Change
  const handleConfirmStatusChange = async () => {
    if (!statusModalUser) return;
    const isCurrentlyActive = statusModalUser.is_active && statusModalUser.account_status !== "suspended";
    const nextStatus = isCurrentlyActive ? "suspended" : "active";

    setUpdatingStatus(true);
    try {
      await dashboardApi.updateAdminUserStatus(statusModalUser.id, nextStatus, statusReason);
      addToast(
        `User ${isCurrentlyActive ? "suspended" : "reactivated"} successfully`,
        "success"
      );
      setStatusModalUser(null);
      loadUsers(true);
      if (selectedUserId === statusModalUser.id) {
        handleViewDetails(statusModalUser.id);
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || "Failed to change user status";
      addToast(msg, "error");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const isSelf = (targetUserId: string) => currentUser?.id === targetUserId;

  return (
    <div className="space-y-6 animate-fade-up text-slate-900 dark:text-slate-100 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              User Management
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Users className="h-3.5 w-3.5" /> Platform Directory
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Comprehensive platform-wide user directory, role governance, account statuses and audit activity.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => loadUsers(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152a4e] hover:border-blue-400 dark:hover:border-blue-500/50 transition-all shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 text-blue-500 dark:text-blue-400 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* 4 Real-time KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setStatusFilter("");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-5 border transition-all shadow-xs ${
            statusFilter === ""
              ? "bg-white dark:bg-[#0D1B33] border-blue-500 ring-2 ring-blue-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#0D1B33]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
              Total Users
            </span>
            <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {stats.total_users}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">All registered platform accounts</p>
          </div>
        </div>

        {/* Active Users */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setStatusFilter("active");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-5 border transition-all shadow-xs ${
            statusFilter === "active"
              ? "bg-white dark:bg-[#0D1B33] border-emerald-500 ring-2 ring-emerald-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#0D1B33]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-emerald-600 dark:text-emerald-400">
              Active Users
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.active_users}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Active and verified accounts</p>
          </div>
        </div>

        {/* Pending Approval */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setStatusFilter("pending");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-5 border transition-all shadow-xs ${
            statusFilter === "pending"
              ? "bg-white dark:bg-[#0D1B33] border-amber-500 ring-2 ring-amber-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#0D1B33]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-amber-600 dark:text-amber-400">
              Pending Approval
            </span>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400">
              {stats.pending_approval}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Awaiting activation or verification</p>
          </div>
        </div>

        {/* Suspended / Inactive */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setStatusFilter("suspended");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-5 border transition-all shadow-xs ${
            statusFilter === "suspended"
              ? "bg-white dark:bg-[#0D1B33] border-red-500 ring-2 ring-red-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#0D1B33]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-rose-600 dark:text-rose-400">
              Suspended
            </span>
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              <Ban className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 dark:text-rose-400">
              {stats.suspended_users}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Accounts restricted by admin</p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 shadow-xs">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or role..."
              className="w-full rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Role Filter */}
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="organization_admin">Org Admin</option>
              <option value="hr_manager">HR Manager</option>
              <option value="recruiter">Recruiter</option>
              <option value="candidate">Candidate</option>
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="inactive">Inactive</option>
            </select>

            {/* Sort Order */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name_asc">Name (A-Z)</option>
              <option value="name_desc">Name (Z-A)</option>
            </select>

            {/* Page Size */}
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Data Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] overflow-hidden shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <LoadingSpinner size="lg" />
            <p className="mt-4 text-sm text-slate-400">Loading user directory...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-4">
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-400 mb-3">
              <Users className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">No users match your criteria</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
              Try adjusting your search terms, role filters, or status selections.
            </p>
            {(search || roleFilter || statusFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setRoleFilter("");
                  setStatusFilter("");
                  setPage(1);
                }}
                className="mt-4 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500 underline cursor-pointer"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
              <thead className="bg-slate-50 dark:bg-[#0A162B] text-xs uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-[#203858]">
                <tr>
                  <th scope="col" className="px-6 py-4 font-semibold">User</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Roles</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Organization</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Account Status</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Joined Date</th>
                  <th scope="col" className="px-6 py-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1B2F4D]">
                {users.map((user) => {
                  const isActive = user.is_active && user.account_status !== "suspended";
                  const isSuspended = user.account_status === "suspended";
                  const isPending = user.account_status === "pending" || !user.is_verified;
                  const isCurrent = isSelf(user.id);

                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#122441] transition-colors"
                    >
                      {/* Name & Email */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white shadow-xs">
                            {user.full_name?.charAt(0).toUpperCase() || "U"}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                              {user.full_name}
                              {isCurrent && (
                                <span className="rounded bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] px-1.5 py-0.2 border border-blue-200 dark:border-blue-500/40 font-mono">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate max-w-xs">
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Roles */}
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-1.5 max-w-xs">
                          {user.roles.map((r) => getRoleBadge(r))}
                        </div>
                      </td>

                      {/* Organization */}
                      <td className="px-6 py-4">
                        {user.organization_names && user.organization_names.length > 0 ? (
                          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <Building2 className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400 shrink-0" />
                            <span className="truncate max-w-[160px]" title={user.organization_names.join(", ")}>
                              {user.organization_names.join(", ")}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500 italic">Platform Account</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold border ${
                            isSuspended
                              ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40"
                              : isPending
                              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/40"
                              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isSuspended ? "bg-rose-500" : isPending ? "bg-amber-500" : "bg-emerald-500"
                            }`}
                          />
                          {isSuspended ? "Suspended" : isPending ? "Pending" : "Active"}
                        </span>
                      </td>

                      {/* Joined Date */}
                      <td className="px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(user.created_at)}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleViewDetails(user.id)}
                            title="View user details & activity"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#071226] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 dark:hover:border-blue-500/50 hover:bg-slate-50 dark:hover:bg-[#0D1B33] transition-all cursor-pointer shadow-2xs"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(user)}
                            title="Edit user details and roles"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#071226] text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-slate-50 dark:hover:bg-[#0D1B33] transition-all cursor-pointer shadow-2xs"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            disabled={isCurrent}
                            onClick={() => handleOpenStatusModal(user)}
                            title={
                              isCurrent
                                ? "You cannot modify your own status"
                                : isActive
                                ? "Suspend account"
                                : "Reactivate account"
                            }
                            className={`p-1.5 rounded-lg border transition-all cursor-pointer shadow-2xs ${
                              isCurrent
                                ? "opacity-30 cursor-not-allowed border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                                : isActive
                                ? "border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 hover:border-rose-400 dark:hover:border-rose-500"
                                : "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:border-emerald-400 dark:hover:border-emerald-500"
                            }`}
                          >
                            {isActive ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                          </button>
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
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-200 dark:border-[#203858] px-6 py-4 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0A162B]">
          <div>
            Showing{" "}
            <span className="font-semibold text-slate-900 dark:text-white">
              {total === 0 ? 0 : (page - 1) * pageSize + 1}
            </span>{" "}
            to{" "}
            <span className="font-semibold text-slate-900 dark:text-white">
              {Math.min(page * pageSize, total)}
            </span>{" "}
            of <span className="font-semibold text-slate-900 dark:text-white">{total}</span> users
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#071226] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0D1B33] hover:text-slate-900 dark:hover:text-white disabled:opacity-40 transition-all cursor-pointer"
            >
              Previous
            </button>
            <span className="px-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              Page {page} of {Math.max(1, totalPages)}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#071226] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0D1B33] hover:text-slate-900 dark:hover:text-white disabled:opacity-40 transition-all cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          VIEW USER DETAILS DRAWER / MODAL
         ========================================================================= */}
      {selectedUserId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] shadow-2xl p-6 overflow-hidden max-h-[90vh] flex flex-col text-slate-900 dark:text-white">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-[#203858] pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-base font-bold text-white shadow-md">
                  {userDetails?.full_name?.charAt(0).toUpperCase() || "U"}
                </span>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {userDetails?.full_name || "User Details"}
                    {userDetails?.is_verified && (
                      <span title="Verified Account">
                        <ShieldCheck className="h-4 w-4 text-emerald-500" />
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{userDetails?.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#122441] transition-all cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailsLoading || !userDetails ? (
              <div className="py-20 flex flex-col items-center justify-center">
                <LoadingSpinner size="lg" />
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Loading user profile and history...</p>
              </div>
            ) : (
              <div className="space-y-6 overflow-y-auto py-4 pr-1">
                {/* Meta Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3 text-center">
                    <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Status</span>
                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 capitalize mt-0.5">
                      {userDetails.account_status}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3 text-center">
                    <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Applications</span>
                    <div className="text-sm font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                      {userDetails.applications_count}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3 text-center">
                    <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Jobs Managed</span>
                    <div className="text-sm font-bold text-purple-600 dark:text-purple-400 mt-0.5">
                      {userDetails.jobs_count}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3 text-center">
                    <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Member Since</span>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                      {formatDate(userDetails.created_at)}
                    </div>
                  </div>
                </div>

                {/* Assigned Roles */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    System Roles
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {userDetails.roles.map((r) => getRoleBadge(r))}
                  </div>
                </div>

                {/* Organizations */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Organization Memberships
                  </h4>
                  {userDetails.organizations.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3 text-xs text-slate-500 dark:text-slate-400 italic">
                      No organization affiliations found.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {userDetails.organizations.map((org) => (
                        <div
                          key={org.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <Building2 className="h-4 w-4 text-blue-500 dark:text-blue-400" />
                            <div>
                              <div className="text-sm font-medium text-slate-900 dark:text-white">{org.name}</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">Role: {org.role}</div>
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-blue-100 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/20">
                            {org.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Audit Activities */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Recent Audit Activity
                  </h4>
                  {userDetails.recent_activity.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3 text-xs text-slate-500 dark:text-slate-400 italic">
                      No recent activity recorded for this user.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {userDetails.recent_activity.map((act) => (
                        <div
                          key={act.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-2.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white">{act.action}</span>
                            {act.resource_type && (
                              <span className="text-slate-500 dark:text-slate-400 ml-1.5 font-mono">
                                ({act.resource_type})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatDateTime(act.created_at)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-[#203858] pt-4 mt-auto flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#122441] transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          EDIT USER MODAL
         ========================================================================= */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] shadow-2xl p-6 text-slate-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#203858] pb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Edit User Profile</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editForm.full_name}
                  onChange={(e) => setEditForm((p) => ({ ...p, full_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Assign Roles
                </label>
                <div className="space-y-2 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-3">
                  {[
                    { id: "super_admin", label: "Super Admin (Full System Control)" },
                    { id: "organization_admin", label: "Organization Admin" },
                    { id: "hr_manager", label: "HR Manager" },
                    { id: "recruiter", label: "Recruiter" },
                    { id: "candidate", label: "Candidate" },
                  ].map((roleOpt) => {
                    const isChecked = editForm.roles.includes(roleOpt.id);
                    const isSelfAdmin = isSelf(editingUser.id) && roleOpt.id === "super_admin";

                    return (
                      <label
                        key={roleOpt.id}
                        className={`flex items-center gap-2.5 text-xs cursor-pointer ${
                          isSelfAdmin ? "opacity-60 cursor-not-allowed text-slate-400" : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isSelfAdmin}
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditForm((p) => ({ ...p, roles: [...p.roles, roleOpt.id] }));
                            } else {
                              setEditForm((p) => ({
                                ...p,
                                roles: p.roles.filter((r) => r !== roleOpt.id),
                              }));
                            }
                          }}
                          className="rounded border-slate-300 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-blue-600 focus:ring-0"
                        />
                        <span>{roleOpt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-[#203858] pt-4 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-5 py-2 text-xs font-semibold shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          SUSPEND / REACTIVATE CONFIRMATION MODAL
         ========================================================================= */}
      {statusModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs p-4 animate-fade-in">
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] shadow-2xl p-6 text-slate-900 dark:text-white">
            <div className="flex items-center gap-3">
              <div
                className={`p-3 rounded-2xl border ${
                  statusModalUser.is_active && statusModalUser.account_status !== "suspended"
                    ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {statusModalUser.is_active && statusModalUser.account_status !== "suspended"
                    ? "Suspend User Account"
                    : "Reactivate User Account"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {statusModalUser.full_name} ({statusModalUser.email})
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {statusModalUser.is_active && statusModalUser.account_status !== "suspended"
                ? "Suspending this user will immediately revoke their platform access, invalidate active sessions, and restrict them from logging in."
                : "Reactivating this user will restore their authorized access across all platform modules and organizations."}
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Audit Reason (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g., Security review, Role change, Requested by admin"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setStatusModalUser(null)}
                className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={handleConfirmStatusChange}
                className={`rounded-xl px-5 py-2 text-xs font-semibold text-white shadow-md transition-all cursor-pointer ${
                  statusModalUser.is_active && statusModalUser.account_status !== "suspended"
                    ? "bg-rose-600 hover:bg-rose-500"
                    : "bg-emerald-600 hover:bg-emerald-500"
                } disabled:opacity-50`}
              >
                {updatingStatus
                  ? "Processing..."
                  : statusModalUser.is_active && statusModalUser.account_status !== "suspended"
                  ? "Confirm Suspension"
                  : "Confirm Reactivation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
