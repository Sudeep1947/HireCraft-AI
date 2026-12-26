import { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Trophy,
  Sparkles,
  Award,
  Search,
  TrendingUp,
  TrendingDown,
  Brain,
  ArrowRight,
  UserCheck,
  Star,
  Zap,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { getTopCandidates } from "../../api/screening";
import type { TopCandidatesResponse, TopCandidateItem } from "../../types/screening";

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 text-slate-950 font-black text-sm shadow-md shadow-amber-500/20 ring-2 ring-amber-300/80">
        🥇 1
      </div>
    );
  }
  if (rank === 2) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-200 to-slate-300 text-slate-800 font-black text-sm shadow-xs ring-2 ring-slate-300/80">
        🥈 2
      </div>
    );
  }
  if (rank === 3) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-600 to-orange-600 text-white font-black text-sm shadow-xs ring-2 ring-orange-300/80">
        🥉 3
      </div>
    );
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 text-slate-600 font-bold text-xs">
      #{rank}
    </div>
  );
}

function CandidateCard({ candidate }: { candidate: TopCandidateItem }) {
  const navigate = useNavigate();

  const scoreColor =
    candidate.overall_score >= 80 ? "text-emerald-700" :
    candidate.overall_score >= 60 ? "text-blue-700" :
    candidate.overall_score >= 40 ? "text-amber-700" : "text-rose-700";

  const levelColor =
    candidate.strength_level === "excellent"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : candidate.strength_level === "good"
        ? "bg-blue-50 text-blue-700 border-blue-200"
        : candidate.strength_level === "average"
          ? "bg-amber-50 text-amber-700 border-amber-200"
          : "bg-rose-50 text-rose-700 border-rose-200";

  const recLabel = candidate.recommendation
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const recColor =
    candidate.recommendation === "strongly_recommend"
      ? "bg-emerald-50 text-emerald-800 border-emerald-300"
      : candidate.recommendation === "recommend"
        ? "bg-purple-50 text-purple-800 border-purple-300"
        : candidate.recommendation === "consider"
          ? "bg-amber-50 text-amber-800 border-amber-300"
          : "bg-rose-50 text-rose-800 border-rose-300";

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs transition-all duration-200 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        {/* Left Side: Rank, Avatar, Details */}
        <div className="flex items-center gap-4 min-w-0">
          <RankBadge rank={candidate.rank} />

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-base shadow-xs ring-2 ring-blue-100 dark:ring-blue-900/60">
            {candidate.candidate_name.charAt(0).toUpperCase()}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                {candidate.candidate_name}
              </h3>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${levelColor}`}>
                {candidate.strength_level}
              </span>
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">{candidate.candidate_email}</p>
          </div>
        </div>

        {/* Right Side: Score, Rank Change, Actions */}
        <div className="flex items-center justify-between sm:justify-end gap-5 w-full sm:w-auto border-t sm:border-t-0 border-slate-100 dark:border-[#203858] pt-3 sm:pt-0">
          {/* Recommendation Pill */}
          <div className="hidden lg:flex flex-col items-end">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${recColor}`}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>{recLabel}</span>
            </span>
            <span className="text-[10px] text-slate-400 dark:text-[#A9B9D0] mt-1 font-medium">AI Recommendation</span>
          </div>

          {/* Overall Score */}
          <div className="text-right shrink-0">
            <div className="flex items-baseline gap-1 justify-end">
              <span className={`text-2xl font-extrabold tracking-tight ${scoreColor}`}>
                {candidate.overall_score}%
              </span>
            </div>
            {candidate.rank_change !== 0 ? (
              <p
                className={`text-[11px] font-semibold flex items-center justify-end gap-0.5 ${
                  candidate.rank_change > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {candidate.rank_change > 0 ? (
                  <>
                    <TrendingUp className="h-3 w-3" />
                    +{candidate.rank_change} pos
                  </>
                ) : (
                  <>
                    <TrendingDown className="h-3 w-3" />
                    {candidate.rank_change} pos
                  </>
                )}
              </p>
            ) : (
              <p className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">Steady rank</p>
            )}
          </div>

          {/* Action button */}
          <button
            onClick={() => navigate(`/recruiter/explainability?candidate_id=${candidate.candidate_id}`)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#122441] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-[#1e3a6a] dark:hover:text-white hover:text-blue-700 transition-all shadow-2xs"
          >
            <span>Explain</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Middle: Skills & Experience Gauges */}
      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#203858] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-semibold text-slate-600 dark:text-[#CBD5E1]">Skill Match</span>
            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">{candidate.skill_match}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#162744] overflow-hidden border border-slate-200/60 dark:border-[#203858]">
            <div
              className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-500 shadow-sm"
              style={{ width: `${Math.min(100, candidate.skill_match)}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-semibold text-slate-600 dark:text-[#CBD5E1]">Experience Match</span>
            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">{candidate.experience_match}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#162744] overflow-hidden border border-slate-200/60 dark:border-[#203858]">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500 shadow-sm"
              style={{ width: `${Math.min(100, candidate.experience_match)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom: Matched Skills Pills */}
      {candidate.matched_skills.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-300 mr-1">Matched Skills:</span>
          {candidate.matched_skills.slice(0, 6).map((s) => (
            <span
              key={s}
              className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
            >
              {s}
            </span>
          ))}
          {candidate.matched_skills.length > 6 && (
            <span className="rounded-lg bg-slate-100 dark:bg-[#122441] border border-slate-200 dark:border-[#203858] px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
              +{candidate.matched_skills.length - 6} more
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function TopCandidatesPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<TopCandidatesResponse | null>(null);
  const [search, setSearch] = useState("");
  const [filterLevel, setFilterLevel] = useState("all");

  useEffect(() => {
    async function load() {
      try {
        const result = await getTopCandidates(undefined, 20);
        setData(result);
      } catch {
        addToast("Failed to load top candidates", "error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [addToast]);

  const candidates = data?.candidates || [];

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const matchesLevel =
        filterLevel === "all" || c.strength_level.toLowerCase() === filterLevel.toLowerCase();
      if (!matchesLevel) return false;

      if (!search.trim()) return true;
      const term = search.toLowerCase();
      return (
        c.candidate_name.toLowerCase().includes(term) ||
        c.candidate_email.toLowerCase().includes(term) ||
        c.matched_skills.some((s) => s.toLowerCase().includes(term))
      );
    });
  }, [candidates, search, filterLevel]);

  // Aggregate stats
  const totalRanked = candidates.length;
  const topMatches = candidates.filter((c) => c.overall_score >= 80).length;
  const avgScore =
    totalRanked > 0
      ? Math.round(candidates.reduce((sum, c) => sum + c.overall_score, 0) / totalRanked)
      : 0;
  const recommendedCount = candidates.filter(
    (c) => c.recommendation === "strongly_recommend" || c.recommendation === "recommend"
  ).length;

  if (loading)
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Top Header / Hero Banner ── */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-amber-100 bg-gradient-to-r from-amber-50/80 via-orange-50/30 to-white dark:bg-[#0D1B33] dark:from-[#0D1B33] dark:via-[#0D1B33] dark:to-[#0D1B33] dark:border-[#203858] p-6 sm:p-8 shadow-xs">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-100/80 border border-amber-200 dark:bg-amber-950/50 dark:border-amber-800/60 dark:text-amber-300 px-3 py-1 text-xs font-semibold text-amber-800 mb-3">
              <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Multi-Dimensional AI Candidate Leaderboard</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
              Top Candidates
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-[#A9B9D0] font-normal leading-relaxed">
              AI-ranked best-fit candidates across active job postings with explainable match metrics.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/recruiter/explainability"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-500 hover:to-indigo-500"
            >
              <Brain className="h-4 w-4" />
              <span>Open Explainability</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── KPI Summary Cards ── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-blue-300 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Ranked Pool</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 border border-blue-200 text-blue-600">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalRanked}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Screened profiles</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-blue-300 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>80%+ Fit</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
              <Star className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{topMatches}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">High compatibility</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-blue-300 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Average Fit</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-50 border border-purple-200 text-purple-600">
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-purple-700">{avgScore}%</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Across leaderboard</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-blue-300 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Recommended</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-600">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{recommendedCount}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">For immediate interview</p>
        </div>
      </div>

      {/* ── Search and Filter Controls ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-lg">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search candidates by name, email, or skill..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 shadow-2xs transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs">
          {[
            { id: "all", label: "All" },
            { id: "excellent", label: "Excellent" },
            { id: "good", label: "Good" },
            { id: "average", label: "Average" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterLevel(tab.id)}
              className={`rounded-lg px-3 py-1.5 font-semibold capitalize transition-all ${
                filterLevel === tab.id
                  ? "bg-white text-blue-700 shadow-xs border border-slate-200/80 font-bold"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Candidate Cards List ── */}
      {filteredCandidates.length > 0 ? (
        <div className="space-y-3.5">
          {filteredCandidates.map((c) => (
            <CandidateCard key={`${c.candidate_id}-${c.candidate_name}`} candidate={c} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-16 text-center shadow-xs">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 mb-4">
            <Trophy className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No candidates ranked yet</h3>
          <p className="mt-1.5 max-w-sm text-xs text-slate-500 leading-relaxed">
            {search || filterLevel !== "all"
              ? "No candidates matched your search and filter criteria."
              : "No candidates have been ranked yet. Run AI screening on your job postings first."}
          </p>
        </div>
      )}
    </div>
  );
}
