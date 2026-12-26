import type {
  CandidateCompatibilityReport,
  RequiredSkillsMatchDetail,
  ScreeningResult,
  StrengthLevel,
  HiringRecommendation,
  StructuredCompatibilityReport,
  TransferableSkillMatch,
} from "../../types/screening";

const strengthColors: Record<StrengthLevel, string> = {
  excellent: "badge-success",
  good: "badge-info",
  average: "badge-warning",
  low: "badge-danger",
};

const recommendationColors: Record<HiringRecommendation, string> = {
  strongly_recommend: "badge-success",
  recommend: "badge-info",
  consider: "badge-warning",
  not_recommended: "badge-danger",
};

function formatRecommendation(rec: string): string {
  return rec.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function requiredMatchDetail(
  report?: StructuredCompatibilityReport | CandidateCompatibilityReport | null,
): RequiredSkillsMatchDetail | null {
  if (!report) return null;
  if ("required_skills_match" in report) return report.required_skills_match;
  if ("required_skills" in report) return report.required_skills;
  return null;
}

function preferredMatchDetail(
  report?: StructuredCompatibilityReport | CandidateCompatibilityReport | null,
) {
  if (!report) return null;
  if ("preferred_skills_match" in report) return report.preferred_skills_match;
  if ("preferred_skills" in report) return report.preferred_skills;
  return null;
}

function transferableItems(
  screening: ScreeningResult,
  report?: StructuredCompatibilityReport | CandidateCompatibilityReport | null,
): TransferableSkillMatch[] {
  if (screening.transferable_skills && screening.transferable_skills.length > 0) {
    return screening.transferable_skills;
  }
  return report?.transferable_skills_recognized ?? [];
}

function scoreBadge(score: number): string {
  return score >= 80 ? "badge-success" : score >= 60 ? "badge-info" : score >= 40 ? "badge-warning" : "badge-danger";
}

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 80 ? "bg-emerald-500" : score >= 60 ? "bg-sky-500" : score >= 40 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex items-center gap-3">
      <span className="w-28 text-xs text-ink-muted shrink-0">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-medium text-ink w-8 text-right">{score}%</span>
    </div>
  );
}

interface MatchScoreCardProps {
  screening: ScreeningResult;
  candidateName?: string;
  jobTitle?: string;
  compact?: boolean;
  /** Show weighting/contribution internals. Recruiter views only. */
  showInternalDetails?: boolean;
}

