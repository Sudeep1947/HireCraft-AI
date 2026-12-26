import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  AlertTriangle,
  Award,
  Clock,
  TrendingUp,
  Target,
  RefreshCw,
  Users,
} from "lucide-react";

import { analyticsApi } from "../../api/analytics";
import type { RecruiterInsightsResponse } from "../../types/analytics";

export function RecruiterInsightsPage() {
  const [data, setData] = useState<RecruiterInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    analyticsApi
      .getRecruiterInsights()
      .then(setData)
      .catch((err) => {
        console.error("Recruiter insights error:", err);
        setError("Failed to load recruiter strategic insights. Please try again.");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-10 w-72" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="skeleton h-64 w-full" />
          <div className="skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-6 text-center text-red-700 dark:text-red-400">
        <AlertTriangle className="mx-auto h-8 w-8 mb-2" />
        <p className="font-semibold">{error || "Unable to display insights at this time."}</p>
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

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
              Recruiter Strategic Insights & Bottleneck Diagnosis
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#A9B9D0] mt-1">
            Data-backed intelligence identifying high-performing jobs, candidate skill availability, bottlenecks, and sourcing performance.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#122441] transition-all shadow-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/recruiter/analytics"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-xs"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Recruiter Analytics
          </Link>
        </div>
      </div>

      {/* ── Section 1: Bottlenecks & Strategic Recommendations ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pipeline Bottlenecks */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" />
              Recruitment Bottleneck Analysis
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Stage latency</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.recruitment_bottlenecks.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 dark:text-[#A9B9D0]">
                No bottlenecks currently detected in your active pipeline.
              </div>
            ) : (
              data.recruitment_bottlenecks.map((b) => {
                const isHigh = b.severity === "high";
                return (
                  <div
                    key={b.stage}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      isHigh
                        ? "bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40"
                        : "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${isHigh ? "bg-red-500" : "bg-amber-500"}`} />
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          {b.stage} Stage
                        </h4>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                            isHigh
                              ? "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300"
                              : "bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {b.severity} severity
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-1">
                        Average time: <strong className="text-slate-800 dark:text-white">{b.avg_days} days</strong> • Stalled applicants: <strong className="text-slate-800 dark:text-white">{b.stalled_count}</strong>
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Strategic Recommendations */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              Strategic AI Recommendations
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Automated action items</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.strategic_recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/50 dark:bg-[#122441]/40 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {rec.type}
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {rec.action}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1">{rec.title}</h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-1">{rec.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Section 2: Top Qualified Jobs vs Low Application Jobs ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Most Qualified Candidate Inflow */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-500" />
              Jobs Attracting Most Qualified Candidates
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Avg Match %</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.jobs_attracting_most_qualified.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 dark:text-[#A9B9D0]">
                No screened jobs with candidate matches recorded yet.
              </div>
            ) : (
              data.jobs_attracting_most_qualified.map((job) => (
                <div
                  key={job.job_title}
                  className="p-3 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/40 dark:bg-[#122441]/30 flex items-center justify-between gap-2"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">{job.job_title}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                      {job.applicant_count} total applicant(s) evaluated
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40">
                      {job.avg_match_score}% Avg Match
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Low Applications Needing Attention */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Postings with Low Applicant Volumes
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Action Needed</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.jobs_with_low_applications.length === 0 ? (
              <div className="text-center py-8 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                Great job! All active job postings have received healthy applicant volume.
              </div>
            ) : (
              data.jobs_with_low_applications.map((job) => (
                <div
                  key={job.job_title}
                  className="p-3 rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50/40 dark:bg-[#122441]/30 flex items-center justify-between gap-2"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">{job.job_title}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-[#A9B9D0] mt-0.5">
                      Status: <span className="capitalize">{job.status}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300/40">
                      {job.applicant_count} Applicants
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Section 3: Skill Availability vs Frequently Missing Skills ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Candidate Skill Availability */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-500" />
              Candidate Skill Availability in Talent Pool
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">From Profiles</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.candidate_skill_availability.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 dark:text-[#A9B9D0]">
                No candidate skills recorded in your applicant pool yet.
              </div>
            ) : (
              data.candidate_skill_availability.map((s) => (
                <div key={s.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{s.label}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{s.count} candidates</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-500"
                      style={{ width: `${Math.min(s.percentage, 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Most Frequently Missing Skills */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="h-4 w-4 text-amber-500" />
              Most Frequently Missing Skills Across Applicants
            </h3>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Screening Gaps</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.most_frequently_missing_skills.length === 0 ? (
              <div className="text-center py-8 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                No recurring skill gaps found across the screened applicant pool.
              </div>
            ) : (
              data.most_frequently_missing_skills.map((s) => (
                <div key={s.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{s.label}</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">Missing in {s.count} candidate(s)</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#122441] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-500"
                      style={{ width: `${Math.min(s.percentage, 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Section 4: Source Performance Table ── */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#203858]/60">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-500" />
            Recruitment Channel Conversion Performance
          </h3>
          <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">Hire conversion by channel</span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#203858] text-slate-400 uppercase tracking-wider text-[10px]">
                <th className="pb-3 font-bold">Source Channel</th>
                <th className="pb-3 font-bold">Volume</th>
                <th className="pb-3 font-bold">Hire Conversion Rate</th>
                <th className="pb-3 font-bold text-right">Performance Assessment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#203858]/60">
              {data.recruitment_source_performance.map((src) => (
                <tr key={src.source} className="hover:bg-slate-50/50 dark:hover:bg-[#122441]/40 transition-colors">
                  <td className="py-3 font-semibold text-slate-900 dark:text-white">{src.source}</td>
                  <td className="py-3 text-slate-600 dark:text-[#A9B9D0]">{src.volume} candidates</td>
                  <td className="py-3 font-bold text-emerald-600 dark:text-emerald-400">{src.hire_conversion}%</td>
                  <td className="py-3 text-right">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                      Active Channel
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
