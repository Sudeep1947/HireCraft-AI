import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  Award,
  AlertTriangle,
  Compass,
  Briefcase,
  CheckCircle2,
  FileText,
  Target,
  ArrowRight,
  TrendingUp,
  RefreshCw,
  ExternalLink,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import type { CandidateInsightsResponse } from "../../types/analytics";

export function CandidateInsightsPage() {
  const [data, setData] = useState<CandidateInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getCandidateInsights()
      .then(setData)
      .catch((err) => {
        console.error("Candidate insights error:", err);
        setError("Failed to load your career insights. Please try again.");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-10 w-72" />
        <div className="skeleton h-44 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="skeleton h-72 w-full" />
          <div className="skeleton h-72 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-6 text-center text-red-700 dark:text-red-400">
        <AlertTriangle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error || "Unable to display career insights at this time."}</p>
        <button
          onClick={fetchData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const score = data.career_readiness_score ?? 0;
  const label = data.career_readiness_label || "Developing";

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/40">
              <Sparkles className="h-5 w-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              AI Career Insights & Intelligence
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Personalized career growth recommendations derived from your live applications, verified skills, and interview evaluations.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#122441] transition-all shadow-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/candidate/analytics"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-xs"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            View Analytics
          </Link>
        </div>
      </div>

      {/* ── Hero Card: Career Readiness ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-900 via-blue-900 to-[#0B1730] text-white p-6 sm:p-8 shadow-xl border border-indigo-700/30">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-200 border border-blue-400/30">
              <Award className="h-3.5 w-3.5 text-amber-300" />
              Real-Time Market Benchmark
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Overall Career Readiness: {label}
            </h2>
            <p className="text-sm text-blue-100/90 leading-relaxed">
              Based on your active resume screening evaluations, technical skill matches, and assessment results against open industry opportunities.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/candidate/jobs"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-900 hover:bg-blue-50 transition-all shadow-sm"
              >
                Browse Matching Jobs <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/candidate/resume"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all"
              >
                Optimize Resume
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs min-w-[200px]">
            <span className="text-4xl sm:text-5xl font-black text-white tracking-tight">
              {score}%
            </span>
            <span className="text-xs uppercase tracking-wider font-semibold text-blue-200 mt-1">
              Readiness Index
            </span>
            <div className="w-full bg-white/20 h-2 rounded-full mt-3 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-cyan-300 rounded-full transition-all duration-700"
                style={{ width: `${score}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 1: Strongest Skills vs Missing Skills ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Strongest Skills */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-500" />
              Your Strongest Verified Skills
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">From DB Records</span>
          </div>

          <div className="mt-4 space-y-3.5">
            {data.strongest_verified_skills.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 dark:text-[#A9B9D0]">
                No verified skills recorded yet. Add skills to your profile to generate benchmarks.
              </div>
            ) : (
              data.strongest_verified_skills.map((skill) => (
                <div key={skill.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{skill.label}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">{skill.percentage}% Proficiency</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                      style={{ width: `${Math.min(skill.percentage, 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Missing Skills */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Skills to Acquire for Relevant Job Matches
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Gap Analysis</span>
          </div>

          <div className="mt-4 space-y-3.5">
            {data.missing_skills.length === 0 ? (
              <div className="text-center py-8 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                Awesome! No missing skills identified against your screened jobs.
              </div>
            ) : (
              data.missing_skills.map((skill) => (
                <div key={skill.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{skill.label}</span>
                    <span className="text-amber-600 dark:text-amber-400 font-medium">Appears in {skill.count} relevant job(s)</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-400 transition-all duration-500"
                      style={{ width: `${Math.min(skill.percentage, 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Row 2: Suitable Job Roles ── */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-blue-500" />
              Top Job Roles Compatible with Your Profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-0.5">
              Matched against open positions in the platform based on verified skill alignment.
            </p>
          </div>
          <Link
            to="/candidate/jobs"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
          >
            Explore All <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.suitable_job_roles.length === 0 ? (
            <div className="col-span-full py-8 text-center text-xs text-slate-400 dark:text-[#A9B9D0]">
              No active job positions found. Check back later or update your skills.
            </div>
          ) : (
            data.suitable_job_roles.map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-slate-200 dark:border-[#203858] p-4 bg-slate-50/50 dark:bg-[#122441]/40 flex flex-col justify-between hover:border-blue-500/50 transition-all group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                      {job.company}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200/50 dark:border-blue-800/40">
                      {job.match_score}% Match
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {job.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-1">{job.location || "Remote / Hybrid"}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-[#203858]/60 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 dark:text-[#A9B9D0]">Open for application</span>
                  <Link
                    to={`/candidate/jobs/${job.id}`}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline"
                  >
                    View Details <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Row 3: Actionable Improvement Guidance ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Recommended Skills */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <Target className="h-4 w-4 text-violet-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recommended Skills</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-2 mb-3">
            High-yield skills that appear repeatedly across top applicant requirements:
          </p>
          <div className="space-y-2">
            {data.recommended_skills_to_improve.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 p-2.5 rounded-xl bg-violet-50/50 dark:bg-violet-950/20 border border-violet-100 dark:border-violet-900/40 text-xs text-slate-700 dark:text-slate-200"
              >
                <span className="h-5 w-5 rounded-full bg-violet-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Interview & Assessment Prep */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <CheckCircle2 className="h-4 w-4 text-teal-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Evaluation Improvement</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-2 mb-3">
            Key areas to sharpen based on interview evaluations & test scores:
          </p>
          <div className="space-y-2">
            {[...data.interview_improvement_areas, ...data.assessment_improvement_areas]
              .slice(0, 4)
              .map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 p-2.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/40 text-xs text-slate-700 dark:text-slate-200"
                >
                  <span className="h-5 w-5 rounded-full bg-teal-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                    ✓
                  </span>
                  <span>{item}</span>
                </div>
              ))}
          </div>
        </div>

        {/* Resume Recommendations */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <FileText className="h-4 w-4 text-blue-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Resume Optimization</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A9B9D0] mt-2 mb-3">
            Real insights from your latest uploaded resume parsing & scoring:
          </p>
          <div className="space-y-2">
            {data.resume_improvement_recommendations.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 p-2.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 text-xs text-slate-700 dark:text-slate-200"
              >
                <span className="h-5 w-5 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  ★
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Row 4: Career Goals Progress ── */}
      {data.career_goals_progress.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="h-4 w-4 text-indigo-500" />
              Career Milestones & Goal Progress
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Application & Verification Progress</span>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {data.career_goals_progress.map((goal, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-[#203858] p-4 bg-slate-50/40 dark:bg-[#122441]/30"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{goal.goal}</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">{goal.progress_pct}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#122441] overflow-hidden mb-2">
                  <div
                    className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-500"
                    style={{ width: `${goal.progress_pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0]">
                  {goal.current} of {goal.target} completed
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
