import { useEffect, useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search,
  Briefcase,
  Plus,
  Users,
  CheckCircle2,
  Clock,
  Building2,
  MapPin,
  Calendar,
  ChevronRight,
  Layers,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { recruiterJobApi } from "../../api/jobs";
import type { JobListItem, RecruiterDashboard } from "../../types/jobs";

function LightJobStatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  colorScheme,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ElementType;
  colorScheme: "blue" | "emerald" | "amber" | "purple";
}) {
  const styles = {
    blue: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-700",
      iconBg: "bg-blue-100",
      iconColor: "text-blue-700",
    },
    emerald: {
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      text: "text-emerald-700",
      iconBg: "bg-emerald-100",
      iconColor: "text-emerald-700",
    },
    amber: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-700",
      iconBg: "bg-amber-100",
      iconColor: "text-amber-700",
    },
    purple: {
      bg: "bg-purple-50",
      border: "border-purple-200",
      text: "text-purple-700",
      iconBg: "bg-purple-100",
      iconColor: "text-purple-700",
    },
  }[colorScheme];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-200 hover:border-blue-300 hover:shadow-md">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </span>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${styles.iconBg} ${styles.iconColor} border ${styles.border}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className={`text-2xl font-bold tracking-tight ${styles.text}`}>
          {value}
        </span>
      </div>
      {subtitle && (
        <p className="mt-1 text-xs text-slate-500 font-medium truncate">{subtitle}</p>
      )}
    </div>
  );
}