export function MatchScoreCard({
  screening,
  candidateName,
  jobTitle,
  compact,
  showInternalDetails = false,
}: MatchScoreCardProps) {
  const overall = screening.overall_match_score;
  const report = screening.explanation_report;
  const required = requiredMatchDetail(report);
  const preferred = preferredMatchDetail(report);
  const transferable = transferableItems(screening, report);
  const circumference = 2 * Math.PI * 40;
  const offset = circumference - (overall / 100) * circumference;
  const overallColor =
    overall >= 80 ? "#22c55e" : overall >= 60 ? "#3b82f6" : overall >= 40 ? "#eab308" : "#ef4444";

  if (compact) {
    return (
      <div className="card flex items-center gap-3 p-3">
        <svg width="48" height="48" viewBox="0 0 100 100" className="shrink-0">
          <circle cx="50" cy="50" r="40" fill="none" stroke="#e5e7eb" strokeWidth="8" />
          <circle
            cx="50" cy="50" r="40" fill="none" stroke={overallColor} strokeWidth="8"
            strokeDasharray={circumference} strokeDashoffset={offset}
            strokeLinecap="round" transform="rotate(-90 50 50)"
          />
          <text x="50" y="50" textAnchor="middle" dominantBaseline="central"
            className="text-lg font-bold" fill={overallColor}>
            {overall}
          </text>
        </svg>
        <div className="min-w-0">
          {candidateName && <p className="text-sm font-medium text-ink truncate">{candidateName}</p>}
          {jobTitle && <p className="text-xs text-ink-muted truncate">{jobTitle}</p>}
          <span className={`badge mt-1 ${strengthColors[screening.strength_level as StrengthLevel] || "badge-neutral"}`}>
            {screening.strength_level}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="card p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          {candidateName && <h3 className="text-lg font-semibold text-ink">{candidateName}</h3>}
          {jobTitle && <p className="text-sm text-ink-muted">{jobTitle}</p>}
        </div>
        <span className={`badge px-3 py-1 ${recommendationColors[screening.recommendation as HiringRecommendation] || "badge-neutral"}`}>
          {formatRecommendation(screening.recommendation)}
        </span>
      </div>

      <div className="flex items-center gap-6 mb-6">
        <div className="relative">
          <svg width="100" height="100" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" fill="none" stroke="#e5e7eb" strokeWidth="8" />
            <circle
              cx="50" cy="50" r="40" fill="none" stroke={overallColor} strokeWidth="8"
              strokeDasharray={circumference} strokeDashoffset={offset}
              strokeLinecap="round" transform="rotate(-90 50 50)"
            />
            <text x="50" y="46" textAnchor="middle" dominantBaseline="central"
              className="text-2xl font-bold" fill={overallColor}>
              {overall}
            </text>
            <text x="50" y="64" textAnchor="middle" className="text-xs fill-ink-muted">
              Overall
            </text>
          </svg>
        </div>
        <div className="flex-1 space-y-2">
          <ScoreBar label="Skills" score={screening.skill_match_score} />
          <ScoreBar label="Experience" score={screening.experience_match_score} />
          <ScoreBar label="Education" score={screening.education_match_score} />
          <ScoreBar label="Projects" score={screening.project_match_score} />
          <ScoreBar label="Certifications" score={screening.certification_match_score} />
          <ScoreBar label="Location" score={screening.location_match_score} />
          <ScoreBar label="Semantic" score={screening.semantic_match_score} />
        </div>
      </div>

      {screening.matched_skills && screening.matched_skills.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-medium text-ink-muted uppercase tracking-wide mb-2">Matched Skills</p>
          <div className="flex flex-wrap gap-1.5">
            {screening.matched_skills.map((s) => (
              <span key={s} className="badge badge-success">{s}</span>
            ))}
          </div>
        </div>
      )}

      {screening.missing_required_skills && screening.missing_required_skills.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-medium text-ink-muted uppercase tracking-wide mb-2">Missing Required Skills</p>
          <div className="flex flex-wrap gap-1.5">
            {screening.missing_required_skills.map((s) => (
              <span key={s} className="badge badge-danger">{s}</span>
            ))}
          </div>
        </div>
      )}

      {required && (
        <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
              Required skills match
            </p>
            <span className={`badge ${scoreBadge(Math.round(required.percentage))}`}>
              {required.matched_count}/{required.total_count} · {Math.round(required.percentage)}%
            </span>
          </div>
          {required.transferable.length > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              Partially covered by transferable skills: {required.transferable.join(", ")}
            </p>
          )}
        </div>
      )}

      {transferable.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-medium text-ink-muted uppercase tracking-wide mb-2">
            Transferable Skills Recognised
          </p>
          <div className="flex flex-wrap gap-1.5">
            {transferable.map((item) => (
              <span
                key={`${item.candidate_skill}-${item.required_skill}`}
                className="badge badge-warning"
                title={item.explanation}
              >
                {item.candidate_skill} → {item.required_skill} ({Math.round(item.similarity * 100)}%)
              </span>
            ))}
          </div>
        </div>
      )}

      {preferred && preferred.total_count > 0 && (
        <div className="mb-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted uppercase tracking-wide">
              Preferred Skills
            </p>
            <span className={`badge ${scoreBadge(Math.round(preferred.percentage))}`}>
              {preferred.matched_count}/{preferred.total_count} · {Math.round(preferred.percentage)}%
            </span>
          </div>
          {preferred.matched.length > 0 && (
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              {preferred.matched.map((s) => (
                <span key={`pref-${s}`} className="badge badge-info">{s}</span>
              ))}
            </div>
          )}
          {preferred.missing.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {preferred.missing.map((s) => (
                <span key={`pref-miss-${s}`} className="badge badge-neutral">{s}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {(report?.experience_compatibility || report?.education_compatibility) && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {report?.experience_compatibility && (
            <div className="rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Experience</p>
                <span className={`badge ${scoreBadge(report.experience_compatibility.score)}`}>
                  {report.experience_compatibility.score}%
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">{report.experience_compatibility.details}</p>
            </div>
          )}
          {report?.education_compatibility && (
            <div className="rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Education</p>
                <span className={`badge ${scoreBadge(report.education_compatibility.score)}`}>
                  {report.education_compatibility.score}%
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">{report.education_compatibility.details}</p>
            </div>
          )}
        </div>
      )}

      {report?.score_explanation && (
        <div className="mb-4 rounded-lg border border-gray-200 bg-white p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Why this score</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">{report.score_explanation}</p>
        </div>
      )}

      {(report?.positive_contributors?.length || report?.missing_qualifications?.length) && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {report?.positive_contributors && report.positive_contributors.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-emerald-600">
                Positive Contributors
              </p>
              <ul className="space-y-1">
                {report.positive_contributors.map((item, index) => (
                  <li key={`positive-${index}`} className="flex items-start gap-1 text-xs text-ink-muted">
                    <span className="mt-0.5 text-emerald-500">+</span> {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report?.missing_qualifications && report.missing_qualifications.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-rose-600">
                Missing / Partial Qualifications
              </p>
              <ul className="space-y-1">
                {report.missing_qualifications.map((item, index) => (
                  <li key={`missing-${index}`} className="flex items-start gap-1 text-xs text-ink-muted">
                    <span className="mt-0.5 text-rose-500">-</span> {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {showInternalDetails && report?.scoring_weights_applied && (
        <div className="mb-4 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
            Scoring weights applied
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Object.entries(report.scoring_weights_applied).map(([key, value]) => (
              <span key={key} className="badge badge-neutral">
                {key.replace(/_/g, " ")}: {Math.round(value * 100)}%
              </span>
            ))}
          </div>
          {report.dimension_contributions && report.dimension_contributions.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-ink-muted">
              {report.dimension_contributions.map((item) => (
                <li key={item.dimension}>
                  {item.label}: {item.score}% × {Math.round(item.weight * 100)}% = {item.contribution.toFixed(1)} pts
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 mt-4">
        {screening.strengths && screening.strengths.length > 0 && (
          <div>
            <p className="text-xs font-medium text-emerald-600 uppercase tracking-wide mb-1">Strengths</p>
            <ul className="space-y-1">
              {screening.strengths.map((s, i) => (
                <li key={i} className="text-xs text-ink-muted flex items-start gap-1">
                  <span className="text-emerald-500 mt-0.5">+</span> {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        {screening.weaknesses && screening.weaknesses.length > 0 && (
          <div>
            <p className="text-xs font-medium text-rose-600 uppercase tracking-wide mb-1">Weaknesses</p>
            <ul className="space-y-1">
              {screening.weaknesses.map((w, i) => (
                <li key={i} className="text-xs text-ink-muted flex items-start gap-1">
                  <span className="text-rose-500 mt-0.5">-</span> {w}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
