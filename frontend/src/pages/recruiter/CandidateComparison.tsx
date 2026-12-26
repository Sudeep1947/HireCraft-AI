import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ShieldCheck,
  Printer,
  Users,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Award,
  Sparkles,
  Search,
  Scale,
  Briefcase,
  GraduationCap,
  FolderGit2,
  AlertCircle,
} from "lucide-react";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { compareCandidates } from "../../api/screening";
import { recruiterJobApi } from "../../api/jobs";
import type { CandidateComparisonResponse, CandidateComparisonItem } from "../../types/screening";
import type { JobApplication } from "../../types/jobs";

function HeadToHeadMetricRow({
  label,
  scoreA,
  scoreB,
  nameA,
  nameB,
}: {
  label: string;
  scoreA: number;
  scoreB: number;
  nameA: string;
  nameB: string;
}) {
  const diff = scoreA - scoreB;
  const isTie = diff === 0;
  const aLeads = diff > 0;

  return (
    <div className="flex items-center gap-3 py-2 text-xs">
      {/* Candidate A Score */}
      <span className="w-12 text-right font-bold text-slate-800 dark:text-white tabular-nums">
        {scoreA}%
      </span>

      {/* Candidate A Progress Bar (fills towards center / right) */}
      <div className="flex-1 h-3 bg-slate-200 dark:bg-[#1E293B] rounded-full overflow-hidden flex justify-end border border-slate-200/60 dark:border-[#203858]">
        <div
          className={`h-full rounded-full transition-all duration-500 shadow-sm ${
            aLeads ? "bg-emerald-500 dark:bg-emerald-400" : "bg-emerald-400/80 dark:bg-emerald-500/80"
          }`}
          style={{ width: `${Math.min(Math.max(scoreA, 0), 100)}%` }}
        />
      </div>

      {/* Centered Dimension Label */}
      <div className="min-w-[170px] max-w-[210px] text-center px-3 py-1.5 bg-slate-50 dark:bg-[#122441] border border-slate-200/80 dark:border-[#203858] rounded-md font-semibold text-slate-700 dark:text-white shadow-2xs">
        {label}
      </div>

      {/* Candidate B Progress Bar (fills towards right) */}
      <div className="flex-1 h-3 bg-slate-200 dark:bg-[#1E293B] rounded-full overflow-hidden flex justify-start border border-slate-200/60 dark:border-[#203858]">
        <div
          className={`h-full rounded-full transition-all duration-500 shadow-sm ${
            !aLeads && !isTie ? "bg-emerald-500 dark:bg-emerald-400" : "bg-emerald-400/80 dark:bg-emerald-500/80"
          }`}
          style={{ width: `${Math.min(Math.max(scoreB, 0), 100)}%` }}
        />
      </div>

      {/* Candidate B Score */}
      <span className="w-12 text-left font-bold text-slate-800 dark:text-white tabular-nums">
        {scoreB}%
      </span>

      {/* Delta Indicator */}
      <div className="w-20 text-center shrink-0">
        {isTie ? (
          <span className="inline-block text-[10px] font-bold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-[#122441] border border-transparent dark:border-[#203858] px-2 py-0.5 rounded-full">
            Equal
          </span>
        ) : aLeads ? (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-100 dark:border-indigo-800 px-2 py-0.5 rounded-full">
            +{diff}% {nameA.split(" ")[0]}
          </span>
        ) : (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-100 dark:border-emerald-800 px-2 py-0.5 rounded-full">
            +{Math.abs(diff)}% {nameB.split(" ")[0]}
          </span>
        )}
      </div>
    </div>
  );
}

