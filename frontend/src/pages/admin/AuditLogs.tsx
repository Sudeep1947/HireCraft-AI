import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ScrollText,
  Search,
  Download,
  RefreshCw,
  Eye,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Briefcase,
  X,
  FileCode,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { dashboardApi } from "../../api/dashboard";
import type { AuditLogItem, AuditLogStats } from "../../api/dashboard";
import { formatDateTime } from "../../utils/dateTime";
import apiClient from "../../api/client";

const CATEGORY_CONFIG: Record<string, { label: string; badgeClass: string; icon: any }> = {
  auth: { label: "Authentication", badgeClass: "bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/40", icon: KeyRound },
  admin: { label: "Admin Action", badgeClass: "bg-purple-50 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/40", icon: ShieldAlert },
  recruitment: { label: "Recruitment", badgeClass: "bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40", icon: Briefcase },
  security: { label: "Security & System", badgeClass: "bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/40", icon: ShieldCheck },
};

export function AuditLogs() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  // Filters & Pagination State
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [dateRange, setDateRange] = useState(searchParams.get("date_range") || "all");
  const [includeTokenRefresh, setIncludeTokenRefresh] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Data State
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<AuditLogStats>({
    total_events: 0,
    auth_events: 0,
    admin_events: 0,
    user_activities: 0,
    failed_events: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Modal State for inspecting payload
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load audit logs from backend
  const loadLogs = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const successParam = statusFilter === "success" ? true : statusFilter === "failed" ? false : undefined;
        const res = await dashboardApi.getAdminAuditLogsPaginated({
          page,
          page_size: pageSize,
          q: debouncedSearch || undefined,
          category: categoryFilter || undefined,
          success: successParam,
          include_token_refresh: includeTokenRefresh,
          date_range: dateRange === "all" ? undefined : dateRange,
        });

        setLogs(res.items);
        setTotal(res.total);
        setTotalPages(res.total_pages);
        setStats(res.stats);
      } catch {
        addToast("Failed to load audit logs", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, pageSize, debouncedSearch, categoryFilter, statusFilter, includeTokenRefresh, dateRange, addToast]
  );

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  // Export CSV Handler
  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const url = dashboardApi.downloadAuditLogsCsvUrl({
        category: categoryFilter || undefined,
        include_token_refresh: includeTokenRefresh,
      });

      const response = await apiClient.get(url, { responseType: "blob" });
      const blob = new Blob([response.data], { type: "text/csv" });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", `audit_logs_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
      addToast("Audit logs exported to CSV successfully", "success");
    } catch {
      addToast("Failed to export audit logs", "error");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up text-slate-900 dark:text-slate-100 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Audit Logs & Security Trail
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <ScrollText className="h-3.5 w-3.5" /> Immutable Audit Trail
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Cryptographically tracked audit events recording platform authentications, hiring decisions, and administrative changes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || loading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 shadow-md transition-all disabled:opacity-50 cursor-pointer"
          >
            <Download className={`h-4 w-4 ${exporting ? "animate-bounce" : ""}`} />
            {exporting ? "Exporting..." : "Export CSV"}
          </button>

          <button
            type="button"
            onClick={() => loadLogs(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#122441] shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 text-slate-400 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* 5 Dynamic KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Total Events */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setCategoryFilter("");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-4 border transition-all text-center shadow-xs ${
            categoryFilter === ""
              ? "bg-white dark:bg-[#0D1B33] border-blue-500 ring-2 ring-blue-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Total Events
          </span>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {stats.total_events}
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Recorded log entries</p>
        </div>

        {/* Authentication Events */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setCategoryFilter("auth");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-4 border transition-all text-center shadow-xs ${
            categoryFilter === "auth"
              ? "bg-white dark:bg-[#0D1B33] border-blue-500 ring-2 ring-blue-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
            Authentication
          </span>
          <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">
            {stats.auth_events}
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Sign-ins & session access</p>
        </div>

        {/* Admin Actions */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setCategoryFilter("admin");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-4 border transition-all text-center shadow-xs ${
            categoryFilter === "admin"
              ? "bg-white dark:bg-[#0D1B33] border-purple-500 ring-2 ring-purple-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          <span className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">
            Admin Actions
          </span>
          <div className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">
            {stats.admin_events}
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Role & status changes</p>
        </div>

        {/* Recruitment Activity */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setCategoryFilter("recruitment");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-4 border transition-all text-center shadow-xs ${
            categoryFilter === "recruitment"
              ? "bg-white dark:bg-[#0D1B33] border-emerald-500 ring-2 ring-emerald-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
            Recruitment
          </span>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.user_activities}
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Applications & evaluations</p>
        </div>

        {/* Failed / Security Events */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setStatusFilter("failed");
            setPage(1);
          }}
          className={`cursor-pointer rounded-2xl p-4 border transition-all text-center shadow-xs ${
            statusFilter === "failed"
              ? "bg-white dark:bg-[#0D1B33] border-rose-500 ring-2 ring-rose-500/20 shadow-md"
              : "bg-white dark:bg-[#0D1B33]/80 border-slate-200 dark:border-[#203858] hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
            Failed Events
          </span>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {stats.failed_events}
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Denied or invalid actions</p>
        </div>
      </div>

      {/* Control & Filter Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by action, user name, email, resource, or IP..."
              className="w-full rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] pl-10 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filter Selectors */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="">All Categories</option>
              <option value="auth">Authentication</option>
              <option value="admin">Admin Actions</option>
              <option value="recruitment">Recruitment</option>
              <option value="security">Security</option>
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
            </select>

            {/* Date Range Filter */}
            <select
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="all">All Time</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            {/* Page Size */}
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>

            {/* Token Refresh Toggle */}
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeTokenRefresh}
                onChange={(e) => {
                  setIncludeTokenRefresh(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-blue-600 focus:ring-0"
              />
              <span>Include Token Rotations</span>
            </label>
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] overflow-hidden shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <LoadingSpinner size="lg" />
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading audit trail records...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-4">
            <ScrollText className="h-10 w-10 text-slate-400 mb-3" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No audit records found</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Try broadening your search or resetting category filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
              <thead className="bg-slate-50 dark:bg-[#0A162B] text-xs uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-[#203858]">
                <tr>
                  <th scope="col" className="px-5 py-4 font-semibold">Timestamp</th>
                  <th scope="col" className="px-5 py-4 font-semibold">Actor / User</th>
                  <th scope="col" className="px-5 py-4 font-semibold">Action & Category</th>
                  <th scope="col" className="px-5 py-4 font-semibold">Resource Target</th>
                  <th scope="col" className="px-5 py-4 font-semibold">Status</th>
                  <th scope="col" className="px-5 py-4 font-semibold">Client IP</th>
                  <th scope="col" className="px-5 py-4 font-semibold text-right">Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1B2F4D]">
                {logs.map((log) => {
                  const catCfg = CATEGORY_CONFIG[log.category || "security"] || {
                    label: log.category || "General",
                    badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
                    icon: ShieldCheck,
                  };
                  const CatIcon = catCfg.icon;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-[#122441] transition-colors text-xs">
                      {/* Timestamp */}
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-500 dark:text-slate-400 font-mono">
                        {formatDateTime(log.created_at)}
                      </td>

                      {/* Actor / User */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-[10px] font-bold text-white shadow-2xs">
                            {(log.user_name || log.user_email || "S").charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0 max-w-[170px]">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {log.user_name || (log.user_id ? "Registered User" : "System")}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                              {log.user_email || log.user_id || "system-internal"}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Action & Category */}
                      <td className="px-5 py-3.5">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <CatIcon className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400 shrink-0" />
                            <span>{log.action_label || log.action}</span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className={`inline-flex items-center rounded px-1.5 py-0.2 text-[10px] font-medium border ${catCfg.badgeClass}`}>
                              {catCfg.label}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                              {log.action}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Resource Target */}
                      <td className="px-5 py-3.5">
                        {log.resource_type ? (
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                              {log.resource_type}
                            </span>
                            {log.resource_id && (
                              <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate max-w-[130px]" title={log.resource_id}>
                                {log.resource_id}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">Global</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold border ${
                            log.success
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40"
                              : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40"
                          }`}
                        >
                          {log.success ? (
                            <CheckCircle2 className="h-3 w-3 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <XCircle className="h-3 w-3 text-rose-500 dark:text-rose-400" />
                          )}
                          {log.success ? "Success" : "Failed"}
                        </span>
                      </td>

                      {/* Client IP */}
                      <td className="px-5 py-3.5 font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                        {log.ip_address || "127.0.0.1"}
                      </td>

                      {/* View Payload Details */}
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          title="Inspect raw event payload"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-2.5 py-1 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 dark:hover:border-blue-500/50 hover:bg-slate-100 dark:hover:bg-[#0D1B33] transition-all cursor-pointer shadow-2xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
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
            of <span className="font-semibold text-slate-900 dark:text-white">{total}</span> audit records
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

      {/* Audit Event Detail Inspection Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] shadow-2xl p-6 flex flex-col max-h-[90vh] text-slate-900 dark:text-white">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-[#203858] pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCode className="h-5 w-5 text-blue-500 dark:text-blue-400" />
                  Audit Record Inspection
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                  Event ID: {selectedLog.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Metadata Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Action</span>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">{selectedLog.action}</div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Actor</span>
                <div className="text-xs font-bold text-blue-600 dark:text-blue-400 truncate mt-0.5">
                  {selectedLog.user_name || "System"}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">IP Address</span>
                <div className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-0.5">
                  {selectedLog.ip_address || "127.0.0.1"}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">Status</span>
                <div
                  className={`text-xs font-bold mt-0.5 ${
                    selectedLog.success ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {selectedLog.success ? "SUCCESS" : "FAILED"}
                </div>
              </div>
            </div>

            {/* JSON Payload Viewer */}
            <div className="flex-1 overflow-y-auto">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Contextual Event Details
              </h4>
              <pre className="rounded-xl border border-slate-800 dark:border-[#203858] bg-slate-950 dark:bg-[#071226] p-4 text-xs font-mono text-emerald-400 overflow-x-auto max-h-64">
                {JSON.stringify(selectedLog.details ?? {}, null, 2)}
              </pre>
            </div>

            {/* Footer */}
            <div className="border-t border-slate-200 dark:border-[#203858] pt-4 mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Timestamp: {formatDateTime(selectedLog.created_at)}</span>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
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
