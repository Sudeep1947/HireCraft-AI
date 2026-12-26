import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Bookmark,
  Briefcase,
  Building2,
  Clock,
  MapPin,
  Search,
  Video,
  X,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { candidateJobApi } from "../../api/jobs";
import { formatISTDate, getDeadlineBadge } from "../../utils/dateTime";
import type { CandidateJobDashboard, JobSearchResult } from "../../types/jobs";

export function JobPortal() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();
  const [dashboard, setDashboard] = useState<CandidateJobDashboard | null>(null);
  const [searchResult, setSearchResult] = useState<JobSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const initialQ = searchParams.get("q") || "";
  const [q, setQ] = useState(initialQ);
  const [employmentType, setEmploymentType] = useState("");
  const [location, setLocation] = useState("");
  const [page, setPage] = useState(1);

  async function doSearch(pageNum = 1, searchQuery = q) {
    setSearching(true);
    try {
      const result = await candidateJobApi.searchJobs({
        q: searchQuery || undefined,
        employment_type: employmentType || undefined,
        location: location || undefined,
        page: pageNum,
        page_size: 10,
      });
      setSearchResult(result);
      setPage(pageNum);
    } catch {
      addToast("Failed to search jobs", "error");
    } finally {
      setSearching(false);
    }
  }

  useEffect(() => {
    async function load() {
      try {
        const dash = await candidateJobApi.getDashboard().catch(() => null);
        if (dash) setDashboard(dash);
      } catch {
        // Safe silent fallback - search will proceed
      } finally {
        setLoading(false);
      }
    }
    load();
    doSearch(1, initialQ);
  }, [initialQ]);

  if (loading) return <LoadingSpinner size="lg" className="mt-20" />;

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Job Portal
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Browse verified job openings, explore AI profile match ratings, and practice mock interviews.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate("/candidate/applications")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-[#0B1528] text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition-colors"
          >
            <Briefcase className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            My Applications
          </button>
        </div>
      </div>

      {/* ── 3 Stat Summary Cards ────────────────────────────────────── */}
      {dashboard && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Applications Card */}
          <div className="rounded-2xl border border-blue-100 dark:border-blue-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Applications
              </span>
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                <Briefcase className="w-4 h-4" />
              </div>
            </div>
            <p className="mt-2 text-3xl font-black text-slate-900 dark:text-white">
              {dashboard.total_applications}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Submitted across organizations</p>
          </div>

          {/* Saved Jobs Card */}
          <div className="rounded-2xl border border-amber-100 dark:border-amber-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Saved Jobs
              </span>
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
                <Bookmark className="w-4 h-4" />
              </div>
            </div>
            <p className="mt-2 text-3xl font-black text-amber-600 dark:text-amber-400">
              {dashboard.saved_jobs}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Bookmarked for later review</p>
          </div>

          {/* Active Pipeline Card */}
          <div className="rounded-2xl border border-emerald-100 dark:border-emerald-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active in Pipeline
              </span>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <p className="mt-2 text-3xl font-black text-emerald-600 dark:text-emerald-400">
              {dashboard.status_breakdown?.applied || 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Currently undergoing review</p>
          </div>
        </div>
      )}

      {/* ── Search and Filter Controls ─────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row flex-wrap items-center gap-3">
          {/* Job Search Input */}
          <div className="relative flex-1 min-w-[200px] w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#122441] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs transition-colors"
              placeholder="Search jobs by title, skills or keyword..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doSearch()}
            />
            {q && (
              <button
                onClick={() => {
                  setQ("");
                  doSearch(1, "");
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Employment Type Dropdown */}
          <div className="w-full sm:w-auto">
            <select
              className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#122441] text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
              value={employmentType}
              onChange={(e) => {
                setEmploymentType(e.target.value);
              }}
              aria-label="Employment type"
            >
              <option value="">All Employment Types</option>
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
              <option value="internship">Internship</option>
              <option value="freelance">Freelance</option>
            </select>
          </div>

          {/* Location Input */}
          <div className="relative w-full sm:w-48">
            <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#122441] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
              placeholder="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doSearch()}
            />
          </div>

          {/* Search Button */}
          <button
            onClick={() => doSearch()}
            disabled={searching}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white shadow-xs transition-colors shrink-0 disabled:opacity-50"
          >
            <Search className="w-4 h-4" />
            {searching ? "Searching..." : "Search Jobs"}
          </button>
        </div>
      </div>

      {/* ── Empty State ────────────────────────────────────────────── */}
      {searchResult && searchResult.items.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] px-6 py-16 text-center">
          <Briefcase className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No matching jobs found
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
            Try adjusting your search criteria, removing location filters, or searching for broader technical skills.
          </p>
          <button
            onClick={() => {
              setQ("");
              setEmploymentType("");
              setLocation("");
              doSearch(1, "");
            }}
            className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* ── Job Cards List ─────────────────────────────────────────── */}
      {searchResult && searchResult.items.length > 0 && (
        <div className="space-y-4">
          {searchResult.items.map((job) => {
            const companyInitial = (job.company || "C").trim().charAt(0).toUpperCase();

            return (
              <div
                key={job.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 md:p-6 shadow-xs hover:border-blue-300 dark:hover:border-blue-700/60 hover:shadow-sm transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  {/* Left: Avatar & Job Info */}
                  <div className="flex items-start gap-3.5 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-2xs">
                      {companyInitial}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          onClick={() => navigate(`/candidate/jobs/${job.id}`)}
                          className="text-lg font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
                        >
                          {job.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          {job.company}
                        </span>
                        {job.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {job.location}
                          </span>
                        )}
                      </div>

                      {/* Pills: Employment type, Salary, Deadline */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 capitalize">
                          {job.employment_type.replace(/_/g, " ")}
                        </span>
                        {job.salary_min && job.salary_max && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            {job.salary_currency} {job.salary_min.toLocaleString()} - {job.salary_max.toLocaleString()}
                          </span>
                        )}
                        {job.application_deadline && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            Deadline: {formatISTDate(job.application_deadline)} (IST)
                          </span>
                        )}
                        {job.deadline_status && (
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${getDeadlineBadge(job.deadline_status).className}`}>
                            {getDeadlineBadge(job.deadline_status).label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-row sm:flex-col items-center sm:items-end gap-2 shrink-0">
                    <button
                      onClick={() => navigate(`/candidate/jobs/${job.id}`)}
                      className="w-full sm:w-36 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs"
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      Apply
                    </button>
                    <button
                      onClick={() => navigate(`/candidate/mock-interview?jobId=${job.id}`)}
                      className="w-full sm:w-36 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#122441] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-2xs"
                    >
                      <Video className="w-3.5 h-3.5 text-indigo-500" />
                      Mock Interview
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Pagination Controls */}
          {searchResult.total_pages > 1 && (
            <div className="flex justify-center items-center gap-2 pt-4">
              {Array.from({ length: searchResult.total_pages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => doSearch(p)}
                  aria-current={page === p ? "page" : undefined}
                  className={`w-9 h-9 rounded-xl text-xs font-bold transition-colors ${
                    page === p
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-white dark:bg-[#0B1528] text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
