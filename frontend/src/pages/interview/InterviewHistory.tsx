import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Clock,
  User,
  Briefcase,
  ChevronRight,
  Video,
  CheckCircle2,
  CalendarCheck,
  Search,
  Sparkles,
  Award,
  Layers
} from "lucide-react";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { interviewApi } from "../../api/interview";
import type { InterviewListItem } from "../../types/interview";

/** Live, recruiter-scheduled interviews are joinable straight from this list */
function isJoinable(iv: InterviewListItem): boolean {
  return (
    iv.interview_type === "recruiter_scheduled" &&
    (iv.status === "scheduled" || iv.status === "in_progress")
  );
}

function formatScheduled(iv: InterviewListItem): string | null {
  if (!iv.scheduled_at) return null;
  const parsed = new Date(iv.scheduled_at);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const STATUS_BADGE_CONFIG: Record<string, { bg: string; text: string; border: string }> = {
  completed: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
  },
  scheduled: {
    bg: "bg-blue-50 dark:bg-blue-950/40",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800/60",
  },
  in_progress: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/60",
  },
  cancelled: {
    bg: "bg-rose-50 dark:bg-rose-950/40",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-800/60",
  },
};

export function InterviewHistory() {
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState<InterviewListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState<"all" | "mock" | "scheduled" | "completed">("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const result = await interviewApi.listInterviews();
        setInterviews(result.items);
      } catch {
        setError("Failed to load interview history");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const stats = useMemo(() => {
    const total = interviews.length;
    const completed = interviews.filter((i) => i.status === "completed").length;
    const scheduled = interviews.filter((i) => i.status === "scheduled" || i.status === "in_progress").length;
    
    const completedWithScore = interviews.filter((i) => i.overall_score !== null && i.overall_score !== undefined);
    const avgScore = completedWithScore.length > 0
      ? Math.round(completedWithScore.reduce((acc, curr) => acc + (curr.overall_score || 0), 0) / completedWithScore.length)
      : null;

    return { total, completed, scheduled, avgScore };
  }, [interviews]);

  const filteredInterviews = useMemo(() => {
    return interviews.filter((iv) => {
      // Type filtering
      if (filterType === "mock" && iv.interview_type !== "mock") return false;
      if (filterType === "scheduled" && iv.interview_type !== "recruiter_scheduled") return false;
      if (filterType === "completed" && iv.status !== "completed") return false;

      // Query filtering
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesJob = iv.job_title?.toLowerCase().includes(q);
        const matchesRecruiter = iv.recruiter_name?.toLowerCase().includes(q);
        const matchesType = iv.interview_type.toLowerCase().includes(q);
        if (!matchesJob && !matchesRecruiter && !matchesType) return false;
      }
      return true;
    });
  }, [interviews, filterType, searchQuery]);

  if (loading) return <LoadingSpinner size="lg" className="mt-20" />;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Interview History
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-300">
              <Layers className="h-3 w-3" />
              {interviews.length} Records
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            View all your past and upcoming AI mock interviews and recruiter rounds
          </p>
        </div>

        <button
          onClick={() => navigate("/candidate/mock-interview")}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition hover:from-blue-700 hover:to-indigo-700"
        >
          <Sparkles className="h-4 w-4" />
          Start Mock Interview
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200/80 bg-red-50/80 p-4 text-sm text-red-700 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Interviews
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">All recorded sessions</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Completed
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {stats.completed}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Evaluated rounds</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Average Score
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-1">
            <p className="text-3xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
              {stats.avgScore !== null ? stats.avgScore : "—"}
            </p>
            {stats.avgScore !== null && (
              <span className="text-xs font-semibold text-slate-400">/ 100</span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Completed average</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Scheduled / Live
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <CalendarCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {stats.scheduled}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Active or in pipeline</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0B1528] sm:flex-row sm:items-center sm:justify-between">
        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All Sessions" },
            { id: "mock", label: "Mock Practice" },
            { id: "scheduled", label: "Scheduled Rounds" },
            { id: "completed", label: "Completed" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterType(tab.id as any)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                filterType === tab.id
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search role, interviewer..."
            className="w-full rounded-xl border border-slate-200/90 bg-slate-50/50 py-1.5 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:placeholder-slate-500"
          />
        </div>
      </div>

      {/* Interviews List */}
      {filteredInterviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
            <Briefcase className="h-7 w-7" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No interviews found
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            {searchQuery || filterType !== "all"
              ? "No interview sessions match the current filter criteria."
              : "You haven't conducted any mock or live interviews yet. Start your first practice session now!"}
          </p>
          <button
            onClick={() => navigate("/candidate/mock-interview")}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Start Mock Interview
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredInterviews.map((iv) => {
            const when = formatScheduled(iv);
            const isMock = iv.interview_type === "mock";
            const badgeCfg = STATUS_BADGE_CONFIG[iv.status] || {
              bg: "bg-slate-100 dark:bg-slate-800",
              text: "text-slate-600 dark:text-slate-300",
              border: "border-slate-200 dark:border-slate-700",
            };

            return (
              <div
                key={iv.id}
                onClick={() => navigate(`/candidate/interviews/${iv.id}`)}
                className="group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300/80 hover:shadow-md dark:border-slate-800 dark:bg-[#0B1528] dark:hover:border-blue-900/60"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  {/* Left info */}
                  <div className="flex items-start gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-xs ${
                        isMock
                          ? "bg-gradient-to-br from-indigo-500 to-purple-600 text-white"
                          : "bg-gradient-to-br from-blue-500 to-cyan-600 text-white"
                      }`}
                    >
                      {isMock ? (
                        <Sparkles className="h-6 w-6" />
                      ) : (
                        <Video className="h-6 w-6" />
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                          {iv.job_title || "Interview Session"}
                        </h3>
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            isMock
                              ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
                              : "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300"
                          }`}
                        >
                          {isMock ? "Mock AI Practice" : "Scheduled Round"}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {iv.recruiter_name && (
                          <span className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            <span>Interviewer: <strong className="text-slate-700 dark:text-slate-300">{iv.recruiter_name}</strong></span>
                          </span>
                        )}

                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {iv.questions_answered} / {iv.total_questions} questions answered
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {when ? when : new Date(iv.created_at).toLocaleDateString()}
                          </span>
                        </span>

                        {iv.duration_minutes ? (
                          <span className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            <span>{iv.duration_minutes} mins</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Right actions & scores */}
                  <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
                    <div className="flex items-center gap-3">
                      {iv.overall_score !== null && iv.overall_score !== undefined && (
                        <div className="flex flex-col items-end">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Score
                          </span>
                          <div className="flex items-baseline gap-0.5">
                            <span className="text-xl font-bold text-blue-600 dark:text-blue-400">
                              {iv.overall_score}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400">
                              /100
                            </span>
                          </div>
                        </div>
                      )}

                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${badgeCfg.bg} ${badgeCfg.text} ${badgeCfg.border}`}
                      >
                        {iv.status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isJoinable(iv) && (
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            navigate(`/interviews/${iv.id}/room`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:from-blue-700 hover:to-indigo-700"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Join Round
                        </button>
                      )}

                      <div className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors group-hover:bg-blue-50 group-hover:text-blue-600 dark:group-hover:bg-slate-800 dark:group-hover:text-blue-400">
                        <ChevronRight className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
