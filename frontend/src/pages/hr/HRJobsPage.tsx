import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Search,
  User,
  Users,
  X,
} from "lucide-react";

import { hrApi } from "../../api/hrOversight";
import type { HRJobList } from "../../api/hrOversight";
import { useToast } from "../../contexts/ToastContext";
import { applicationStatusLabel, formatDateTime } from "./hrOversightFormat";

/**
 * Revised Phase 14 -- HR job drill-down (step 2 of 3).
 *
 * Lists the jobs this HR user is entitled to read, each with its recruiter and
 * its real per-status application counts, and links onward to that job's
 * applications. The recruiter relationship is the platform's existing
 * `Job.recruiter_id` -- no new association is invented here.
 */
export function HRJobsPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [search, setSearch] = useState(initialQ);
  const [data, setData] = useState<HRJobList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (initialQ) setSearch(initialQ);
  }, [initialQ]);

  useEffect(() => {
    let active = true;
    hrApi
      .getJobs()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) {
          setLoadFailed(true);
          addToast("Failed to load jobs", "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [addToast]);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="space-y-2">
          <div className="skeleton h-9 w-40 rounded-lg" />
          <div className="skeleton h-4 w-80 max-w-full rounded-lg" />
        </div>
        <div className="skeleton h-12 w-full rounded-xl" />
        <div className="skeleton h-48 w-full rounded-2xl" />
        <div className="skeleton h-48 w-full rounded-2xl" />
      </div>
    );
  }

  if (loadFailed || !data) {
    return (
      <div className="animate-fade-up max-w-xl mx-auto py-12">
        <div className="rounded-xl border border-rose-200 bg-rose-50/90 dark:border-rose-900/40 dark:bg-rose-950/30 p-6 text-center shadow-xs">
          <p className="text-sm font-semibold text-rose-900 dark:text-rose-300">
            Failed to load jobs
          </p>
          <p className="text-xs text-rose-700 dark:text-rose-400 mt-1">
            Please check your connection and try refreshing the page.
          </p>
          <Link
            to="/hr/oversight"
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  const filteredJobs = data.jobs.filter((j) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      j.title.toLowerCase().includes(term) ||
      (j.company && j.company.toLowerCase().includes(term)) ||
      (j.department && j.department.toLowerCase().includes(term)) ||
      (j.location && j.location.toLowerCase().includes(term)) ||
      (j.recruiter_name && j.recruiter_name.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Jobs
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Every job in your scope, with its live application funnel.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/hr/oversight"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1528] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Overview
          </Link>
        </div>
      </div>

      {/* ── Scope Indicator Banner ─────────────────────────────────── */}
      <div className="flex items-center gap-3 rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3 text-xs md:text-sm text-blue-900 dark:text-blue-200 shadow-2xs">
        <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>
          Scope:{" "}
          <strong className="font-semibold text-slate-900 dark:text-white">
            {data.is_platform_scope ? "Platform-wide (all organizations)" : "Your organizations"}
          </strong>{" "}
          &middot;{" "}
          <strong className="font-semibold text-blue-700 dark:text-blue-300">
            {data.total}
          </strong>{" "}
          job{data.total === 1 ? "" : "s"} in scope
        </span>
      </div>

      {/* ── Search & Filter Bar ────────────────────────────────────── */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="text"
          placeholder="Filter jobs by title, department, company or location..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-9 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs transition-colors"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ── Jobs List ──────────────────────────────────────────────── */}
      {data.jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] px-6 py-16 text-center">
          <Briefcase className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">No jobs in scope</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
            There are currently no active job postings within your authorized organization scope.
          </p>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] px-6 py-12 text-center">
          <Search className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No jobs match &ldquo;{search}&rdquo;
          </p>
          <button
            onClick={() => setSearch("")}
            className="mt-3 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
          >
            Clear Search
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredJobs.map((job) => {
            const companyInitial = (job.company || "C").trim().charAt(0).toUpperCase();

            return (
              <div
                key={job.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 md:p-6 shadow-xs hover:border-blue-300 dark:hover:border-blue-700/60 hover:shadow-sm transition-all"
              >
                {/* Job Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    {/* Company Initial / Job Icon Badge */}
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-2xs">
                      {companyInitial}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {job.title}
                        </h2>
                        {job.status && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize border border-slate-200 dark:border-slate-700">
                            {job.status}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          {job.company}
                        </span>
                        {job.department && (
                          <span>&middot; {job.department}</span>
                        )}
                        {job.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {job.location}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          Recruiter:{" "}
                          <strong className="font-semibold text-slate-800 dark:text-slate-200">
                            {job.recruiter_name ?? "Unassigned"}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Primary CTA: View Applications */}
                  <Link
                    to={`/hr/jobs/${job.id}/applications`}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs shrink-0"
                  >
                    <Users className="w-3.5 h-3.5" />
                    View {job.application_count} application
                    {job.application_count === 1 ? "" : "s"}
                    <ExternalLink className="w-3 h-3 ml-0.5" />
                  </Link>
                </div>

                {/* 4 Color-Coded Metric Presentation Cards */}
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {/* Total Applications */}
                  <div className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/50 dark:bg-blue-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center justify-between">
                      <span>Total Applications</span>
                      <Users className="w-3.5 h-3.5 text-blue-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                      {job.application_count}
                    </dd>
                  </div>

                  {/* In Pipeline */}
                  <div className="rounded-xl border border-amber-100 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-between">
                      <span>In Pipeline</span>
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-400">
                      {job.open_application_count}
                    </dd>
                  </div>

                  {/* Hired */}
                  <div className="rounded-xl border border-emerald-100 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                      <span>Hired</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {job.hired_count}
                    </dd>
                  </div>

                  {/* Posted Date */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-3.5">
                    <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>Posted Date</span>
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    </dt>
                    <dd className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {formatDateTime(job.created_at)}
                    </dd>
                  </div>
                </dl>

                {/* Pipeline Status Breakdown Chips */}
                {Object.keys(job.applications_by_status).length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
                      Live Funnel Breakdown:
                    </span>
                    {Object.entries(job.applications_by_status).map(([status, count]) => (
                      <Link
                        key={status}
                        to={`/hr/jobs/${job.id}/applications?status=${status}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#122441] text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 dark:hover:border-blue-600 dark:hover:text-blue-300 transition-colors shadow-2xs"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        <span>{applicationStatusLabel(status)}:</span>
                        <strong className="font-bold">{count}</strong>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Informative Footer Note */}
      <div className="rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-3.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <Users className="w-4 h-4 text-slate-400 shrink-0" />
        <span>
          Open any job above to inspect candidate applications behind each funnel stage. HR oversight is advisory and read-only.
        </span>
      </div>
    </div>
  );
}

/** Small helper reused by the applications page header. */
export function jobStatusCaption(status: string): string {
  return applicationStatusLabel(status);
}
