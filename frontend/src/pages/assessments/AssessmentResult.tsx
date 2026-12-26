import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  ArrowLeft,
  Target,
  TrendingUp
} from "lucide-react";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { assessmentApi } from "../../api/assessment";
import type { ResultResponse } from "../../types/assessment";

const RECOMMENDATION_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  strong_hire: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
  },
  hire: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
  },
  consider: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/60",
  },
  reject: {
    bg: "bg-rose-50 dark:bg-rose-950/40",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-800/60",
  },
};

function scoreColor(pct: number): string {
  if (pct >= 85) return "text-emerald-600 dark:text-emerald-400";
  if (pct >= 70) return "text-blue-600 dark:text-blue-400";
  if (pct >= 60) return "text-amber-600 dark:text-amber-400";
  return "text-rose-500 dark:text-rose-400";
}

function progressColor(pct: number): string {
  if (pct >= 70) return "bg-gradient-to-r from-emerald-500 to-teal-500";
  if (pct >= 50) return "bg-gradient-to-r from-amber-400 to-amber-500";
  return "bg-gradient-to-r from-rose-400 to-rose-500";
}

export interface AssessmentResultProps {
  audience?: "candidate" | "staff";
}

export function AssessmentResult({ audience = "candidate" }: AssessmentResultProps = {}) {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const [result, setResult] = useState<ResultResponse | null>(null);
  const [error, setError] = useState("");
  const isStaff = audience === "staff";

  useEffect(() => {
    if (!attemptId) return;
    assessmentApi
      .result(attemptId)
      .then(setResult)
      .catch(() => setError("Result not available for this attempt."));
  }, [attemptId]);

  if (error) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-red-200/80 bg-red-50/80 p-4 text-sm text-red-700 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-300">
        <AlertTriangle className="h-5 w-5 shrink-0 text-red-500" />
        <span>{error}</span>
      </div>
    );
  }

  if (!result) return <LoadingSpinner size="lg" className="mt-20" />;

  const recStyle = RECOMMENDATION_STYLES[result.recommendation] || {
    bg: "bg-slate-100 dark:bg-slate-800",
    text: "text-slate-700 dark:text-slate-300",
    border: "border-slate-200 dark:border-slate-700",
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation / Breadcrumb */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Assessments
        </button>
      </div>

      {/* Main Header & Overview Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1528] md:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Assessment Results
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-300">
                <Award className="h-3 w-3" />
                Verified
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Evaluation Status: <strong className="capitalize text-slate-700 dark:text-slate-300">{result.status}</strong> · Readiness: <strong className="capitalize text-slate-700 dark:text-slate-300">{result.readiness_level.replace(/_/g, " ")}</strong>
            </p>
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-wider ${recStyle.bg} ${recStyle.text} ${recStyle.border}`}
          >
            {result.recommendation.replace(/_/g, " ")}
          </span>
        </div>

        {/* 5 KPI Metric Cards */}
        <div className="mt-6 grid grid-cols-2 gap-3.5 md:grid-cols-5">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Overall Score
            </span>
            <p className={`mt-1.5 text-2xl font-black ${scoreColor(result.overall_score)}`}>
              {Math.round(result.overall_score)}%
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pass Mark
            </span>
            <p className="mt-1.5 text-2xl font-black text-slate-800 dark:text-slate-200">
              {result.passing_score}%
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Accuracy
            </span>
            <p className="mt-1.5 text-2xl font-black text-slate-800 dark:text-slate-200">
              {Math.round(result.accuracy)}%
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Time Mgmt
            </span>
            <p className="mt-1.5 text-2xl font-black text-slate-800 dark:text-slate-200">
              {Math.round(result.time_management)}%
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Integrity Flags
            </span>
            <p className="mt-1.5 text-2xl font-black text-slate-800 dark:text-slate-200">
              {String(result.integrity_flags)}
            </p>
          </div>
        </div>

        {/* Pass / Fail Outcome Banner */}
        <div className="mt-4 flex items-center justify-center rounded-xl bg-slate-50/80 p-3 text-center dark:bg-slate-900/40">
          {result.passed ? (
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {isStaff
                  ? `Candidate achieved above this assessment's pass mark (${result.passing_score}%).`
                  : "Passed — congratulations on completing your assessment requirements!"}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
              <XCircle className="h-4 w-4" />
              <span>
                {isStaff
                  ? `Score is below this assessment's passing mark (${result.passing_score}%).`
                  : "Below the required passing score for this role."}
              </span>
            </div>
          )}
        </div>

        {isStaff && (
          <p className="mt-3 rounded-xl border border-slate-200/90 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
            This assessment result serves as technical evidence for your review. Passing this
            assessment does not shortlist a candidate and failing it does not reject
            one — hiring decisions remain under recruiter discretion.
          </p>
        )}

        {/* AI Summary */}
        {result.ai_summary && (
          <div className="mt-4 rounded-xl border border-blue-100/90 bg-gradient-to-r from-blue-50/70 to-indigo-50/70 p-4 dark:border-blue-900/30 dark:from-blue-950/20 dark:to-indigo-950/20">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              <Sparkles className="h-4 w-4" />
              AI Evaluator Summary
            </div>
            <p className="mt-2 text-xs leading-relaxed text-blue-900 dark:text-blue-200">
              {result.ai_summary}
            </p>
          </div>
        )}
      </div>

      {/* Section Scores Breakdown */}
      {result.section_scores && result.section_scores.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Section Breakdown
            </h2>
          </div>
          <div className="mt-5 space-y-4">
            {result.section_scores.map((s) => (
              <div key={s.section}>
                <div className="mb-1.5 flex justify-between text-xs font-semibold">
                  <span className="text-slate-700 dark:text-slate-300">{s.section}</span>
                  <span className="text-slate-900 dark:text-white">{Math.round(s.percentage)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${progressColor(s.percentage)}`}
                    style={{ width: `${Math.min(s.percentage, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Strong Skills vs Focus Areas */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Strong Skills */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Strong Skills
            </h2>
          </div>
          {result.strong_skills.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">None flagged yet.</p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {result.strong_skills.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold capitalize text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  ✓ {s}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Focus Areas */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Focus Areas & Recommendations
            </h2>
          </div>
          {result.weak_skills.length === 0 && result.recommended_topics.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">
              {isStaff ? "None flagged." : "Nothing flagged — excellent balance!"}
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {[...new Set([...result.weak_skills, ...result.recommended_topics])].map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold capitalize text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  • {s}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Per Question Table */}
      {result.per_question && result.per_question.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/40">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Question Breakdown
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-800">
              <thead className="bg-slate-50/30 dark:bg-slate-900/20">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Type
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Skill
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Difficulty
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Score
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.per_question.map((q, i) => (
                  <tr key={`${q.question_id}-${i}`} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3 text-xs font-medium capitalize text-slate-800 dark:text-slate-200">
                      {q.type.replace(/_/g, " ")}
                    </td>
                    <td className="px-5 py-3 text-xs capitalize text-slate-600 dark:text-slate-400">
                      {q.skill}
                    </td>
                    <td className="px-5 py-3 text-xs capitalize">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {q.difficulty}
                      </span>
                    </td>
                    <td className={`px-5 py-3 text-xs font-bold ${scoreColor(q.score_pct)}`}>
                      {Math.round(q.score_pct)}%
                    </td>
                    <td className="px-5 py-3 text-right text-xs">
                      {q.is_correct === null ? (
                        <span className="text-slate-400">Partial</span>
                      ) : q.is_correct ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-500 dark:text-rose-400">
                          <XCircle className="h-3.5 w-3.5" />
                          Incorrect
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
