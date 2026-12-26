import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileCheck2,
  Calendar,
  Clock,
  ArrowRight,
  Award,
  Layers,
  Link as LinkIcon,
  CheckCircle2,
  AlertCircle,
  Play
} from "lucide-react";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { IdentifierField } from "../../components/ui/IdentifierField";
import { assessmentApi } from "../../api/assessment";
import type { AttemptListItem } from "../../types/assessment";

const STATUS_BADGE_CONFIG: Record<string, { bg: string; text: string; border: string }> = {
  assigned: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/60",
  },
  in_progress: {
    bg: "bg-blue-50 dark:bg-blue-950/40",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800/60",
  },
  completed: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
  },
  expired: {
    bg: "bg-slate-100 dark:bg-slate-800",
    text: "text-slate-600 dark:text-slate-400",
    border: "border-slate-200 dark:border-slate-700",
  },
};

/** Date and time a recruiter scheduled an assessment for, or null. */
function formatWhen(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function MyAssessments() {
  const navigate = useNavigate();
  const [items, setItems] = useState<AttemptListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joinId, setJoinId] = useState("");

  useEffect(() => {
    assessmentApi
      .myAttempts()
      .then((res) => setItems(res.items))
      .catch(() => setError("Failed to load your assessments"))
      .finally(() => setLoading(false));
  }, []);

  const stats = useMemo(() => {
    const total = items.length;
    const completed = items.filter((i) => i.status === "completed").length;
    const pending = items.filter((i) => i.status === "assigned" || i.status === "in_progress").length;
    
    const completedWithScore = items.filter((i) => i.overall_score !== null && i.overall_score !== undefined);
    const avgScore = completedWithScore.length > 0
      ? Math.round(completedWithScore.reduce((acc, curr) => acc + (curr.overall_score || 0), 0) / completedWithScore.length)
      : null;

    return { total, completed, pending, avgScore };
  }, [items]);

  if (loading) return <LoadingSpinner size="lg" className="mt-20" />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              My Assessments
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-300">
              <FileCheck2 className="h-3 w-3" />
              {items.length} Assigned
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review assigned evaluations, take technical tests, and review AI-graded test results.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200/80 bg-red-50/80 p-4 text-sm text-red-700 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Tests
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">All assigned tests</p>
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
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Submitted evaluations</p>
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
              {stats.avgScore !== null ? `${stats.avgScore}%` : "—"}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Graded average</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pending Action
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {stats.pending}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Assigned or active</p>
        </div>
      </div>

      {/* Start New Assessment Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-bold text-slate-900 dark:text-white">
            Start or Join an Assessment
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Paste the assessment invite link or test ID provided by your hiring team.
          </p>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative grow">
            <LinkIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={joinId}
              onChange={(e) => {
                const v = e.target.value.trim();
                const match = v.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
                setJoinId(match ? match[0] : v);
              }}
              placeholder="e.g. 6f1c2a3e-... or full take URL"
              className="w-full rounded-xl border border-slate-200/90 bg-slate-50/50 py-2.5 pl-10 pr-4 text-xs text-slate-800 placeholder-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:placeholder-slate-500"
            />
          </div>
          <button
            onClick={() => joinId && navigate(`/candidate/assessments/take/${joinId}`)}
            disabled={!joinId}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:from-blue-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-white" />
            Start Assessment
          </button>
        </div>
      </div>

      {/* Assessments List */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
            <FileCheck2 className="h-7 w-7" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No assessment attempts yet
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            When recruiters assign you technical challenges or evaluations, they will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-800">
              <thead className="bg-slate-50/70 dark:bg-slate-900/40">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Assessment
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Status
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Score
                  </th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((it) => {
                  const badgeCfg = STATUS_BADGE_CONFIG[it.status] || {
                    bg: "bg-slate-100 dark:bg-slate-800",
                    text: "text-slate-600 dark:text-slate-300",
                    border: "border-slate-200 dark:border-slate-700",
                  };

                  return (
                    <tr
                      key={it.attempt_id}
                      className="transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                            <FileCheck2 className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">
                              {it.assessment_title}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="capitalize text-slate-600 dark:text-slate-300 font-medium">
                                Mode: {it.mode}
                              </span>
                              {it.job_title ? (
                                <span>• For {it.job_title}</span>
                              ) : null}
                              {formatWhen(it.scheduled_at) ? (
                                <span className="flex items-center gap-1 text-slate-400">
                                  <Calendar className="h-3 w-3" />
                                  Scheduled {formatWhen(it.scheduled_at)}
                                </span>
                              ) : null}
                            </div>
                            {it.status === "assigned" && it.assessment_link ? (
                              <div className="mt-2 max-w-sm">
                                <IdentifierField
                                  label="Assessment link"
                                  value={it.assessment_link}
                                  copyable
                                  size="sm"
                                />
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${badgeCfg.bg} ${badgeCfg.text} ${badgeCfg.border}`}
                        >
                          {it.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        {it.overall_score !== null && it.overall_score !== undefined ? (
                          <div className="flex items-baseline gap-1">
                            <span className="text-base font-bold text-blue-600 dark:text-blue-400">
                              {Math.round(it.overall_score)}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        {it.status === "assigned" ? (
                          <button
                            onClick={() =>
                              navigate(
                                it.assessment_link ?? `/candidate/assessments/take/${it.assessment_id}`,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:from-blue-700 hover:to-indigo-700"
                          >
                            <Play className="h-3 w-3 fill-white" />
                            Start Test
                          </button>
                        ) : it.status === "in_progress" ? (
                          <button
                            onClick={() =>
                              navigate(
                                `/candidate/assessments/take/${it.assessment_id}?resume=${it.attempt_id}`,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                          >
                            <Clock className="h-3 w-3" />
                            Resume
                          </button>
                        ) : it.submitted_at ? (
                          <button
                            onClick={() => navigate(`/candidate/assessments/results/${it.attempt_id}`)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            View Result
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
