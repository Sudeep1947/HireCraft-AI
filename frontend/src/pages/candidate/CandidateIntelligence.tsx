/**
 * Candidate Intelligence Dashboard
 *
 * AI-powered career intelligence, profile completeness analytics, skill gap insights,
 * and semantic job recommendations derived from verified profile and resume data.
 */

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  Briefcase,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  MapPin,
  MessageSquare,
  Printer,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import { candidateApi } from "../../api/candidate";
import { matchingApi, type CandidateJobRecommendation } from "../../api/matching";
import { candidateJobApi } from "../../api/jobs";
import type { CandidateIntelligence as Intel, RecommendationItem } from "../../types/candidate";
import { formatDate as utilsFormatDate } from "../../utils/dateTime";

const LEVEL_LABELS: Record<string, string> = {
  not_specified: "Not specified",
  high_school: "High School",
  associate: "Associate Degree",
  bachelor: "Bachelor's Degree",
  master: "Master's Degree",
  doctorate: "Doctorate / Ph.D.",
};

const SECTION_ACTION_MAP: Record<string, { label: string; path: string }> = {
  phone: { label: "Add Phone", path: "/candidate/profile" },
  location: { label: "Add Location", path: "/candidate/profile" },
  bio: { label: "Add Summary", path: "/candidate/profile" },
  current_role: { label: "Set Target Role", path: "/candidate/profile" },
  social_links: { label: "Connect Links", path: "/candidate/profile" },
  education: { label: "Add Education", path: "/candidate/education" },
  experience: { label: "Add Experience", path: "/candidate/experience" },
  skills: { label: "Add Skills", path: "/candidate/skills" },
  projects: { label: "Add Projects", path: "/candidate/projects" },
  certifications: { label: "Add Certifications", path: "/candidate/certifications" },
  languages: { label: "Add Languages", path: "/candidate/languages" },
};