export function RecruiterJobDashboard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();
  const initialQ = searchParams.get("q") || "";
  const [search, setSearch] = useState(initialQ);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dashboard, setDashboard] = useState<RecruiterDashboard | null>(null);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialQ) setSearch(initialQ);
  }, [initialQ]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [dashResult, jobsResult] = await Promise.allSettled([
          recruiterJobApi.getDashboard(),
          recruiterJobApi.listJobs(),
        ]);

        if (!mounted) return;

        let loadedJobs: JobListItem[] = [];
        if (jobsResult.status === "fulfilled") {
          loadedJobs = jobsResult.value;
          setJobs(loadedJobs);
        } else {
          console.error("Failed to list recruiter jobs:", jobsResult.reason);
        }

        if (dashResult.status === "fulfilled") {
          setDashboard(dashResult.value);
        } else {
          console.error("Failed to load recruiter dashboard:", dashResult.reason);
          if (loadedJobs.length > 0) {
            setDashboard({
              total_jobs: loadedJobs.length,
              published_jobs: loadedJobs.filter((j) => j.status === "published").length,
              draft_jobs: loadedJobs.filter((j) => j.status === "draft").length,
              closed_jobs: loadedJobs.filter((j) => j.status === "closed").length,
              total_applications: loadedJobs.reduce((sum, j) => sum + (j.application_count || 0), 0),
              recent_applications: [],
            });
          }
        }

        if (jobsResult.status === "rejected" && dashResult.status === "rejected") {
          addToast("Failed to load job dashboard", "error");
        }
      } catch (err) {
        console.error("Dashboard load error:", err);
        addToast("Failed to load job dashboard", "error");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();

    return () => {
      mounted = false;
    };
  }, [addToast]);

  const stats = dashboard || (jobs.length > 0 ? {
    total_jobs: jobs.length,
    published_jobs: jobs.filter((j) => j.status === "published").length,
    draft_jobs: jobs.filter((j) => j.status === "draft").length,
    closed_jobs: jobs.filter((j) => j.status === "closed").length,
    total_applications: jobs.reduce((sum, j) => sum + (j.application_count || 0), 0),
    recent_applications: [],
  } : null);

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      const matchesStatus =
        statusFilter === "all" || j.status.toLowerCase() === statusFilter.toLowerCase();
      if (!matchesStatus) return false;

      if (!search.trim()) return true;
      const term = search.toLowerCase();
      return (
        j.title.toLowerCase().includes(term) ||
        (j.department && j.department.toLowerCase().includes(term)) ||
        (j.company && j.company.toLowerCase().includes(term)) ||
        (j.location && j.location.toLowerCase().includes(term)) ||
        j.status.toLowerCase().includes(term)
      );
    });
  }, [jobs, search, statusFilter]);

  if (loading)
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Top Header / Hero Banner ── */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-blue-100 bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-white dark:bg-[#0D1B33] dark:from-[#0D1B33] dark:via-[#0D1B33] dark:to-[#0D1B33] dark:border-[#203858] p-6 sm:p-8 shadow-xs">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-100/80 border border-blue-200 dark:bg-blue-950/60 dark:border-blue-800/60 dark:text-blue-300 px-3 py-1 text-xs font-semibold text-blue-700 mb-3">
              <Briefcase className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Job Pipeline & Applicant Management</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
              Job Management
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-[#A9B9D0] font-normal leading-relaxed">
              Create, publish, and oversee open job requisitions and incoming applications.
            </p>
          </div>

          <div>
            <button
              onClick={() => navigate("/recruiter/jobs/create")}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-500 hover:to-indigo-500 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Post New Job</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Stat Cards ── */}
      {stats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <LightJobStatCard
            title="Total Jobs"
            value={stats.total_jobs}
            subtitle="All recorded positions"
            icon={Layers}
            colorScheme="blue"
          />
          <LightJobStatCard
            title="Published"
            value={stats.published_jobs}
            subtitle="Actively receiving candidates"
            icon={CheckCircle2}
            colorScheme="emerald"
          />
          <LightJobStatCard
            title="Drafts"
            value={stats.draft_jobs}
            subtitle="Pending review or publish"
            icon={Clock}
            colorScheme="amber"
          />
          <LightJobStatCard
            title="Total Applications"
            value={stats.total_applications}
            subtitle="Across active listings"
            icon={Users}
            colorScheme="purple"
          />
        </div>
      )}

      {/* ── Search & Filter Controls ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-lg">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Filter jobs by title, department, or status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 shadow-2xs transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Status filter tabs */}
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs">
          {[
            { id: "all", label: "All" },
            { id: "published", label: "Published" },
            { id: "draft", label: "Draft" },
            { id: "closed", label: "Closed" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-all ${
                statusFilter === tab.id
                  ? "bg-white text-blue-700 shadow-xs border border-slate-200/80 font-bold"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Job Postings Table ── */}
      {jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-16 text-center shadow-xs">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 mb-4">
            <Briefcase className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No job postings yet</h3>
          <p className="mt-1.5 text-xs text-slate-500">
            Publish your first open position to begin receiving and ranking candidates with AI.
          </p>
          <button
            onClick={() => navigate("/recruiter/jobs/create")}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-blue-500 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Create your first job posting
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-4">Job Title & Details</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-center">Applications</th>
                  <th className="px-6 py-4">Deadline</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 text-base">{job.title}</div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                        {job.company && (
                          <span className="flex items-center gap-1 font-medium text-slate-700">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {job.company}
                          </span>
                        )}
                        {job.location && (
                          <>
                            <span>&middot;</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {job.location}
                            </span>
                          </>
                        )}
                        {job.department && (
                          <>
                            <span>&middot;</span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 border border-slate-200">
                              {job.department}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize border ${
                          job.status === "published"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : job.status === "draft"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center font-mono">
                      <span className="inline-flex items-center justify-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-blue-700 border border-slate-200">
                        {job.application_count ?? 0}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {job.application_deadline ? String(job.application_deadline) : "No deadline"}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/recruiter/jobs/${job.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 transition-colors shadow-2xs"
                        >
                          <span>View</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {filteredJobs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                      No jobs match your filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Recent Applications Section ── */}
      {stats && stats.recent_applications && stats.recent_applications.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">Recent Applications</h2>
            </div>
            <span className="text-xs text-slate-500">Live candidate submissions</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.recent_applications.map((app) => (
              <div
                key={app.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-all hover:border-slate-300 hover:bg-white hover:shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 text-sm truncate">{app.candidate_name}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Applied for <span className="text-slate-800 font-medium">{app.job_title}</span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold border capitalize ${
                      app.status === "applied"
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : app.status === "shortlisted"
                          ? "bg-purple-50 text-purple-700 border-purple-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                    }`}
                  >
                    {app.status.replace(/_/g, " ")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
