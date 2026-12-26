import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FolderGit2,
  GraduationCap,
  Sparkles,
  TrendingUp,
  User,
  Zap,
} from "lucide-react";

import { useToast } from "../../contexts/ToastContext";
import { getMyAISummary, getMyScores } from "../../api/screening";
import type { CandidateAISummary, ScreeningResult } from "../../types/screening";

function InfoCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-5 md:p-6 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
        {icon}
        {title}
      </h3>
      {children}
    </div>
  );
}

export function CandidateAIDashboard() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<CandidateAISummary | null>(null);
  const [scores, setScores] = useState<ScreeningResult[]>([]);

  useEffect(() => {
    async function load() {
      try {
        const [sum, sc] = await Promise.all([
          getMyAISummary().catch(() => null),
          getMyScores().catch(() => []),
        ]);
        if (sum) setSummary(sum);
        if (sc) setScores(sc);
      } catch {
        addToast("Failed to load AI dashboard", "error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [addToast]);

  if (loading)
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-9 w-64 rounded-xl" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="skeleton h-28 w-full rounded-2xl" />
          <div className="skeleton h-28 w-full rounded-2xl" />
          <div className="skeleton h-28 w-full rounded-2xl" />
          <div className="skeleton h-28 w-full rounded-2xl" />
        </div>
        <div className="skeleton h-36 w-full rounded-2xl" />
        <div className="skeleton h-52 w-full rounded-2xl" />
      </div>
    );

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My AI Dashboard
          </h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gradient-to-r from-blue-600/10 to-indigo-600/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
            AI Synthesis
          </span>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          AI-powered insights about your verified profile, skills competency, and job matches.
        </p>
      </div>

      {summary && (
        <>
          {/* ── 4 Top Profile Intelligence Cards ──────────────────────── */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
            {/* Experience Level */}
            <div className="rounded-2xl border border-sky-100 dark:border-sky-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Experience Level
              </span>
              <p className="mt-2 text-2xl font-black text-sky-600 dark:text-sky-400">
                {summary.experience_level}
              </p>
              <p className="mt-1 text-xs text-slate-400">Based on verified history</p>
            </div>

            {/* Technical Expertise */}
            <div className="rounded-2xl border border-violet-100 dark:border-violet-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Technical Expertise
              </span>
              <p className="mt-2 text-2xl font-black text-violet-600 dark:text-violet-400">
                {summary.technical_expertise}
              </p>
              <p className="mt-1 text-xs text-slate-400">Core technology stack</p>
            </div>

            {/* Leadership Potential */}
            <div className="rounded-2xl border border-emerald-100 dark:border-emerald-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Leadership Potential
              </span>
              <p className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {summary.leadership_potential}
              </p>
              <p className="mt-1 text-xs text-slate-400">Behavioral indicators</p>
            </div>

            {/* Learning Ability */}
            <div className="rounded-2xl border border-amber-100 dark:border-amber-900/40 bg-white dark:bg-[#0B1528] p-5 shadow-xs">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Learning Ability
              </span>
              <p className="mt-2 text-2xl font-black text-amber-600 dark:text-amber-400">
                {summary.learning_ability}
              </p>
              <p className="mt-1 text-xs text-slate-400">Skill acquisition trajectory</p>
            </div>
          </div>

          {/* ── Professional Summary ───────────────────────────────────── */}
          <InfoCard
            title="Professional Summary"
            icon={<User className="w-4 h-4 text-blue-500" />}
          >
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {summary.professional_summary}
            </p>
          </InfoCard>

          {/* ── Top Skills Progress Bars ───────────────────────────────── */}
          {summary.top_skills.length > 0 && (
            <InfoCard
              title="Top Skills"
              icon={<Zap className="w-4 h-4 text-amber-500" />}
            >
              <div className="space-y-3.5">
                {summary.top_skills.map((s) => (
                  <div key={s.skill} className="flex items-center gap-3">
                    <span className="w-36 shrink-0 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {s.skill}
                    </span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-500"
                        style={{ width: `${Math.max(10, s.relevance)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-xs font-bold text-slate-600 dark:text-slate-300">
                      {s.relevance}%
                    </span>
                  </div>
                ))}
              </div>
            </InfoCard>
          )}

          {/* ── Strengths & Areas for Improvement ─────────────────────── */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <InfoCard
              title="Strengths"
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
            >
              <ul className="space-y-2.5">
                {summary.strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </InfoCard>

            <InfoCard
              title="Areas for Improvement"
              icon={<TrendingUp className="w-4 h-4 text-amber-500" />}
            >
              <ul className="space-y-2.5">
                {summary.weaknesses.map((w, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </InfoCard>
          </div>

          {/* ── Career Highlights & Risk Assessment ────────────────────── */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <InfoCard
              title="Career Highlights"
              icon={<Sparkles className="w-4 h-4 text-sky-500" />}
            >
              <ul className="space-y-2.5">
                {summary.career_highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </InfoCard>

            <InfoCard
              title="Risk Assessment"
              icon={<AlertTriangle className="w-4 h-4 text-rose-500" />}
            >
              <ul className="space-y-2.5">
                {summary.risk_factors.map((r, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </InfoCard>
          </div>

          {/* ── Education ──────────────────────────────────────────────── */}
          {summary.education_summary.length > 0 && (
            <InfoCard
              title="Education"
              icon={<GraduationCap className="w-4 h-4 text-indigo-500" />}
            >
              <div className="flex flex-wrap gap-2">
                {summary.education_summary.map((e, i) => (
                  <span
                    key={i}
                    className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                  >
                    {e}
                  </span>
                ))}
              </div>
            </InfoCard>
          )}

          {/* ── Certifications & Projects Counters ─────────────────────── */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-6 text-center shadow-xs">
              <Award className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
              <p className="text-3xl font-black text-slate-900 dark:text-white">
                {summary.certification_count}
              </p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Certifications Found
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-6 text-center shadow-xs">
              <FolderGit2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400 mx-auto mb-2" />
              <p className="text-3xl font-black text-slate-900 dark:text-white">
                {summary.project_count}
              </p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Projects Documented
              </p>
            </div>
          </div>
        </>
      )}

      {/* ── Job Match Scores Breakdown ─────────────────────────────── */}
      {scores.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1528] p-6 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-500" />
            My Job Match Scores
          </h3>
          <div className="space-y-3">
            {scores.map((s) => {
              const scoreColor =
                s.overall_match_score >= 80
                  ? "bg-emerald-500"
                  : s.overall_match_score >= 60
                    ? "bg-blue-500"
                    : s.overall_match_score >= 40
                      ? "bg-amber-500"
                      : "bg-rose-500";
              return (
                <div
                  key={s.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      Job ID: {s.job_id}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${scoreColor}`}
                          style={{ width: `${s.overall_match_score}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {Math.round(s.overall_match_score)}%
                      </span>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 capitalize shrink-0 self-start sm:self-auto">
                    {s.strength_level}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
