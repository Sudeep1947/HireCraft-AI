import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Target, TrendingUp, AlertCircle, CheckCircle, ArrowRight } from "lucide-react";

import { MatchScoreCard } from "../../components/screening/MatchScoreCard";
import { SkillGapReport } from "../../components/screening/SkillGapReport";
import { useToast } from "../../contexts/ToastContext";
import { getMyMatch } from "../../api/screening";
import type { CandidateMatchReport, StructuredCompatibilityReport, CandidateCompatibilityReport, TransferableSkillMatch } from "../../types/screening";

// ─── Helpers ────────────────────────────────────────────────────────────────

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 80 ? "bg-emerald-500" : score >= 60 ? "bg-sky-500" : score >= 40 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex items-center gap-3">
      <span className="w-28 text-xs text-gray-500 shrink-0">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-medium text-gray-700 w-8 text-right">{score}%</span>
    </div>
  );
}

function SkillBadge({ name, variant }: { name: string; variant: "success" | "danger" | "warning" | "info" | "neutral" }) {
  const styles = {
    success: "bg-emerald-100 text-emerald-800 border border-emerald-200",
    danger: "bg-rose-100 text-rose-800 border border-rose-200",
    warning: "bg-amber-100 text-amber-800 border border-amber-200",
    info: "bg-sky-100 text-sky-800 border border-sky-200",
    neutral: "bg-gray-100 text-gray-700 border border-gray-200",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[variant]}`}>
      {name}
    </span>
  );
}

// ─── Component ───────────────────────────────────────────────────────────────

export function CandidateJobMatchReport() {
  const { id } = useParams<{ id: string }>();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<CandidateMatchReport | null>(null);

  useEffect(() => {
    if (!id) return;
    async function load() {
      try {
        const data = await getMyMatch(id!);
        setReport(data);
      } catch {
        addToast("Failed to load match report", "error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, addToast]);

  if (loading)
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-9 w-64" />
        <div className="skeleton h-56 w-full" />
        <div className="skeleton h-44 w-full" />
        <div className="skeleton h-44 w-full" />
      </div>
    );

  if (!report || !report.screening) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div>
          <h1 className="page-title">My Match Report</h1>
          <p className="page-subtitle">See how you match against this job</p>
        </div>
        <div className="empty-state">
          <Target className="mb-3 h-10 w-10 text-gray-300" aria-hidden="true" />
          <p className="text-sm text-gray-500">
            No screening data available for this job yet. Apply and wait for the recruiter to run screening.
          </p>
        </div>
      </div>
    );
  }

  const { screening, job_title, candidate_name, skill_gap, improvement_suggestions,
          match_details, explanation_report } = report;

  // Extract match detail from explanation_report (preferred) or match_details
  const expReport = explanation_report as (StructuredCompatibilityReport & CandidateCompatibilityReport) | undefined;

  const reqDetail = expReport?.required_skills_match ?? expReport?.required_skills;
  const prefDetail = expReport?.preferred_skills_match ?? expReport?.preferred_skills;
  const expCompat = expReport?.experience_compatibility;
  const eduCompat = expReport?.education_compatibility;
  const transferable: TransferableSkillMatch[] = expReport?.transferable_skills_recognized ?? [];

  const matchedRequired: string[] = match_details?.matched_required ?? reqDetail?.matched ?? [];
  const missingRequired: string[] = match_details?.missing_required ?? reqDetail?.missing ?? screening.missing_required_skills ?? [];
  const missingPreferred: string[] = match_details?.missing_preferred ?? prefDetail?.missing ?? screening.missing_preferred_skills ?? [];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">My Match Report</h1>
          <p className="page-subtitle">
            Compatibility breakdown for{" "}
            <span className="font-semibold text-gray-900">{job_title}</span>
          </p>
        </div>
        <Link
          to="/candidate/jobs"
          className="btn-secondary btn-sm flex items-center gap-1.5"
        >
          ← Browse jobs
        </Link>
      </div>

      {/* Main score card */}
      <MatchScoreCard
        screening={screening}
        candidateName={candidate_name}
        jobTitle={job_title}
      />

      {/* ── Skill match breakdown ──────────────────────────────────────── */}
      {(matchedRequired.length > 0 || missingRequired.length > 0 || transferable.length > 0) && (
        <div className="card p-6 space-y-5">
          <h2 className="section-title">Skill Match Breakdown</h2>

          {/* Required skills summary bar */}
          {reqDetail && (
            <div className="rounded-xl bg-gray-50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Required Skills</span>
                <span className={`text-sm font-semibold ${reqDetail.percentage >= 70 ? "text-emerald-600" : reqDetail.percentage >= 40 ? "text-amber-600" : "text-rose-600"}`}>
                  {reqDetail.matched_count}/{reqDetail.total_count} matched ({Math.round(reqDetail.percentage)}%)
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                <div
                  className={`h-full rounded-full ${reqDetail.percentage >= 70 ? "bg-emerald-500" : reqDetail.percentage >= 40 ? "bg-amber-500" : "bg-rose-500"}`}
                  style={{ width: `${reqDetail.percentage}%` }}
                />
              </div>
            </div>
          )}

          {/* Matched skills */}
          {matchedRequired.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                <CheckCircle className="h-3.5 w-3.5" />
                Matched Required Skills
              </p>
              <div className="flex flex-wrap gap-1.5">
                {matchedRequired.map((s) => (
                  <SkillBadge key={s} name={s} variant="success" />
                ))}
              </div>
            </div>
          )}

          {/* Transferable skills */}
          {transferable.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700">
                <ArrowRight className="h-3.5 w-3.5" />
                Transferable Skills Recognised
              </p>
              <div className="flex flex-wrap gap-1.5">
                {transferable.map((item) => (
                  <span
                    key={`${item.candidate_skill}-${item.required_skill}`}
                    className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                    title={item.explanation}
                  >
                    {item.candidate_skill} → {item.required_skill}
                    <span className="ml-1 text-amber-500">({Math.round(item.similarity * 100)}%)</span>
                  </span>
                ))}
              </div>
              <p className="mt-1 text-xs text-gray-400 italic">
                You have related experience that partially covers these requirements.
              </p>
            </div>
          )}

          {/* Missing required */}
          {missingRequired.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-700">
                <AlertCircle className="h-3.5 w-3.5" />
                Missing Required Skills
              </p>
              <div className="flex flex-wrap gap-1.5">
                {missingRequired.map((s) => (
                  <SkillBadge key={s} name={s} variant="danger" />
                ))}
              </div>
            </div>
          )}

          {/* Missing preferred */}
          {missingPreferred.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Missing Preferred Skills
              </p>
              <div className="flex flex-wrap gap-1.5">
                {missingPreferred.map((s) => (
                  <SkillBadge key={s} name={s} variant="neutral" />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Experience & Education compatibility ──────────────────────── */}
      {(expCompat || eduCompat) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {expCompat && (
            <div className="card p-5">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-900">Experience Compatibility</h3>
                <span className={`text-lg font-bold ${expCompat.score >= 80 ? "text-emerald-600" : expCompat.score >= 60 ? "text-sky-600" : expCompat.score >= 40 ? "text-amber-600" : "text-rose-600"}`}>
                  {expCompat.score}%
                </span>
              </div>
              <p className="text-xs text-gray-500">{expCompat.details}</p>
              {expCompat.candidate_years !== undefined && (
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-gray-50 p-2">
                    <p className="text-gray-400">You have</p>
                    <p className="font-semibold text-gray-800">{expCompat.candidate_years} yrs</p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-2">
                    <p className="text-gray-400">Required</p>
                    <p className="font-semibold text-gray-800">{expCompat.required_years > 0 ? `${expCompat.required_years} yrs` : "Not specified"}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {eduCompat && (
            <div className="card p-5">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-900">Education Compatibility</h3>
                <span className={`text-lg font-bold ${eduCompat.score >= 80 ? "text-emerald-600" : eduCompat.score >= 60 ? "text-sky-600" : eduCompat.score >= 40 ? "text-amber-600" : "text-rose-600"}`}>
                  {eduCompat.score}%
                </span>
              </div>
              <p className="text-xs text-gray-500">{eduCompat.details}</p>
              {eduCompat.candidate_degrees?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {eduCompat.candidate_degrees.map((d) => (
                    <SkillBadge key={d} name={d} variant="info" />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Why this score (explanation) ─────────────────────────────── */}
      {expReport?.score_explanation && (
        <div className="card p-6">
          <h2 className="section-title mb-3">Why You Received This Score</h2>
          <p className="text-sm leading-relaxed text-gray-600">{expReport.score_explanation}</p>

          {expReport.positive_contributors && expReport.positive_contributors.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-600">
                What worked in your favour
              </p>
              <ul className="space-y-1">
                {expReport.positive_contributors.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                    <span className="mt-0.5 text-emerald-500">+</span> {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {expReport.missing_qualifications && expReport.missing_qualifications.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-600">
                What to work on
              </p>
              <ul className="space-y-1">
                {expReport.missing_qualifications.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                    <span className="mt-0.5 text-rose-500">−</span> {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ── Dimension scores ─────────────────────────────────────────── */}
      {match_details?.dimension_scores && Object.keys(match_details.dimension_scores).length > 0 && (
        <div className="card p-6">
          <h2 className="section-title mb-4">Score Breakdown by Dimension</h2>
          <div className="space-y-2.5">
            {Object.entries(match_details.dimension_scores).map(([dim, score]) => (
              <ScoreBar
                key={dim}
                label={dim.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                score={Math.round(score)}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Skill gap report ─────────────────────────────────────────── */}
      {skill_gap && <SkillGapReport skillGap={skill_gap} />}

      {/* ── Improvement suggestions ──────────────────────────────────── */}
      {improvement_suggestions && improvement_suggestions.length > 0 && (
        <div className="card p-6">
          <h2 className="section-title mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary-600" />
            Recommended Next Steps
          </h2>
          <ul className="space-y-2">
            {improvement_suggestions.map((s, i) => (
              <li key={i} className="flex items-start gap-2.5 rounded-xl bg-gray-50 p-3 text-sm text-gray-700">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-700">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
