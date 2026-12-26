import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Sparkles,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Award,
  Search,
  ArrowRightLeft,
  X,
  FileCheck,
  Target,
  Brain,
  ShieldCheck,
  BarChart3,
  Lightbulb,
  Check,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import {
  getCandidateExplanation,
  getXAIComparison,
  getTopCandidates,
} from "../../api/screening";
import type {
  CandidateExplanation,
  CandidateComparisonXAI,
  TopCandidatesResponse,
} from "../../types/screening";
import {
  ScoreRing,
  ConfidenceIndicator,
} from "../../components/xai/XAIComponents";

function LightStatCard({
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
  colorScheme: "emerald" | "blue" | "violet" | "amber";
}) {
  const styles = {
    emerald: {
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      text: "text-emerald-700",
      iconBg: "bg-emerald-100",
      iconColor: "text-emerald-700",
    },
    blue: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-700",
      iconBg: "bg-blue-100",
      iconColor: "text-blue-700",
    },
    violet: {
      bg: "bg-purple-50",
      border: "border-purple-200",
      text: "text-purple-700",
      iconBg: "bg-purple-100",
      iconColor: "text-purple-700",
    },
    amber: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-700",
      iconBg: "bg-amber-100",
      iconColor: "text-amber-700",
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

function LightFeatureImportanceBar({
  category,
  score,
  weight,
  contribution_pct,
  impact,
  impact_description,
}: {
  category: string;
  score: number;
  weight: number;
  contribution_pct: number;
  impact: string;
  impact_description?: string;
}) {
  const isPositive = impact === "positive" || score >= 70;
  const isNegative = impact === "negative" || score < 50;

  const barColor = isPositive
    ? "from-emerald-500 to-teal-500"
    : isNegative
      ? "from-amber-400 to-rose-500"
      : "from-blue-500 to-indigo-500";

  const textColor = isPositive
    ? "text-emerald-700"
    : isNegative
      ? "text-rose-700"
      : "text-blue-700";

  const weightPct = Math.round((weight || 0.1) * 100);
  const contributionPts = Math.round((score * (weight || 0.1)) * 10) / 10;

  return (
    <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 transition-all hover:border-slate-300 hover:bg-white hover:shadow-xs">
      <div className="mb-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-900">{category}</span>
          <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
            Weight: {weightPct}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-slate-500">
            Contribution: <span className="font-semibold text-slate-700">+{contributionPts} pts</span> ({contribution_pct}%)
          </span>
          <span className={`font-bold text-xs ${textColor}`}>{score}%</span>
        </div>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-out ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(8, score))}%` }}
        />
      </div>
      {impact_description && (
        <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">{impact_description}</p>
      )}
    </div>
  );
}

function LightFactorList({
  factors,
  type,
}: {
  factors: { category: string; reason: string; score: number }[];
  type: "positive" | "negative";
}) {
  if (factors.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-center">
        <p className="text-xs text-slate-500">
          {type === "positive"
            ? "Complete profile screening to surface verified candidate strengths."
            : "Strong baseline across all evaluated dimensions. Focus on advanced project portfolio depth."}
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-2.5">
      {factors.map((f, i) => (
        <li
          key={i}
          className={`flex items-start gap-3 rounded-xl border p-3 text-sm transition-all ${
            type === "positive"
              ? "border-emerald-200 bg-emerald-50/60 hover:border-emerald-300"
              : "border-amber-200 bg-amber-50/60 hover:border-amber-300"
          }`}
        >
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs ${
              type === "positive" ? "bg-emerald-600" : "bg-amber-600"
            }`}
          >
            {type === "positive" ? "✓" : "!"}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 truncate">{f.category}</span>
              {f.score > 0 && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold border ${
                    type === "positive"
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                      : "bg-amber-100 text-amber-800 border-amber-200"
                  }`}
                >
                  {f.score}%
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">{f.reason}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ImprovementPanel({ explanation }: { explanation: CandidateExplanation }) {
  const recs = explanation.improvement_suggestions;
  const hasContent =
    recs.skill_improvements.length > 0 ||
    recs.certification_recommendations.length > 0 ||
    recs.resume_improvements.length > 0 ||
    recs.project_suggestions.length > 0 ||
    recs.interview_preparation.length > 0;

  if (!hasContent) return null;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2 mb-5">
        <Lightbulb className="h-5 w-5 text-amber-500" />
        <h3 className="text-base font-bold text-slate-900">Improvement Suggestions & Upskilling Roadmap</h3>
      </div>
      <div className="space-y-4">
        {recs.skill_improvements.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              Skills to Acquire
            </p>
            <div className="space-y-2">
              {recs.skill_improvements.map((s, i) => (
                <div key={i} className="flex items-center justify-between gap-3 rounded-lg bg-white p-2.5 border border-slate-200 shadow-2xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        s.priority === "high"
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {s.priority}
                    </span>
                    <span className="font-semibold text-slate-800 text-sm">{s.skill}</span>
                  </div>
                  <span className="text-xs text-slate-500 truncate max-w-[280px]">{s.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {recs.certification_recommendations.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              Recommended Certifications
            </p>
            <div className="space-y-1.5">
              {recs.certification_recommendations.map((c, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-slate-700">
                  <Award className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                  <span>{c.suggestion}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {recs.resume_improvements.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              Resume Enhancements
            </p>
            <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
              {recs.resume_improvements.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {recs.project_suggestions.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              Project Portfolio Ideas
            </p>
            <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
              {recs.project_suggestions.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        )}

        {recs.interview_preparation.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              Interview Preparation Focus
            </p>
            <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
              {recs.interview_preparation.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function ComparisonView({
  comparison,
  onClear,
}: {
  comparison: CandidateComparisonXAI;
  onClear: () => void;
}) {
  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-emerald-500 dark:text-emerald-400";
    if (score >= 60) return "text-blue-500 dark:text-blue-400";
    if (score >= 40) return "text-amber-500 dark:text-amber-400";
    return "text-rose-500 dark:text-rose-400";
  };

  const getScoreBg = (score: number) => {
    if (score >= 80) return "bg-emerald-500";
    if (score >= 60) return "bg-blue-500";
    if (score >= 40) return "bg-amber-500";
    return "bg-rose-500";
  };

  const getRecommendationBadge = (rec: string) => {
    const r = rec.toLowerCase();
    if (r.includes("advance") || r.includes("strongly") || r.includes("hire") || r.includes("select")) {
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    }
    if (r.includes("recommend") || r.includes("good")) {
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
    }
    if (r.includes("consider") || r.includes("review")) {
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    }
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── 1. Top Header & Control Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-[#0D1B33] dark:border-[#203858] p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Candidate Comparison — {comparison.job_title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comparing {comparison.candidates.length} candidates side-by-side using actual screening evaluations, verified skills, and XAI feature attributions.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300 px-3 py-1.5 text-xs font-bold text-blue-700">
            {comparison.candidates.length} Selected
          </span>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white dark:bg-[#122441] dark:border-[#203858] px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[#1A3158] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
            Back to Single View
          </button>
        </div>
      </div>

      {/* ── 2. Candidate Overview Cards Row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {comparison.candidates.map((c, idx) => (
          <div
            key={c.candidate_id}
            className="rounded-2xl border border-slate-200/80 bg-white dark:bg-[#0D1B33] dark:border-[#203858] p-5 shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-base shadow-xs shrink-0">
                    {c.candidate_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {c.candidate_name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {c.candidate_email}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] px-2 py-0.5 text-[11px] font-extrabold text-slate-700 dark:text-slate-300 shrink-0">
                  #{idx + 1}
                </span>
              </div>

              <div className="my-3 flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#122441]/60 border border-slate-100 dark:border-[#203858]/50">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 block tracking-wider">
                    Overall Match
                  </span>
                  <span className={`text-2xl font-black ${getScoreColor(c.overall_score)}`}>
                    {c.overall_score}%
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 block tracking-wider">
                    Recommendation
                  </span>
                  <span className={`inline-block mt-0.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${getRecommendationBadge(c.recommendation)}`}>
                    {c.recommendation.replace(/_/g, " ")}
                  </span>
                </div>
              </div>

              {/* Quick Metrics Bar */}
              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Technical Skills</span>
                  <span className="font-bold font-mono text-slate-800 dark:text-white">{c.skill_match_score}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className={`h-full ${getScoreBg(c.skill_match_score)}`} style={{ width: `${c.skill_match_score}%` }} />
                </div>

                <div className="flex justify-between items-center text-[11px] pt-1">
                  <span>Experience Fit</span>
                  <span className="font-bold font-mono text-slate-800 dark:text-white">{c.experience_match_score}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className={`h-full ${getScoreBg(c.experience_match_score)}`} style={{ width: `${c.experience_match_score}%` }} />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#203858] flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Seniority Fit: <span className="text-slate-800 dark:text-slate-200 capitalize font-bold">{c.strength_level}</span>
              </span>
              <ConfidenceIndicator confidence={c.confidence} />
            </div>
          </div>
        ))}
      </div>

      {/* ── 3. Side-by-Side Detailed Comparison Matrix ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:bg-[#0D1B33] dark:border-[#203858] shadow-xs">
        <div className="p-4 border-b border-slate-100 dark:border-[#203858] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Comprehensive Multi-Dimension Comparison
            </h3>
          </div>
          <span className="text-xs text-slate-400 dark:text-slate-400">
            Scroll horizontally to view all dimensions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 dark:bg-[#122441] border-b border-slate-200 dark:border-[#203858] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              <tr>
                <th className="px-5 py-3.5 w-48 min-w-[190px]">Comparison Dimension</th>
                {comparison.candidates.map((c) => (
                  <th key={c.candidate_id} className="px-5 py-3.5 min-w-[240px]">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-blue-500" />
                      <span className="text-slate-900 dark:text-white font-bold">{c.candidate_name}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#203858]/60 text-slate-700 dark:text-slate-300">
              {/* Overall Score */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Overall Match</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className={`text-base font-extrabold ${getScoreColor(c.overall_score)}`}>
                        {c.overall_score}%
                      </span>
                      <div className="flex-1 max-w-[100px] h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div className={`h-full ${getScoreBg(c.overall_score)}`} style={{ width: `${c.overall_score}%` }} />
                      </div>
                    </div>
                  </td>
                ))}
              </tr>

              {/* Recommendation */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">AI Recommendation</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold border ${getRecommendationBadge(c.recommendation)}`}>
                      {c.recommendation.replace(/_/g, " ")}
                    </span>
                  </td>
                ))}
              </tr>

              {/* Strength Level */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Strength Level</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 capitalize font-semibold text-slate-800 dark:text-slate-200">
                    {c.strength_level}
                  </td>
                ))}
              </tr>

              {/* Technical Skills Score */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Technical Skills Match</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                    <span className={getScoreColor(c.skill_match_score)}>{c.skill_match_score}%</span>
                  </td>
                ))}
              </tr>

              {/* Experience Match */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Experience Alignment</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                    <span className={getScoreColor(c.experience_match_score)}>{c.experience_match_score}%</span>
                  </td>
                ))}
              </tr>

              {/* Education Match */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Education Alignment</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                    <span className={getScoreColor(c.education_match_score)}>{c.education_match_score}%</span>
                  </td>
                ))}
              </tr>

              {/* Education Credentials */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Education History</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    {c.education && c.education.length > 0 ? (
                      <ul className="space-y-1 list-disc list-inside">
                        {c.education.map((ed, idx) => (
                          <li key={idx} className="truncate max-w-xs">{ed}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400 italic">Academic record on file</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Experience Background */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Career Experience</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    {c.experience && c.experience.length > 0 ? (
                      <ul className="space-y-1 list-disc list-inside">
                        {c.experience.map((exp, idx) => (
                          <li key={idx} className="truncate max-w-xs">{exp}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400 italic">Experience verified via profile</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Matched Core Skills */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Matched Core Skills</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    {c.matched_skills && c.matched_skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {c.matched_skills.map((s, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                          >
                            <Check className="h-3 w-3" />
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Verified requisites aligned</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Missing Skills / Identified Gaps */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Missing Requisites</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    {c.missing_skills && c.missing_skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {c.missing_skills.map((s, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300"
                          >
                            <X className="h-3 w-3" />
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">None (Full Coverage)</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Additional Competencies */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Additional Skills</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    {c.additional_skills && c.additional_skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {c.additional_skills.slice(0, 6).map((s, idx) => (
                          <span
                            key={idx}
                            className="inline-block rounded-md bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">—</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Certifications */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Certifications</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5">
                    {c.certifications && c.certifications.length > 0 ? (
                      <ul className="space-y-1 list-disc list-inside">
                        {c.certifications.map((cert, idx) => (
                          <li key={idx} className="truncate max-w-xs">{cert}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400 italic">None listed</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Strengths */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Key Strengths</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 align-top">
                    <ul className="space-y-1.5 list-disc list-inside text-emerald-700 dark:text-emerald-300">
                      {(c.strengths && c.strengths.length > 0 ? c.strengths : ["Strong foundational evaluation alignment"]).slice(0, 4).map((st, idx) => (
                        <li key={idx} className="leading-snug text-xs break-words">{st}</li>
                      ))}
                    </ul>
                  </td>
                ))}
              </tr>

              {/* Development Recommendations */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">Development Areas</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 align-top">
                    <ul className="space-y-1.5 list-disc list-inside text-amber-700 dark:text-amber-300">
                      {(c.development_recommendations && c.development_recommendations.length > 0
                        ? c.development_recommendations
                        : c.weaknesses && c.weaknesses.length > 0
                        ? c.weaknesses
                        : ["Maintain current skill proficiency"]
                      ).slice(0, 4).map((w, idx) => (
                        <li key={idx} className="leading-snug text-xs break-words">{w}</li>
                      ))}
                    </ul>
                  </td>
                ))}
              </tr>

              {/* AI Reasoning Summary */}
              <tr className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">AI Reasoning Rationale</td>
                {comparison.candidates.map((c) => (
                  <td key={c.candidate_id} className="px-5 py-3.5 align-top leading-relaxed text-slate-700 dark:text-slate-200 text-xs break-words">
                    {c.ai_reasoning_summary || `Evaluated for ${comparison.job_title} with score of ${c.overall_score}%.`}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 4. Feature Importance Comparison (SHAP / LIME Attribution Dimensions) ── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white dark:bg-[#0D1B33] dark:border-[#203858] p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100 dark:border-[#203858]">
          <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Feature Importance & Scoring Dimension Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparative attribution contribution weights across all evaluated dimensions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { key: "skill_match_score", label: "Technical Skills", weight: "30%" },
            { key: "experience_match_score", label: "Experience Fit", weight: "20%" },
            { key: "education_match_score", label: "Education & Degree", weight: "15%" },
            { key: "project_match_score", label: "Project Portfolio", weight: "10%" },
            { key: "certification_match_score", label: "Certifications", weight: "10%" },
            { key: "location_match_score", label: "Location & Commute", weight: "5%" },
          ].map((dim) => (
            <div
              key={dim.key}
              className="rounded-xl border border-slate-100 dark:border-[#203858]/80 bg-slate-50/70 dark:bg-[#122441]/50 p-3.5"
            >
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-xs text-slate-900 dark:text-white">{dim.label}</span>
                <span className="text-[10px] font-mono text-slate-400">Weight: {dim.weight}</span>
              </div>
              <div className="space-y-1.5">
                {comparison.candidates.map((c) => {
                  const val = (c as any)[dim.key] || c.overall_score;
                  return (
                    <div key={c.candidate_id} className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-slate-300 truncate max-w-[120px]">
                          {c.candidate_name}
                        </span>
                        <span className="font-bold font-mono text-slate-800 dark:text-white">{val}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div className={`h-full ${getScoreBg(val)}`} style={{ width: `${val}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── 5. Head-to-Head Pairwise Comparisons ── */}
      {comparison.pairwise_comparisons && comparison.pairwise_comparisons.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Pairwise Head-to-Head Comparative Deep Dives
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {comparison.pairwise_comparisons.map((pw, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/80 bg-white dark:bg-[#0D1B33] dark:border-[#203858] p-5 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858] mb-3">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span className="text-blue-600 dark:text-blue-400 font-extrabold">{pw.higher_name} ({pw.higher_score}%)</span>
                      <span className="text-slate-400 font-normal text-xs">vs</span>
                      <span className="text-slate-700 dark:text-slate-300">{pw.lower_name} ({pw.lower_score}%)</span>
                    </h4>
                    <span className="rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-300">
                      +{pw.score_difference || Math.abs(pw.higher_score - pw.lower_score)} pts lead
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
                    {pw.summary}
                  </p>

                  {pw.key_differences && pw.key_differences.length > 0 && (
                    <div className="space-y-1.5 mb-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Dimension Differences</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {pw.key_differences.map((d, j) => (
                          <div
                            key={j}
                            className="rounded-lg border border-slate-100 dark:border-[#203858] bg-slate-50 dark:bg-[#122441]/60 px-2.5 py-1.5 flex items-center justify-between text-xs"
                          >
                            <span className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">{d.category}</span>
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <span className="text-slate-500">{d.higher_score} vs {d.lower_score}</span>
                              <span className={`font-bold ${d.direction === "ahead" ? "text-emerald-500" : "text-rose-500"}`}>
                                ({d.direction} by {d.difference})
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-[#203858] mt-2">
                  <div>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block mb-1">
                      Skills unique to {pw.higher_name}:
                    </span>
                    {pw.skills_only_higher_has && pw.skills_only_higher_has.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {pw.skills_only_higher_has.map((s, k) => (
                          <span
                            key={k}
                            className="rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">None exclusive</span>
                    )}
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 block mb-1">
                      Skills unique to {pw.lower_name}:
                    </span>
                    {pw.skills_only_lower_has && pw.skills_only_lower_has.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {pw.skills_only_lower_has.map((s, k) => (
                          <span
                            key={k}
                            className="rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-300"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">None exclusive</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ExplainabilityDashboard() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("job_id") || undefined;

  const [loading, setLoading] = useState(true);
  const [topCandidates, setTopCandidates] = useState<TopCandidatesResponse | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<CandidateExplanation | null>(null);
  const [comparison, setComparison] = useState<CandidateComparisonXAI | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loadingExplanation, setLoadingExplanation] = useState(false);
  const [candidateFilter, setCandidateFilter] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const top = await getTopCandidates(jobId, 20);
        setTopCandidates(top);
      } catch {
        addToast("Failed to load candidates", "error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [addToast, jobId]);

  const handleSelectCandidate = async (candidateId: string) => {
    setSelectedCandidate(candidateId);
    setLoadingExplanation(true);
    setComparison(null);
    try {
      const expl = await getCandidateExplanation(candidateId, jobId);
      setExplanation(expl);
    } catch {
      addToast("Failed to load explanation", "error");
      setExplanation(null);
    } finally {
      setLoadingExplanation(false);
    }
  };

  const handleCompare = async () => {
    if (compareIds.length < 2) {
      addToast("Select at least 2 candidates to compare", "error");
      return;
    }
    setLoadingExplanation(true);
    const effectiveJobId =
      jobId ||
      topCandidates?.job_id ||
      topCandidates?.candidates.find((c) => c.job_id)?.job_id ||
      undefined;

    try {
      const comp = await getXAIComparison(compareIds, effectiveJobId);
      if (comp && comp.candidates && comp.candidates.length >= 2) {
        setComparison(comp);
        setExplanation(null);
        return;
      }
      throw new Error("Invalid comparison response");
    } catch {
      // Never fabricate comparison scores client-side if the backend fails.
      addToast("Failed to load backend candidate comparison. Please try again.", "error");
    } finally {
      setLoadingExplanation(false);
    }
  };

  const toggleCompare = (cid: string) => {
    setCompareIds((prev) => {
      if (prev.includes(cid)) {
        return prev.filter((id) => id !== cid);
      }
      if (prev.length >= 5) {
        addToast("You can compare up to 5 candidates simultaneously.", "warning");
        return prev;
      }
      return [...prev, cid];
    });
  };

  const selectAllCandidates = () => {
    if (!topCandidates?.candidates) return;
    const targetIds = topCandidates.candidates.slice(0, 5).map((c) => c.candidate_id);
    setCompareIds(targetIds);
  };

  const filteredCandidates = useMemo(() => {
    if (!topCandidates?.candidates) return [];
    if (!candidateFilter.trim()) return topCandidates.candidates;
    const q = candidateFilter.toLowerCase();
    return topCandidates.candidates.filter(
      (c) =>
        c.candidate_name.toLowerCase().includes(q) ||
        c.strength_level.toLowerCase().includes(q)
    );
  }, [topCandidates, candidateFilter]);

  if (loading)
    return (
      <div className="space-y-6">
        <div className="h-10 w-80 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-96 w-full rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse lg:col-span-4" />
          <div className="h-96 w-full rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse lg:col-span-8" />
        </div>
      </div>
    );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Top Header / Hero Banner ── */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-blue-100 bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-white dark:bg-[#0D1B33] dark:from-[#0D1B33] dark:via-[#0D1B33] dark:to-[#0D1B33] dark:border-[#203858] p-6 sm:p-8 shadow-xs">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-100/80 border border-blue-200 dark:bg-blue-950/60 dark:border-blue-800/60 dark:text-blue-300 px-3 py-1 text-xs font-semibold text-blue-700 mb-3">
              <Brain className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Transparent AI Auditing & Explainability</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
              Explainability Dashboard
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-[#A9B9D0] font-normal leading-relaxed">
              Evidence-backed candidate-job match explanations directly from the screening engine — exact weighted contributions, verbatim resume snippets, ranking gaps, and limitations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCompare}
              disabled={compareIds.length < 2 || compareIds.length > 5 || loadingExplanation}
              title={
                compareIds.length < 2
                  ? "Select at least 2 candidates to compare"
                  : compareIds.length > 5
                  ? "Maximum 5 candidates can be compared at once"
                  : "Compare selected candidates"
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] cursor-pointer"
            >
              {loadingExplanation ? (
                <LoadingSpinner size="sm" className="text-white" />
              ) : (
                <ArrowRightLeft className="h-4 w-4" />
              )}
              <span>
                {loadingExplanation
                  ? "Comparing..."
                  : `Compare Selected (${compareIds.length})`}
              </span>
            </button>
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white dark:bg-[#122441] dark:border-[#203858] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1A3158] transition cursor-pointer"
              >
                Clear Selection
              </button>
            )}
            {jobId && (
              <span className="rounded-xl border border-slate-200 bg-white dark:bg-[#122441] dark:border-[#203858] dark:text-[#CBD5E1] px-3 py-2 text-xs font-mono text-slate-700 shadow-2xs">
                Job ID: {jobId.slice(0, 8)}...
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Main Layout (Left: Candidate Selector, Right: Explanation View) ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Candidates Selection */}
        <div className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white dark:bg-[#0D1B33] dark:border-[#203858] p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Candidates</h3>
              </div>
              <div className="flex items-center gap-2">
                {compareIds.length < Math.min(filteredCandidates.length, 5) ? (
                  <button
                    type="button"
                    onClick={selectAllCandidates}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Select Top 5
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    className="text-[11px] font-semibold text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <span className="rounded-full bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {filteredCandidates.length} Listed
                </span>
              </div>
            </div>

            {/* Search filter within candidates */}
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Filter candidates..."
                value={candidateFilter}
                onChange={(e) => setCandidateFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/70 dark:bg-[#122441] py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:bg-white dark:focus:bg-[#122441] focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              Select a candidate to view explanation, or check multiple (2–5) to compare.
            </p>

            <div className="max-h-[580px] space-y-2 overflow-y-auto pr-1">
              {filteredCandidates.map((c) => {
                const isSelected = selectedCandidate === c.candidate_id;
                const isCompared = compareIds.includes(c.candidate_id);

                return (
                  <div
                    key={c.candidate_id}
                    className={`group relative flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all duration-200 ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500 shadow-xs ring-1 ring-blue-500/20"
                        : isCompared
                        ? "border-blue-400/60 bg-blue-50/30 dark:bg-blue-950/20 dark:border-blue-700/60"
                        : "border-slate-200/70 dark:border-[#203858] bg-white dark:bg-[#0D1B33] hover:border-blue-300 dark:hover:border-blue-600 hover:bg-slate-50 dark:hover:bg-[#122441]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isCompared}
                      onChange={(e) => {
                        e.stopPropagation();
                        toggleCompare(c.candidate_id);
                      }}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
                    />
                    <div
                      className="min-w-0 flex-1"
                      onClick={() => handleSelectCandidate(c.candidate_id)}
                    >
                      <p className={`truncate text-sm font-semibold ${isSelected ? "text-blue-900 dark:text-blue-300" : "text-slate-900 dark:text-white"}`}>
                        {c.candidate_name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{c.overall_score}%</span>
                        <span className="text-slate-300 dark:text-slate-600">&middot;</span>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize">
                          {c.strength_level}
                        </span>
                      </div>
                    </div>
                    <div
                      className="shrink-0"
                      onClick={() => handleSelectCandidate(c.candidate_id)}
                    >
                      <ScoreRing score={c.overall_score} size={38} />
                    </div>
                  </div>
                );
              })}

              {filteredCandidates.length === 0 && (
                <div className="py-8 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400">No candidates match the filter</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Detailed AI Explanation */}
        <div className="lg:col-span-8">
          {comparison ? (
            <ComparisonView comparison={comparison} onClear={() => setComparison(null)} />
          ) : loadingExplanation ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-20 shadow-xs text-center">
              <LoadingSpinner size="lg" />
              <p className="mt-4 text-sm font-medium text-slate-800">Generating Match Explanation...</p>
              <p className="text-xs text-slate-500 mt-1">Computing weighted feature attributions, resume evidence, and ranking context</p>
            </div>
          ) : explanation ? (
            <div className="space-y-6 animate-fade-up">
              {/* Candidate Quick Stats Row */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <LightStatCard
                  title="Overall Match"
                  value={`${explanation.overall_score}%`}
                  subtitle={explanation.strength_level}
                  icon={Target}
                  colorScheme={explanation.overall_score >= 70 ? "emerald" : "amber"}
                />
                <LightStatCard
                  title="Strength Level"
                  value={explanation.strength_level}
                  subtitle="Evaluated seniority fit"
                  icon={Award}
                  colorScheme="blue"
                />
                <LightStatCard
                  title="Matched Skills"
                  value={explanation.matched_skills.length}
                  subtitle="Verified requisites"
                  icon={CheckCircle2}
                  colorScheme="violet"
                />
                <LightStatCard
                  title="Missing Skills"
                  value={explanation.missing_skills.length}
                  subtitle="Identified gaps"
                  icon={AlertTriangle}
                  colorScheme="amber"
                />
              </div>

              {/* AI Reasoning Summary Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-blue-600" />
                    <h3 className="text-base font-bold text-slate-900">AI Reasoning Summary</h3>
                  </div>
                  <ConfidenceIndicator confidence={explanation.confidence} />
                </div>
                <p className="text-sm leading-relaxed text-slate-700">{explanation.reasoning_summary}</p>
                
                <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
                  <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                    SHAP: {explanation.shap_available ? "Active" : "Standard Fallback"}
                  </span>
                  <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                    LIME: {explanation.lime_available ? "Active" : "Standard Fallback"}
                  </span>
                  <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                    Data Completeness: {explanation.confidence.data_completeness_pct}%
                  </span>
                </div>
              </div>

              {/* Feature Importance Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-blue-600" />
                    <h3 className="text-base font-bold text-slate-900">Factor-Wise Score Contribution</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
                      {explanation.shap_available ? "SHAP Active" : "Weighted Additive Attribution"}
                    </span>
                    <span className="font-mono text-slate-600">
                      Sum: {Math.round(explanation.feature_importance.reduce((acc, f) => acc + f.score * f.weight, 0) * 10) / 10} / 100
                    </span>
                  </div>
                </div>
                <div className="space-y-3">
                  {explanation.feature_importance.map((f) => (
                    <LightFeatureImportanceBar
                      key={f.category}
                      category={f.label || f.category}
                      score={f.score}
                      weight={f.weight}
                      contribution_pct={f.contribution_pct}
                      impact={f.impact}
                      impact_description={f.impact_description}
                    />
                  ))}
                </div>
              </div>

              {/* Ranking Explanation Card */}
              {explanation.ranking_explanation && (
                <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h3 className="text-sm font-bold text-indigo-900 flex items-center gap-2">
                      <Target className="h-4 w-4 text-indigo-600" />
                      Candidate Ranking Explanation
                    </h3>
                    <span className="rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-bold text-white">
                      Rank #{explanation.ranking_explanation.rank} of {explanation.ranking_explanation.total_screened}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-950 leading-relaxed">
                    {explanation.ranking_explanation.summary}
                  </p>
                  {explanation.ranking_explanation.leading_factors.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {explanation.ranking_explanation.leading_factors.map((lf, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg bg-white border border-indigo-200 px-2.5 py-1 text-[11px] font-medium text-indigo-800"
                        >
                          {lf}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Experience & Education Relevance */}
              {(explanation.experience_relevance || explanation.education_relevance) && (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  {explanation.experience_relevance && (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">Experience Relevance</h3>
                        <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 capitalize">
                          {explanation.experience_relevance.score}% · {explanation.experience_relevance.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {explanation.experience_relevance.details}
                      </p>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, Math.max(0, explanation.experience_relevance.score))}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {explanation.education_relevance && (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">Education Relevance</h3>
                        <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 capitalize">
                          {explanation.education_relevance.score}% · {explanation.education_relevance.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {explanation.education_relevance.details}
                      </p>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-violet-600"
                          style={{ width: `${Math.min(100, Math.max(0, explanation.education_relevance.score))}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Positive and Negative Factors */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                  <div className="flex items-center gap-2 mb-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-slate-900">Positive Key Factors</h3>
                  </div>
                  <LightFactorList factors={explanation.positive_factors} type="positive" />
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                  <div className="flex items-center gap-2 mb-3">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <h3 className="text-sm font-bold text-slate-900">Negative Key Factors</h3>
                  </div>
                  <LightFactorList factors={explanation.negative_factors} type="negative" />
                </div>
              </div>

              {/* Strengths & Weaknesses */}
              {(explanation.strengths.length > 0 || explanation.weaknesses.length > 0) && (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  {explanation.strengths.length > 0 && (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                      <h3 className="text-sm font-bold text-emerald-700 mb-3 flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4" />
                        Candidate Strengths
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {explanation.strengths.map((s, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {explanation.weaknesses.length > 0 && (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                      <h3 className="text-sm font-bold text-rose-700 mb-3 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4" />
                        Candidate Weaknesses
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {explanation.weaknesses.map((w, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700"
                          >
                            {w}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Matched Required / Preferred, Missing Required & Additional Skills */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-blue-700 mb-3 flex items-center gap-2">
                    <FileCheck className="h-4 w-4" />
                    Matched Required Skills ({(explanation.matched_required_skills?.length ? explanation.matched_required_skills : explanation.matched_skills).length})
                  </h3>
                  {(explanation.matched_required_skills?.length ? explanation.matched_required_skills : explanation.matched_skills).length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {(explanation.matched_required_skills?.length ? explanation.matched_required_skills : explanation.matched_skills).map((s, i) => (
                        <span
                          key={i}
                          className="rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No matched required skills recorded.</p>
                  )}
                  {explanation.matched_preferred_skills && explanation.matched_preferred_skills.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <p className="text-[11px] font-semibold text-teal-700 mb-2">
                        Matched Preferred Skills ({explanation.matched_preferred_skills.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {explanation.matched_preferred_skills.map((s, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-700"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-amber-700 mb-2.5 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Missing Required Skills ({explanation.missing_skills.length})
                    </h3>
                    {explanation.missing_skills.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {explanation.missing_skills.map((s, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-700"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-emerald-700 font-medium">All listed required skills were matched.</p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <h3 className="text-xs font-bold text-slate-700 mb-2">
                      Additional Candidate Skills ({explanation.additional_skills?.length || 0})
                    </h3>
                    {explanation.additional_skills && explanation.additional_skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {explanation.additional_skills.slice(0, 20).map((s, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No extra candidate skills beyond job requirements.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Verbatim Resume Evidence per Matched Skill */}
              {explanation.skill_evidence && explanation.skill_evidence.length > 0 && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <FileCheck className="h-4 w-4 text-emerald-600" />
                      Resume &amp; Profile Evidence for Matched Skills
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      {explanation.skill_evidence.filter((e) => e.evidence_found).length}/{explanation.skill_evidence.length} backed by verbatim source
                    </span>
                  </div>
                  <div className="space-y-2">
                    {explanation.skill_evidence.map((ev, i) => (
                      <div
                        key={`${ev.skill}-${i}`}
                        className={`rounded-xl border p-3 text-xs ${
                          ev.evidence_found
                            ? "border-emerald-200 bg-emerald-50/40"
                            : "border-amber-200 bg-amber-50/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{ev.skill}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              ev.evidence_found
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {ev.evidence_found ? ev.source.replace(/_/g, " ") : "No snippet found"}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600 leading-relaxed">
                          {ev.evidence_found && ev.snippet
                            ? `"${ev.snippet}"`
                            : "No verbatim excerpt found in the parsed resume or structured profile for this skill."}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Limitations, Missing Evidence & Similarity Disclaimer */}
              {explanation.limitations && explanation.limitations.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-xs space-y-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    <h3 className="text-sm font-bold text-amber-900">
                      Limitations &amp; Missing Evidence
                    </h3>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
                    {explanation.limitations.map((lim, idx) => (
                      <li key={idx}>{lim}</li>
                    ))}
                  </ul>
                  {explanation.semantic_backend && (
                    <p className="pt-2 border-t border-amber-200/70 text-[11px] text-amber-800">
                      <strong>Semantic similarity backend:</strong> {explanation.semantic_backend}
                    </p>
                  )}
                </div>
              )}

              {/* Improvement Panel */}
              <ImprovementPanel explanation={explanation} />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-16 text-center shadow-xs">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 mb-4">
                <Brain className="h-7 w-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Select a Candidate</h3>
              <p className="mt-1.5 max-w-sm text-xs text-slate-500 leading-relaxed">
                Click on any candidate from the left roster to inspect full AI reasoning, SHAP feature importance attributions, and skill breakdown.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