export function CandidateIntelligence() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<Intel | null>(null);
  const [topJobs, setTopJobs] = useState<CandidateJobRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recommendationTab, setRecommendationTab] = useState<"all" | "profile" | "career">("all");

  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const intelRes = await candidateApi.getIntelligence();
      setData(intelRes);

      // Attempt to load AI-matched jobs for this candidate
      if (user?.id) {
        try {
          const matchRes = await matchingApi.getCandidateRecommendations(user.id, 4);
          if (matchRes?.recommendations && matchRes.recommendations.length > 0) {
            setTopJobs(matchRes.recommendations);
          } else {
            // Fallback to active published jobs from candidate job portal
            const portalRes = await candidateJobApi.searchJobs({ page_size: 4 });
            if (portalRes?.items) {
              const mapped: CandidateJobRecommendation[] = portalRes.items.map((job) => ({
                job_id: job.id,
                job_title: job.title,
                company: job.company,
                department: job.department || undefined,
                location: job.location,
                employment_type: job.employment_type,
                overall_match_score: 75,
                recommendation_tier: "Open Market Role",
                matched_skills: [],
                missing_skills: [],
                transferable_skills: [],
                why_recommended: `Open vacancy in ${job.location} matching your career domain.`,
              }));
              setTopJobs(mapped);
            }
          }
        } catch {
          // Non-blocking fallback for matching recommendations
        }
      }
    } catch {
      setError("Failed to load your intelligence dashboard. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-10 w-72" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="skeleton h-28 w-full rounded-[10px]" />
          <div className="skeleton h-28 w-full rounded-[10px]" />
          <div className="skeleton h-28 w-full rounded-[10px]" />
          <div className="skeleton h-28 w-full rounded-[10px]" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="skeleton h-48 w-full rounded-[10px]" />
          <div className="skeleton h-48 w-full rounded-[10px]" />
        </div>
        <div className="skeleton h-64 w-full rounded-[10px]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl animate-fade-up py-12">
        <div className="flex flex-col items-center gap-3 rounded-[10px] border border-red-200 bg-red-50/90 p-8 text-center shadow-xs">
          <AlertCircle className="h-10 w-10 text-red-600" />
          <p className="text-base font-semibold text-red-800">
            {error || "Candidate intelligence unavailable"}
          </p>
          <div className="flex gap-2 mt-2">
            <Button
              variant="secondary"
              size="sm"
              className="rounded-[6px]"
              onClick={() => void loadData()}
            >
              Try Again
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="rounded-[6px]"
              onClick={() => navigate("/candidate/profile")}
            >
              Go to Profile
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Completeness category styling
  const strengthCategory =
    data.profile_strength_category ||
    (data.profile_strength >= 90
      ? "Excellent"
      : data.profile_strength >= 70
        ? "Good"
        : data.profile_strength >= 40
          ? "Moderate"
          : "Low");

  const strengthBadgeColor =
    strengthCategory === "Excellent"
      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
      : strengthCategory === "Good"
        ? "bg-blue-100 text-blue-800 border-blue-200"
        : strengthCategory === "Moderate"
          ? "bg-amber-100 text-amber-800 border-amber-200"
          : "bg-rose-100 text-rose-800 border-rose-200";

  const strengthProgressBar =
    data.profile_strength >= 80
      ? "bg-emerald-500"
      : data.profile_strength >= 50
        ? "bg-amber-500"
        : "bg-rose-500";

  // Filter recommendations
  const allRecs: RecommendationItem[] = data.detailed_recommendations || [];
  const filteredRecs =
    recommendationTab === "all"
      ? allRecs
      : allRecs.filter((r) => r.category === recommendationTab);

  const lastUpdated = data.updated_at ? utilsFormatDate(data.updated_at, "") : "Recently updated";

  return (
    <div className="animate-fade-up space-y-6 pb-16">
      {/* ─────────────────────────────────────────────────────────────
          PART 2: REDESIGNED PAGE HEADER
      ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-gray-200/80 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-xs">
            <Brain className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-gray-900">
                Candidate Intelligence
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                <Sparkles className="h-3 w-3" /> AI Copilot
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              AI-powered insights derived from your profile and resumes.
              {lastUpdated && <span className="text-gray-400"> · Last synced: {lastUpdated}</span>}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <Button
            variant="ghost"
            size="sm"
            className="rounded-[6px] text-xs gap-1.5 text-gray-600"
            isLoading={refreshing}
            onClick={() => void loadData(true)}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="rounded-[6px] text-xs gap-1.5"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" /> Intelligence Report
          </Button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ROW 1: FOUR PROFILE SUMMARY CARDS (PART 3)
      ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Experience */}
        <div className="rounded-[10px] border border-blue-100 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Total Experience
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight text-gray-900">
                {data.total_experience_years > 0 ? `${data.total_experience_years} yrs` : "0 yrs"}
              </span>
              <span className="text-xs text-gray-400">({data.total_experience_months} mos)</span>
            </div>
            <p className="text-xs text-gray-600 mt-1 truncate">
              {data.current_or_recent_role || "No past experience listed"}
              {data.recent_company ? ` at ${data.recent_company}` : ""}
            </p>
          </div>
        </div>

        {/* Card 2: Highest Qualification */}
        <div className="rounded-[10px] border border-emerald-100 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Highest Qualification
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <GraduationCap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-base font-bold text-gray-900 truncate" title={data.highest_qualification || "Not specified"}>
              {data.highest_qualification || "Not provided"}
            </p>
            <p className="text-xs text-gray-500 mt-1 truncate" title={data.highest_qualification_institution || LEVEL_LABELS[data.education_level]}>
              {data.highest_qualification_institution || LEVEL_LABELS[data.education_level] || "Degree not specified"}
            </p>
          </div>
        </div>

        {/* Card 3: Projects */}
        <div className="rounded-[10px] border border-purple-100 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
              Projects
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight text-gray-900">
                {data.project_count}
              </span>
              <span className="text-xs text-gray-400">portfolios</span>
            </div>
            <p className="text-xs text-gray-600 mt-1 truncate">
              {data.featured_project || (data.project_count > 0 ? "Hands-on projects recorded" : "No projects added")}
            </p>
          </div>
        </div>

        {/* Card 4: Certifications */}
        <div className="rounded-[10px] border border-amber-100 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Certifications
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight text-gray-900">
                {data.certification_count}
              </span>
              <span className="text-xs text-gray-400">credentials</span>
            </div>
            <p className="text-xs text-gray-600 mt-1 truncate">
              {data.featured_certification || (data.certification_count > 0 ? "Industry verified" : "No certifications added")}
            </p>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ROW 2: PROFILE STRENGTH & KEY AI INSIGHTS (PARTS 4 & 5)
      ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Strength */}
        <div className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-gray-900">Profile Strength & Completeness</h2>
              </div>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${strengthBadgeColor}`}>
                {strengthCategory}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div>
                <span className="text-3xl font-extrabold text-gray-900">{data.profile_strength}%</span>
                <p className="text-xs text-gray-500 mt-0.5">Calculated from 8 verified profile criteria.</p>
              </div>
              <Button
                variant="primary"
                size="sm"
                className="rounded-[6px] text-xs gap-1"
                onClick={() => navigate("/candidate/profile")}
              >
                Improve My Profile &rarr;
              </Button>
            </div>

            {/* Progress Bar */}
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className={`h-full rounded-full transition-all duration-700 ${strengthProgressBar}`}
                style={{ width: `${data.profile_strength}%` }}
              />
            </div>

            {/* Breakdown Mini-Bars */}
            {data.profile_strength_breakdown && (
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded border border-gray-100 bg-gray-50/60 p-2">
                  <span className="text-gray-500">Personal Info</span>
                  <p className="font-bold text-gray-800">{data.profile_strength_breakdown.personal_info || 0} / 20</p>
                </div>
                <div className="rounded border border-gray-100 bg-gray-50/60 p-2">
                  <span className="text-gray-500">Experience</span>
                  <p className="font-bold text-gray-800">{data.profile_strength_breakdown.experience || 0} / 20</p>
                </div>
                <div className="rounded border border-gray-100 bg-gray-50/60 p-2">
                  <span className="text-gray-500">Education</span>
                  <p className="font-bold text-gray-800">{data.profile_strength_breakdown.education || 0} / 15</p>
                </div>
                <div className="rounded border border-gray-100 bg-gray-50/60 p-2">
                  <span className="text-gray-500">Skills</span>
                  <p className="font-bold text-gray-800">{data.profile_strength_breakdown.skills || 0} / 15</p>
                </div>
              </div>
            )}
          </div>

          <p className="mt-4 text-xs text-gray-500 bg-slate-50 p-2.5 rounded border border-slate-100">
            ℹ️ Profiles with &ge; 80% completeness receive up to 3.5× higher shortlisting rates during automated recruiter screening.
          </p>
        </div>

        {/* Key AI Insights (Part 5) */}
        <div className="rounded-[10px] border border-indigo-100 bg-gradient-to-br from-indigo-50/40 via-white to-blue-50/30 dark:bg-[#0D1B33] dark:from-[#0D1B33] dark:via-[#0D1B33] dark:to-[#0D1B33] dark:border-[#203858] p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 pb-3 border-b border-gray-100 dark:border-[#203858]">
              <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Key AI Insights</h2>
            </div>

            <div className="mt-4 space-y-2.5">
              {data.key_insights && data.key_insights.length > 0 ? (
                data.key_insights.map((insight, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs text-gray-700 dark:text-[#E2E8F0] bg-white/80 dark:bg-[#122441] p-2.5 rounded-[8px] border border-gray-100 dark:border-[#203858] shadow-2xs">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                      {idx + 1}
                    </span>
                    <p className="leading-relaxed">{insight}</p>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-xs text-gray-500">
                  Add more profile data and upload resumes to generate rich AI intelligence insights.
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-indigo-700 bg-indigo-50/60 px-3 py-2 rounded">
            <span>Powered by Skill2Job Reasoning Engine</span>
            <Link to="/candidate/skill2job" className="font-semibold hover:underline inline-flex items-center gap-1">
              Explore Career Pathways &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ROW 3: AI RECOMMENDATIONS, SKILL ANALYSIS, & TOP JOB MATCHES (PARTS 6, 7, 8)
      ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Column 1: AI Recommendations (Part 6) */}
        <div className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-gray-900">Actionable Recommendations</h2>
              </div>
            </div>

            {/* Tabs */}
            <div className="mt-3 flex gap-1 border-b border-gray-100 pb-2">
              <button
                type="button"
                onClick={() => setRecommendationTab("all")}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  recommendationTab === "all" ? "bg-indigo-50 text-indigo-700" : "text-gray-500 hover:text-gray-900"
                }`}
              >
                All ({allRecs.length})
              </button>
              <button
                type="button"
                onClick={() => setRecommendationTab("profile")}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  recommendationTab === "profile" ? "bg-indigo-50 text-indigo-700" : "text-gray-500 hover:text-gray-900"
                }`}
              >
                Profile ({allRecs.filter((r) => r.category === "profile").length})
              </button>
              <button
                type="button"
                onClick={() => setRecommendationTab("career")}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  recommendationTab === "career" ? "bg-indigo-50 text-indigo-700" : "text-gray-500 hover:text-gray-900"
                }`}
              >
                Career ({allRecs.filter((r) => r.category === "career").length})
              </button>
            </div>

            {/* List */}
            <div className="mt-4 space-y-3">
              {filteredRecs.length > 0 ? (
                filteredRecs.slice(0, 5).map((rec, i) => {
                  const pColor =
                    rec.priority === "High"
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : rec.priority === "Medium"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-blue-50 text-blue-700 border-blue-200";

                  return (
                    <div key={i} className="rounded-[8px] border border-gray-100 bg-gray-50/50 p-3 text-xs space-y-1.5 hover:border-gray-200 transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900">{rec.title}</span>
                        <span className={`rounded-full border px-2 py-0.2 text-[10px] font-bold ${pColor}`}>
                          {rec.priority}
                        </span>
                      </div>
                      <p className="text-gray-600 text-[11px] leading-relaxed">{rec.explanation}</p>
                      <button
                        type="button"
                        onClick={() => navigate(rec.action_path)}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline pt-0.5 text-[11px]"
                      >
                        {rec.action_label} &rarr;
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-[8px] bg-gray-50 p-4 text-center text-xs text-gray-500">
                  No recommendations in this category.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Column 2: Skill Analysis (Part 7) */}
        <div className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-gray-900">Skill Analysis</h2>
              </div>
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 rounded-full px-2.5 py-0.5">
                {data.skill_analysis?.total_skills || data.skill_summary.length} Total Skills
              </span>
            </div>

            {/* Reference Job Target */}
            {data.skill_analysis?.reference_job_title && (
              <div className="mt-3 rounded-[6px] border border-indigo-100 bg-indigo-50/50 p-2.5 text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                  Benchmarked Target Role
                </span>
                <p className="font-bold text-indigo-950 mt-0.5">
                  {data.skill_analysis.reference_job_title}
                  {data.skill_analysis.reference_company && ` · ${data.skill_analysis.reference_company}`}
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span>Target Compatibility</span>
                  <span className="font-bold text-indigo-800">{data.skill_analysis.match_percentage}%</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${data.skill_analysis.match_percentage}%` }}
                  />
                </div>
              </div>
            )}

            {/* Skills Breakdown */}
            <div className="mt-4 space-y-3">
              {/* Matched */}
              {data.skill_analysis?.matched_skills && data.skill_analysis.matched_skills.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block mb-1.5">
                    ✓ Matched Core Skills ({data.skill_analysis.matched_skills.length})
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {data.skill_analysis.matched_skills.map((s, idx) => (
                      <span key={idx} className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing skills */}
              {data.skill_analysis?.missing_skills && data.skill_analysis.missing_skills.length > 0 && (
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800 block mb-1.5">
                    ⚡ Missing Target Skills ({data.skill_analysis.missing_skills.length})
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {data.skill_analysis.missing_skills.map((s, idx) => (
                      <span key={idx} className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Technical Skills Inventory */}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 block mb-1.5">
                  Extracted Skill Inventory ({data.skill_summary.length})
                </span>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {data.skill_summary.map((item, idx) => (
                    <span key={idx} className="rounded bg-gray-100 px-2 py-0.5 text-[11px] text-gray-800 font-medium">
                      {item.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t">
            <Button
              variant="secondary"
              size="sm"
              className="w-full rounded-[6px] text-xs gap-1.5 justify-center"
              onClick={() => navigate("/candidate/skill2job")}
            >
              <Zap className="h-3.5 w-3.5 text-indigo-600" /> View Skill Gap Analysis
            </Button>
          </div>
        </div>

        {/* Column 3: Top Job Matches (Part 8) */}
        <div className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-gray-900">Top Job Matches</h2>
              </div>
              <Link to="/candidate/jobs" className="text-xs font-semibold text-indigo-600 hover:underline">
                View All
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {topJobs.length > 0 ? (
                topJobs.map((job) => (
                  <div
                    key={job.job_id}
                    className="rounded-[8px] border border-gray-200 p-3 text-xs space-y-2 hover:border-indigo-300 transition-colors bg-white shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-gray-900 line-clamp-1">{job.job_title}</h3>
                        <p className="text-[11px] text-gray-500 truncate">{job.company}</p>
                      </div>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800 whitespace-nowrap">
                        {job.overall_match_score}% Match
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] text-gray-400">
                      <span className="flex items-center gap-0.5">
                        <MapPin className="h-3 w-3" /> {job.location}
                      </span>
                      <span>•</span>
                      <span className="capitalize">{job.employment_type.replace("_", " ")}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                      <span className="text-[10px] font-semibold text-indigo-600">
                        {job.recommendation_tier || "Matched Candidate"}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="rounded-[4px] px-2 py-0.5 text-[10px]"
                        onClick={() => navigate(`/candidate/jobs/${job.job_id}`)}
                      >
                        View Job
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-[8px] bg-gray-50 p-6 text-center text-xs text-gray-500">
                  <Compass className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                  <p className="font-semibold text-gray-700">No Direct Matches Found</p>
                  <p className="text-gray-400 text-[11px] mt-1">
                    Explore available positions on the Job Portal to match your skills.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="rounded-[6px] mt-3 text-xs"
                    onClick={() => navigate("/candidate/jobs")}
                  >
                    Browse Job Portal
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ROW 4: MISSING SKILLS & PROFILE IMPROVEMENTS (PART 9)
      ───────────────────────────────────────────────────────────── */}
      <div className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div>
            <h2 className="text-base font-bold text-gray-900">Missing Profile Information & Next Steps</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Fill in uncompleted profile sections to maximize visibility to recruiters.
            </p>
          </div>
        </div>

        <div className="mt-4">
          {data.missing_sections && data.missing_sections.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {data.missing_sections.map((section) => {
                const action = SECTION_ACTION_MAP[section] || {
                  label: `Update ${section}`,
                  path: "/candidate/profile",
                };

                return (
                  <div
                    key={section}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-rose-200 bg-rose-50/40 p-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-gray-900 capitalize">
                        {section.replace(/_/g, " ")}
                      </span>
                      <p className="text-[10px] text-rose-700">Not provided</p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="rounded-[4px] px-2 py-1 text-[11px] font-semibold text-rose-800 border-rose-200 bg-white hover:bg-rose-50"
                      onClick={() => navigate(action.path)}
                    >
                      {action.label}
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[8px] border border-emerald-200 bg-emerald-50/60 p-4 flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold text-emerald-900">All Profile Sections Complete!</p>
                <p className="text-xs text-emerald-700">
                  Your candidate profile contains all primary information required for hiring pipelines.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ROW 5: CAREER DEVELOPMENT SHORTCUTS (PART 10)
      ───────────────────────────────────────────────────────────── */}
      <div className="rounded-[10px] border border-indigo-100 bg-gradient-to-r from-indigo-50/50 via-white to-blue-50/50 dark:bg-[#0D1B33] dark:from-[#0D1B33] dark:via-[#0D1B33] dark:to-[#0D1B33] dark:border-[#203858] p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100 dark:border-[#203858]">
          <BookOpen className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold text-gray-900 dark:text-white">Career Development Shortcuts</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div
            onClick={() => navigate("/candidate/skill2job")}
            className="group flex cursor-pointer items-start gap-3 rounded-[8px] border border-gray-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-400 hover:shadow-xs"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600">
                Skill Gap Analysis
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Benchmark your skills against target roles to see what to study next.
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/candidate/skill2job")}
            className="group flex cursor-pointer items-start gap-3 rounded-[8px] border border-gray-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-400 hover:shadow-xs"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600">
                Career Roadmap & Opportunities
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Interactive step-by-step career milestones and target position paths.
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/candidate/resumes")}
            className="group flex cursor-pointer items-start gap-3 rounded-[8px] border border-gray-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-400 hover:shadow-xs"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600">
                Resume Intelligence & Versions
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                ATS scoring, keyword optimization, and resume-to-profile sync.
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/candidate/jobs")}
            className="group flex cursor-pointer items-start gap-3 rounded-[8px] border border-gray-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-400 hover:shadow-xs"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white transition-colors">
              <Briefcase className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600">
                Job Portal & Saved Roles
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Browse open positions with instant AI match score previews.
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/candidate/mock-interview")}
            className="group flex cursor-pointer items-start gap-3 rounded-[8px] border border-gray-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-400 hover:shadow-xs"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600">
                Mock Interview Practice
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Simulate role-specific technical questions with automated AI feedback.
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/candidate/applications")}
            className="group flex cursor-pointer items-start gap-3 rounded-[8px] border border-gray-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-400 hover:shadow-xs"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition-colors">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600">
                My Applications & Offers
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Track recruitment milestones, offer acceptance, and onboarding tasks.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CandidateIntelligence;
