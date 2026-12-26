import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Mail,
  TrendingUp,
  Users,
} from "lucide-react";

import { hrApi } from "../../api/hrOversight";
import type { HRRecruiterList } from "../../api/hrOversight";
import { useToast } from "../../contexts/ToastContext";
import { applicationStatusLabel, formatRate } from "./hrOversightFormat";

function getInitials(name?: string): string {
  if (!name) return "RC";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Revised Phase 14 -- HR employer (recruiter) monitoring.
 *
 * Reads `/hr/recruiters` in one request. Every row is the same authorized job
 * set the jobs screen shows, rolled up by who owns each job, so a recruiter's
 * numbers are always the sum of the jobs on their row rather than a separately
 * maintained tally that could drift.
 */
export function HRRecruitersPage() {
  const { addToast } = useToast();
  const [data, setData] = useState<HRRecruiterList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    hrApi
      .getRecruiters()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) {
          setLoadFailed(true);
          addToast("Failed to load recruiters", "error");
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
          <div className="skeleton h-9 w-44 rounded-lg" />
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
            Failed to load recruiters
          </p>
          <p className="text-xs text-rose-700 dark:text-rose-400 mt-1">
            Unable to connect to the oversight service. Please try again.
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

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Recruiters
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Every employer in your scope, with their live hiring funnel.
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
          recruiter{data.total === 1 ? "" : "s"} monitored
        </span>
      </div>

      {/* ── Recruiters List ────────────────────────────────────────── */}
      {data.recruiters.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] px-6 py-16 text-center">
          <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">No recruiters</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
            There are currently no recruiters with assigned jobs in your authorized scope.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.recruiters.map((recruiter) => {
            const initials = getInitials(recruiter.full_name);

            return (
              <div
                key={recruiter.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 md:p-6 shadow-xs hover:border-blue-300 dark:hover:border-blue-700/60 hover:shadow-sm transition-all"
              >
                {/* Recruiter Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    {/* Recruiter Avatar */}
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white font-bold text-base flex items-center justify-center shrink-0 shadow-2xs">
                      {initials}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {recruiter.full_name}
                        </h2>
                        {!recruiter.is_active && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                            Inactive Account
                          </span>
                        )}
                      </div>

                      {recruiter.email && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{recruiter.email}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Primary CTA: View Jobs */}
                  <Link
                    to={`/hr/recruiters/${recruiter.id}`}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs shrink-0"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    View {recruiter.total_job_count} job
                    {recruiter.total_job_count === 1 ? "" : "s"}
                    <ExternalLink className="w-3 h-3 ml-0.5" />
                  </Link>
                </div>

                {/* 4 Visually Distinct Metric Presentation Cards */}
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {/* Applications */}
                  <div className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/50 dark:bg-blue-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center justify-between">
                      <span>Total Applications</span>
                      <Users className="w-3.5 h-3.5 text-blue-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                      {recruiter.application_count}
                    </dd>
                  </div>

                  {/* In Pipeline */}
                  <div className="rounded-xl border border-amber-100 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-between">
                      <span>In Pipeline</span>
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-400">
                      {recruiter.open_application_count}
                    </dd>
                  </div>

                  {/* Hired */}
                  <div className="rounded-xl border border-emerald-100 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                      <span>Hired</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {recruiter.hired_count}
                    </dd>
                  </div>

                  {/* Advancement Rate */}
                  <div className="rounded-xl border border-purple-100 dark:border-purple-900/40 bg-purple-50/50 dark:bg-purple-950/20 p-3.5">
                    <dt className="text-xs font-semibold text-purple-700 dark:text-purple-300 flex items-center justify-between">
                      <span>Advancement Rate</span>
                      <TrendingUp className="w-3.5 h-3.5 text-purple-500" />
                    </dt>
                    <dd className="mt-1 text-2xl font-black text-purple-700 dark:text-purple-400">
                      {formatRate(recruiter.advancement_rate)}
                    </dd>
                  </div>
                </dl>

                {/* Pipeline Status Breakdown Chips */}
                {Object.keys(recruiter.applications_by_status).length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
                      Pipeline Breakdown:
                    </span>
                    {Object.entries(recruiter.applications_by_status).map(([status, count]) => (
                      <span
                        key={status}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#122441] text-slate-700 dark:text-slate-200 shadow-2xs"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                        <span>{applicationStatusLabel(status)}:</span>
                        <strong className="font-bold">{count}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Explanatory Advisory Card ──────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 md:p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div className="text-xs space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              About the advancement rate
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              The advancement rate is the share of a recruiter&rsquo;s applications that moved past
              Applied and Under Review, or reached a recorded decision. It is only meaningful once a recruiter
              has a sufficient volume of applications, and it is shown as an em dash rather than 0%
              when there is no baseline data. A lower rate is an advisory prompt for an internal conversation,
              not a performance verdict: the rate measures cadence and does not judge candidate quality.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