export function CandidateComparison() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [comparison, setComparison] = useState<CandidateComparisonResponse | null>(null);

  // Fallback candidate selector when fewer than 2 candidates passed
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [selectedToCompare, setSelectedToCompare] = useState<Set<string>>(new Set());
  const [candidateFilter, setCandidateFilter] = useState("");

  // Multi-candidate comparison tab index if > 2 candidates
  const [activePairIndex, setActivePairIndex] = useState<{ aIdx: number; bIdx: number }>({ aIdx: 0, bIdx: 1 });

  // Support both ?ids= and ?candidates= parameters
  const rawIds = searchParams.get("ids") || searchParams.get("candidates") || "";
  const candidateIds = useMemo(() => (rawIds ? rawIds.split(",").filter(Boolean) : []), [rawIds]);

  useEffect(() => {
    if (!id) return;

    async function load() {
      setLoading(true);
      try {
        if (candidateIds.length >= 2) {
          const data = await compareCandidates(id!, candidateIds);
          setComparison(data);
        } else {
          // Fetch applications so recruiter can choose candidates to compare
          const apps = await recruiterJobApi.getApplications(id!);
          setApplications(Array.isArray(apps) ? apps : []);
        }
      } catch (err) {
        console.error("Failed to load candidate comparison/applications:", err);
        if (candidateIds.length >= 2) {
          addToast("Failed to load candidate comparison", "error");
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, candidateIds.join(","), addToast]);

  function handleSelectCandidate(candId: string) {
    setSelectedToCompare((prev) => {
      const next = new Set(prev);
      if (next.has(candId)) next.delete(candId);
      else next.add(candId);
      return next;
    });
  }

  function handleTriggerComparison() {
    if (selectedToCompare.size < 2) {
      addToast("Please select at least 2 candidates to compare", "error");
      return;
    }
    const idsString = Array.from(selectedToCompare).join(",");
    setSearchParams({ candidates: idsString });
  }

  function handleSaveReport() {
    window.print();
    addToast("Comparison report ready for export/print", "success");
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
        <LoadingSpinner size="lg" />
        <p className="text-sm font-medium text-slate-500">Preparing candidate comparison matrix...</p>
      </div>
    );
  }

  // Selection view if fewer than 2 candidates selected
  if (!comparison || comparison.candidates.length < 2) {
    const filteredApps = applications.filter((app) => {
      const q = candidateFilter.toLowerCase();
      return (
        (app.candidate_name || "").toLowerCase().includes(q) ||
        (app.candidate_email || "").toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6 print:hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/recruiter/jobs/${id}`)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Job
            </button>
            <div className="h-4 w-px bg-slate-200" />
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Candidate Comparison</h1>
              <p className="text-xs text-slate-500">Select candidates to generate a side-by-side evaluation</p>
            </div>
          </div>
        </div>

        {/* Selection Card */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-[#203858]">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Select Candidates to Compare</h2>
              <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                Choose at least 2 candidates from this job to generate a side-by-side AI evaluation report.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter candidates..."
                  value={candidateFilter}
                  onChange={(e) => setCandidateFilter(e.target.value)}
                  className="pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441] text-slate-900 dark:text-white focus:bg-white dark:focus:bg-[#122441] focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 w-56 transition-all"
                />
              </div>
              <button
                onClick={handleTriggerComparison}
                disabled={selectedToCompare.size < 2}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-all"
              >
                <Scale className="w-4 h-4" />
                Compare ({selectedToCompare.size}) Selected
              </button>
            </div>
          </div>

          {filteredApps.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No applicants found</p>
              <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-1">
                {candidateFilter ? "Try adjusting your search filter." : "Applicants will appear here once submitted."}
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredApps.map((app) => {
                const isChecked = selectedToCompare.has(app.candidate_id);
                const score = app.overall_match_score ?? app.screening_result?.overall_match_score ?? null;

                return (
                  <div
                    key={app.id}
                    onClick={() => handleSelectCandidate(app.candidate_id)}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      isChecked
                        ? "border-blue-500 bg-blue-50/30 dark:bg-blue-950/40 shadow-xs ring-1 ring-blue-500"
                        : "border-slate-200/80 dark:border-[#203858] bg-white dark:bg-[#122441]/40 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/50 dark:hover:bg-[#122441]/80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">{app.candidate_name || "Applicant"}</p>
                          <p className="text-xs text-slate-500 dark:text-[#A9B9D0] truncate max-w-[180px]">{app.candidate_email}</p>
                        </div>
                      </div>

                      {score !== null ? (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold shrink-0 ${
                            score >= 80
                              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                              : score >= 60
                              ? "bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300"
                              : score >= 40
                              ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                              : "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300"
                          }`}
                        >
                          {score}%
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] text-slate-500 dark:text-[#A9B9D0] font-medium">
                          Pending
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active compared candidates
  const a: CandidateComparisonItem = comparison.candidates[activePairIndex.aIdx] || comparison.candidates[0];
  const b: CandidateComparisonItem = comparison.candidates[activePairIndex.bIdx] || comparison.candidates[1];

  // Calculated overall differences
  const scoreDiff = a.overall_match_score - b.overall_match_score;
  const aLeadsOverall = scoreDiff > 0;
  const overallLeader = aLeadsOverall ? a : b;
  const overallFollower = aLeadsOverall ? b : a;
  const overallMargin = Math.abs(scoreDiff);

  // Dimension lists for side-by-side display
  const dimensionList = [
    { label: "Skills Match", key: "skill_match_score" as const, icon: Briefcase },
    { label: "Experience", key: "experience_match_score" as const, icon: TrendingUp },
    { label: "Education", key: "education_match_score" as const, icon: GraduationCap },
    { label: "Projects", key: "project_match_score" as const, icon: FolderGit2 },
    { label: "Certifications", key: "certification_match_score" as const, icon: Award },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6 font-sans">
      {/* ── Top Header ──────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/recruiter/jobs/${id}`)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Job
          </button>
          <div className="h-4 w-px bg-slate-200" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Candidate Comparison</h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              {comparison.job_title || "Role Evaluation"}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 print:hidden">
          <button
            onClick={handleSaveReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs transition-all"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            Export / Print Report
          </button>
          <button
            onClick={() => {
              setComparison(null);
              setSearchParams({});
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-white px-3.5 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 shadow-xs transition-all"
          >
            <Users className="w-3.5 h-3.5" />
            Change Candidates
          </button>
        </div>
      </div>

      {/* ── Multi-Candidate Pair Selector (if 3+ candidates passed) ── */}
      {comparison.candidates.length > 2 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs flex items-center justify-between text-xs print:hidden">
          <span className="font-semibold text-slate-700">
            Comparing {comparison.candidates.length} candidates. Select active pair:
          </span>
          <div className="flex items-center gap-2">
            <select
              value={activePairIndex.aIdx}
              onChange={(e) => setActivePairIndex((prev) => ({ ...prev, aIdx: Number(e.target.value) }))}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-800"
            >
              {comparison.candidates.map((c, i) => (
                <option key={c.candidate_id} value={i} disabled={i === activePairIndex.bIdx}>
                  Candidate A: {c.candidate_name} ({c.overall_match_score}%)
                </option>
              ))}
            </select>
            <span className="text-slate-400 font-bold">vs</span>
            <select
              value={activePairIndex.bIdx}
              onChange={(e) => setActivePairIndex((prev) => ({ ...prev, bIdx: Number(e.target.value) }))}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-800"
            >
              {comparison.candidates.map((c, i) => (
                <option key={c.candidate_id} value={i} disabled={i === activePairIndex.aIdx}>
                  Candidate B: {c.candidate_name} ({c.overall_match_score}%)
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* ── Standardized & Blind Evaluation Notice ────────────────── */}
      <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 p-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/60 p-2 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
              Standardized & Blind Candidate Evaluation Applied
            </h4>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5 leading-relaxed">
              Identical evaluation criteria applied across candidates. Protected demographic indicators (gender, ethnicity, age, marital status, nationality) and non-job-related personal attributes are strictly excluded from AI scoring and ranking models.
            </p>
          </div>
        </div>
      </div>

      {/* ── Side-by-side Candidate Cards (Overview & Technical Evaluation) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { cand: a, label: "CANDIDATE A", tagColor: "text-indigo-600 dark:text-indigo-400" },
          { cand: b, label: "CANDIDATE B", tagColor: "text-blue-600 dark:text-blue-400" },
        ].map(({ cand, label, tagColor }) => (
          <div
            key={cand.candidate_id}
            className="rounded-2xl border border-slate-200/90 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs flex flex-col justify-between"
          >
            <div>
              {/* Card Header */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-[#203858]">
                <div>
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${tagColor}`}>
                    {label}
                  </span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{cand.candidate_name}</h3>
                  <p className="text-xs text-slate-500 dark:text-[#A9B9D0]">{cand.candidate_email}</p>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`inline-block rounded-full px-3.5 py-1 text-xs font-bold shadow-2xs ${
                      cand.overall_match_score >= 80
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                        : cand.overall_match_score >= 60
                        ? "bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300"
                        : cand.overall_match_score >= 40
                        ? "bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                        : "bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {cand.overall_match_score}% Compatibility
                  </span>
                </div>
              </div>

              {/* Evaluation Dimensions */}
              <div className="mt-5 space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Evaluation Dimensions
                </h4>

                {dimensionList.map(({ label: dimLabel, key }) => {
                  const val = cand[key] ?? 0;
                  return (
                    <div key={dimLabel} className="flex items-center gap-3">
                      <span className="w-28 text-xs font-medium text-slate-600 dark:text-[#CBD5E1] shrink-0">
                        {dimLabel}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-[#122441] border border-transparent dark:border-[#203858]/60">
                        <div
                          className="h-full rounded-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-500 shadow-sm"
                          style={{ width: `${Math.min(Math.max(val, 0), 100)}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-xs font-bold text-slate-700 dark:text-white tabular-nums">
                        {val}%
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Matched Skills */}
              <div className="mt-5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Matched Skills
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {(cand.matched_skills || []).map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-700/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      {skill}
                    </span>
                  ))}
                  {(!cand.matched_skills || cand.matched_skills.length === 0) && (
                    <span className="text-xs text-slate-400 dark:text-slate-400 italic">None identified</span>
                  )}
                </div>
              </div>
            </div>

            {/* Recommendation Footer */}
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-[#203858] flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-[#A9B9D0]">Recommendation:</span>
              <span
                className={`text-xs font-bold uppercase tracking-wider ${
                  cand.recommendation === "strongly_recommend" || cand.recommendation === "recommend"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : cand.recommendation === "consider"
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-rose-700 dark:text-rose-400"
                }`}
              >
                {cand.recommendation ? cand.recommendation.replace(/_/g, " ") : "ADVANCE TO HR"}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Head-to-Head Metric Comparison ─────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Head-to-Head Metric Comparison
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">
              Direct side-by-side comparison across all objective qualification factors
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-white bg-indigo-50/70 dark:bg-indigo-950/60 border border-indigo-100/80 dark:border-indigo-800 px-3 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-indigo-600" />
              Candidate A: {a.candidate_name} ({a.overall_match_score}%)
            </span>
            <span className="text-slate-400 font-bold">vs</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-white bg-emerald-50/70 dark:bg-emerald-950/60 border border-emerald-100/80 dark:border-emerald-800 px-3 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              Candidate B: {b.candidate_name} ({b.overall_match_score}%)
            </span>
          </div>
        </div>

        {/* Comparison Rows */}
        <div className="space-y-1 divide-y divide-slate-100/80 dark:divide-[#203858]">
          <HeadToHeadMetricRow
            label="Overall Compatibility"
            scoreA={a.overall_match_score}
            scoreB={b.overall_match_score}
            nameA={a.candidate_name}
            nameB={b.candidate_name}
          />
          <HeadToHeadMetricRow
            label="Skills Match"
            scoreA={a.skill_match_score}
            scoreB={b.skill_match_score}
            nameA={a.candidate_name}
            nameB={b.candidate_name}
          />
          <HeadToHeadMetricRow
            label="Experience Fit"
            scoreA={a.experience_match_score}
            scoreB={b.experience_match_score}
            nameA={a.candidate_name}
            nameB={b.candidate_name}
          />
          <HeadToHeadMetricRow
            label="Education Fit"
            scoreA={a.education_match_score}
            scoreB={b.education_match_score}
            nameA={a.candidate_name}
            nameB={b.candidate_name}
          />
          <HeadToHeadMetricRow
            label="Projects Fit"
            scoreA={a.project_match_score}
            scoreB={b.project_match_score}
            nameA={a.candidate_name}
            nameB={b.candidate_name}
          />
          <HeadToHeadMetricRow
            label="Certifications"
            scoreA={a.certification_match_score}
            scoreB={b.certification_match_score}
            nameA={a.candidate_name}
            nameB={b.candidate_name}
          />
        </div>
      </div>

      {/* ── Skills Comparison (Side-by-Side) ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { cand: a, label: "Candidate A", name: a.candidate_name },
          { cand: b, label: "Candidate B", name: b.candidate_name },
        ].map(({ cand, label, name }) => (
          <div key={cand.candidate_id} className="rounded-2xl border border-slate-200/90 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-[#203858] pb-3">
              <span className="text-[11px] font-bold text-slate-400 dark:text-[#A9B9D0] uppercase tracking-wider">{label}</span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{name} — Skills Spectrum</h3>
            </div>

            {/* Matched Skills */}
            <div>
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Matched Core Skills ({(cand.matched_skills || []).length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(cand.matched_skills || []).map((s) => (
                  <span
                    key={s}
                    className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/60 dark:border-emerald-800 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                  >
                    {s}
                  </span>
                ))}
                {(!cand.matched_skills || cand.matched_skills.length === 0) && (
                  <span className="text-xs text-slate-400 dark:text-[#A9B9D0] italic">No matched skills recorded</span>
                )}
              </div>
            </div>

            {/* Missing Required Skills */}
            <div>
              <p className="text-xs font-semibold text-rose-800 dark:text-rose-300 mb-2 flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                Missing Required Skills ({(cand.missing_required_skills || []).length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(cand.missing_required_skills || []).map((s) => (
                  <span
                    key={s}
                    className="rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200/60 dark:border-rose-800 px-2.5 py-1 text-xs font-medium text-rose-800 dark:text-rose-300"
                  >
                    &times; {s}
                  </span>
                ))}
                {(!cand.missing_required_skills || cand.missing_required_skills.length === 0) && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">None &bull; Meets all requirements</span>
                )}
              </div>
            </div>

            {/* Transferable Skills (if any) */}
            {cand.transferable_skills && cand.transferable_skills.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-300 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  Transferable Skills ({cand.transferable_skills.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {cand.transferable_skills.map((item: any, i: number) => {
                    const str =
                      typeof item === "string"
                        ? item
                        : `${item.candidate_skill || ""} → ${item.required_skill || ""}`;
                    return (
                      <span
                        key={i}
                        className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/60 dark:border-indigo-800 px-2.5 py-1 text-xs font-medium text-indigo-800 dark:text-indigo-300"
                      >
                        {str}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ── Strengths & Skill Gaps (Side-by-Side) ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { cand: a, label: "Candidate A", name: a.candidate_name },
          { cand: b, label: "Candidate B", name: b.candidate_name },
        ].map(({ cand, label, name }) => (
          <div key={cand.candidate_id} className="rounded-2xl border border-slate-200/90 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-[#203858] pb-3">
              <span className="text-[11px] font-bold text-slate-400 dark:text-[#A9B9D0] uppercase tracking-wider">{label}</span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{name} — Profile Analysis</h3>
            </div>

            {/* Strengths */}
            <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60 p-4">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Key Identified Strengths
              </p>
              <ul className="space-y-1.5 text-xs text-emerald-800 dark:text-emerald-200 pl-4 list-disc">
                {(cand.strengths || []).map((s, idx) => (
                  <li key={idx} className="leading-relaxed">{s}</li>
                ))}
                {(!cand.strengths || cand.strengths.length === 0) && (
                  <li className="list-none -ml-4 text-slate-400 italic">No specific strengths highlighted</li>
                )}
              </ul>
            </div>

            {/* Weaknesses / Skill Gaps */}
            <div className="rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/60 p-4">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 mb-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Areas for Development & Review
              </p>
              <ul className="space-y-1.5 text-xs text-amber-800 dark:text-amber-200 pl-4 list-disc">
                {(cand.development_recommendations && cand.development_recommendations.length > 0
                  ? cand.development_recommendations
                  : cand.weaknesses && cand.weaknesses.length > 0
                  ? cand.weaknesses
                  : []
                ).map((w, idx) => (
                  <li key={idx} className="leading-relaxed">{w}</li>
                ))}
                {(!cand.weaknesses || cand.weaknesses.length === 0) &&
                  (!cand.development_recommendations || cand.development_recommendations.length === 0) && (
                  <li className="list-none -ml-4 text-emerald-700 dark:text-emerald-400 font-medium">No major deficits detected</li>
                )}
              </ul>
            </div>

            {/* AI Reasoning Rationale */}
            {(cand.ai_reasoning_summary || (cand.explanation_report as any)?.score_explanation) && (
              <div className="rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 p-4">
                <p className="text-xs font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  AI Reasoning Rationale
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {cand.ai_reasoning_summary || (cand.explanation_report as any)?.score_explanation}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ── Final Comparison Summary Card ───────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs">
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-blue-100/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 shrink-0">
            <Scale className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Executive Comparison Summary
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">
              Automated synthesis based on blind standardized criteria for {comparison.job_title}
            </p>

            <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-[#122441] border border-slate-200/80 dark:border-[#203858] text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {overallMargin > 0 ? (
                <>
                  <strong className="text-slate-900 dark:text-white font-bold">{overallLeader.candidate_name}</strong> holds a{" "}
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">+{overallMargin}%</span> composite advantage over{" "}
                  <strong className="text-slate-900 dark:text-white font-bold">{overallFollower.candidate_name}</strong>.{" "}
                  {overallLeader.skill_match_score > overallFollower.skill_match_score
                    ? `${overallLeader.candidate_name} demonstrates stronger alignment across verified technical proficiencies.`
                    : `${overallLeader.candidate_name} shows balanced strength across experience, education, and domain execution.`}
                </>
              ) : (
                <>
                  Both <strong className="text-slate-900 dark:text-white">{a.candidate_name}</strong> and{" "}
                  <strong className="text-slate-900 dark:text-white">{b.candidate_name}</strong> demonstrate equivalent composite
                  compatibility ({a.overall_match_score}%). Review individual sub-dimension scores and portfolio
                  depth to determine candidate selection.
                </>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33]">
                <span className="text-[11px] font-bold text-slate-400 dark:text-[#A9B9D0] uppercase tracking-wider block mb-1">
                  Candidate A Recommendation
                </span>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  {a.candidate_name} &rarr;{" "}
                  <span className="text-emerald-700 dark:text-emerald-400 uppercase">
                    {a.recommendation ? a.recommendation.replace(/_/g, " ") : "Advance"}
                  </span>
                </p>
                <p className="text-slate-500 dark:text-[#A9B9D0] text-[11px] mt-1">
                  Overall Compatibility: {a.overall_match_score}% &bull; Skills Match: {a.skill_match_score}%
                </p>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33]">
                <span className="text-[11px] font-bold text-slate-400 dark:text-[#A9B9D0] uppercase tracking-wider block mb-1">
                  Candidate B Recommendation
                </span>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  {b.candidate_name} &rarr;{" "}
                  <span className="text-emerald-700 dark:text-emerald-400 uppercase">
                    {b.recommendation ? b.recommendation.replace(/_/g, " ") : "Advance"}
                  </span>
                </p>
                <p className="text-slate-500 dark:text-[#A9B9D0] text-[11px] mt-1">
                  Overall Compatibility: {b.overall_match_score}% &bull; Skills Match: {b.skill_match_score}%
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
