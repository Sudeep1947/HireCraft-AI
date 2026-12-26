import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { useToast } from "../../contexts/ToastContext";
import { useAuth } from "../../hooks/useAuth";
import { candidateApi } from "../../api/candidate";
import type {
  CandidateDashboard as DashboardData,
  CandidateProfile,
  CandidateSkill,
  ProfileCompletion as ProfileCompletionData,
} from "../../types/candidate";
import { candidateJobApi } from "../../api/jobs";
import type { JobApplication, JobListItem } from "../../types/jobs";
import { interviewApi } from "../../api/interview";
import type { InterviewListItem } from "../../types/interview";
import { resolveAvatarUrl } from "../../utils/avatar";
import { formatTimeAgo as utilsFormatTimeAgo, formatDateTime as utilsFormatDateTime } from "../../utils/dateTime";
import { CareerIntelligenceSection } from "../../components/candidate/CareerIntelligenceSection";

function formatTimeAgo(isoString?: string): string {
  if (!isoString) return "Recently";
  return utilsFormatTimeAgo(isoString, "Recently");
}

function formatScheduledDate(isoString?: string | null): string {
  if (!isoString) return "Date TBD";
  return utilsFormatDateTime(isoString, "Date TBD");
}

export function CandidateDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [completion, setCompletion] = useState<ProfileCompletionData | null>(null);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [skills, setSkills] = useState<CandidateSkill[]>([]);
  const [interviews, setInterviews] = useState<InterviewListItem[]>([]);
  const [recommendedJobs, setRecommendedJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileAvatarError, setProfileAvatarError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [dashRes, compRes, profileRes, appsRes, skillsRes, interviewsRes, jobsRes] =
          await Promise.allSettled([
            candidateApi.getDashboard(),
            candidateApi.getProfileCompletion(),
            candidateApi.getProfile(),
            candidateJobApi.getMyApplications(),
            candidateApi.listSkills(),
            interviewApi.listInterviews(),
            candidateJobApi.searchJobs({ page: 1, page_size: 3 }),
          ]);

        if (!active) return;

        if (dashRes.status === "fulfilled") setDashboard(dashRes.value);
        if (compRes.status === "fulfilled") setCompletion(compRes.value);
        if (profileRes.status === "fulfilled") setProfile(profileRes.value);
        if (appsRes.status === "fulfilled") setApplications(appsRes.value || []);
        if (skillsRes.status === "fulfilled") setSkills(skillsRes.value || []);
        if (interviewsRes.status === "fulfilled" && interviewsRes.value?.items) {
          setInterviews(interviewsRes.value.items || []);
        }
        if (jobsRes.status === "fulfilled" && jobsRes.value?.items) {
          setRecommendedJobs(jobsRes.value.items.slice(0, 3));
        }
      } catch {
        if (active) addToast("Failed to load dashboard data", "error");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [addToast]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading candidate dashboard">
        <div className="skeleton h-10 w-72 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="card p-5">
              <div className="skeleton h-4 w-20 rounded" />
              <div className="skeleton mt-2 h-8 w-14 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 skeleton h-72 rounded-2xl" />
          <div className="lg:col-span-4 skeleton h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  const candidateName = user?.full_name || dashboard?.full_name || "Candidate";
  const firstName = candidateName.split(" ")[0];

  // Real Database Metrics from Applications
  const totalApplied = applications.length;
  const shortlistedCount = applications.filter((a) => a.status === "shortlisted").length;
  const interviewCount =
    applications.filter((a) => a.status === "interview_scheduled" || a.status === "interviewed").length ||
    interviews.filter((i) => i.status === "scheduled" || i.status === "in_progress").length;
  const assessmentCount = applications.filter(
    (a) => a.screening_status === "completed" || Boolean((a as unknown as Record<string, unknown>).has_assessment)
  ).length;
  const offersCount = applications.filter(
    (a) => a.status === "selected" || a.status === "hired" || a.status === "offered"
  ).length;
  const rejectedCount = applications.filter((a) => a.status === "rejected").length;
  const inReviewCount = applications.filter((a) => a.status === "applied" || a.status === "under_review").length;

  // Real Percentages for Application Status
  const safeTotal = Math.max(totalApplied, 1);
  const appliedPct = totalApplied > 0 ? Math.round((inReviewCount / safeTotal) * 100) : 0;
  const shortlistedPct = totalApplied > 0 ? Math.round((shortlistedCount / safeTotal) * 100) : 0;
  const interviewPct = totalApplied > 0 ? Math.round((interviewCount / safeTotal) * 100) : 0;
  const assessmentPct = totalApplied > 0 ? Math.round((assessmentCount / safeTotal) * 100) : 0;
  const offerPct = totalApplied > 0 ? Math.round((offersCount / safeTotal) * 100) : 0;
  const rejectedPct = totalApplied > 0 ? Math.round((rejectedCount / safeTotal) * 100) : 0;

  // Profile completion rate
  const completionPct =
    completion?.completion_percentage ??
    profile?.profile_completion ??
    (profile?.current_role ? 75 : 40);

  const avatarUrl = resolveAvatarUrl(profile?.avatar_url);

  return (
    <div className="space-y-6">
      {/* ── Top Header + Candidate Profile Card (Image 2 Style) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Royal Blue Gradient Welcome Banner */}
        <div className="lg:col-span-8 bg-gradient-to-r from-[#1746c9] via-[#1a44b8] to-[#0f2468] border border-[#254fc9]/40 rounded-2xl sm:rounded-3xl p-6 sm:p-8 relative overflow-hidden flex flex-col justify-between min-h-[170px] shadow-lg shadow-blue-900/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
            {/* Text details matching Image 2 */}
            <div className="max-w-[420px]">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
                Welcome back, {firstName}!
              </h1>
              <p className="mt-2 text-sm sm:text-base text-blue-100/90 font-normal leading-relaxed">
                Explore new opportunities and grow your career with AI-powered insights.
              </p>
              <div className="mt-5">
                <Link
                  to="/candidate/jobs"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm shadow-md shadow-blue-700/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  Explore Jobs &rarr;
                </Link>
              </div>
            </div>

            {/* Right: Seated Developer Illustration with Floating Glowing Badges matching Image 2 */}
            <div className="w-48 h-32 sm:w-60 sm:h-36 pointer-events-none select-none shrink-0 relative self-end sm:self-center">
              <svg
                viewBox="0 0 260 160"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full object-contain"
                aria-hidden="true"
              >
                {/* Floating Badge 1: Briefcase (Top Left) */}
                <g filter="url(#glow)">
                  <rect x="25" y="18" width="34" height="34" rx="10" fill="#2563EB" />
                  <path d="M37 31V29C37 27.8954 37.8954 27 39 27H45C46.1046 27 47 27.8954 47 29V31M34 31H50C51.1046 31 52 31.8954 52 33V41C52 42.1046 51.1046 43 50 43H34C32.8954 43 32 42.1046 32 41V33C32 31.8954 32.8954 31 34 31Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </g>

                {/* Floating Badge 2: Analytics / Bar Chart (Middle Left) */}
                <g filter="url(#glow)">
                  <rect x="65" y="70" width="32" height="32" rx="10" fill="#1D4ED8" />
                  <path d="M75 92V86M81 92V80M87 92V76" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </g>

                {/* Floating Badge 3: Target / Bullseye (Top Right) */}
                <g filter="url(#glow)">
                  <rect x="195" y="24" width="34" height="34" rx="10" fill="#2563EB" />
                  <circle cx="212" cy="41" r="9" stroke="white" strokeWidth="2" />
                  <circle cx="212" cy="41" r="5" stroke="white" strokeWidth="2" />
                  <circle cx="212" cy="41" r="2" fill="white" />
                </g>

                {/* Developer Character sitting with laptop */}
                <g id="developer">
                  {/* Head & Hair */}
                  <path d="M142 34C142 22 152 16 162 18C172 20 176 30 176 42C176 45 174 51 171 54C167 52 163 52 160 52C155 52 147 45 142 34Z" fill="#1E293B" />
                  <ellipse cx="158" cy="38" rx="10" ry="12" fill="#FDBA74" />
                  <path d="M150 33C152 28 158 26 165 28C166 31 166 35 165 37C162 36 159 36 155 38C152 40 151 38 150 33Z" fill="#0F172A" />
                  <circle cx="155" cy="38" r="1.5" fill="#0F172A" />
                  <path d="M153 44C155 46 158 46 160 44" stroke="#EA580C" strokeWidth="1.2" strokeLinecap="round" />
                  
                  {/* Body & Blue Hoodie */}
                  <rect x="156" y="49" width="6" height="7" fill="#FDBA74" />
                  <path d="M140 56C134 64 130 78 128 115H180C178 90 175 68 168 56C164 59 159 60 155 59C149 58 145 56 140 56Z" fill="#3B82F6" />
                  <path d="M146 56L154 66L162 56" fill="#1D4ED8" />

                  {/* Arms & Hands typing */}
                  <path d="M143 68L120 90C118 92 119 95 122 96L133 98C136 98 139 95 141 92L154 77" fill="#3B82F6" />
                  <ellipse cx="118" cy="93" rx="4" ry="3.5" fill="#FDBA74" />
                  
                  {/* Modern Laptop with illuminated logo */}
                  <rect x="100" y="94" width="46" height="6" rx="2" fill="#0F172A" />
                  <path d="M114 94L102 64C101.5 62.5 102.5 61 104 61H126C127.5 61 128.8 62.5 129.2 64L137 94H114Z" fill="#1E293B" />
                  <path d="M114 92L105 65H124L133 92H114Z" fill="#38BDF8" opacity="0.9" />
                  <circle cx="114" cy="76" r="3" fill="#FFFFFF" />
                </g>

                <defs>
                  <filter id="glow" x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse">
                    <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2563EB" floodOpacity="0.4" />
                  </filter>
                </defs>
              </svg>
            </div>
          </div>
        </div>

        {/* Right: Candidate Profile Overview Card (Image 2 Style) */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0D1B33] rounded-2xl sm:rounded-3xl p-6 border border-slate-200/80 dark:border-[#203858] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white flex items-center justify-center text-lg font-bold shadow-md shadow-blue-500/20 shrink-0 overflow-hidden ring-2 ring-blue-500/30">
                  {avatarUrl && !profileAvatarError ? (
                    <img
                      src={avatarUrl}
                      alt={candidateName}
                      className="h-full w-full object-cover"
                      onError={() => setProfileAvatarError(true)}
                    />
                  ) : (
                    candidateName.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">{candidateName}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {profile?.current_role || "student"}
                  </p>
                  {user?.email && (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono truncate flex items-center gap-1 mt-0.5">
                      <span>✉</span> {user.email}
                    </p>
                  )}
                </div>
              </div>
              <Link
                to="/candidate/profile"
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0 flex items-center gap-1"
              >
                <span>✏️</span> Edit Profile
              </Link>
            </div>

            {/* Profile Completeness Bar matching Image 2 */}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                <span className="text-slate-600 dark:text-slate-300">Profile Completeness</span>
                <span className="text-blue-600 dark:text-blue-400">{completionPct}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-cyan-400 to-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Badges / Quick Details matching Image 2 */}
          <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-rose-500">📍</span>
              <span className="truncate">{profile?.location || "Bengaluru, India"}</span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-amber-500">💼</span>
              <span className="truncate">{profile?.current_role || "student"}</span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-blue-500">🎓</span>
              <span className="truncate">Candidate</span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-emerald-500">📄</span>
              <span className="truncate">Resume uploaded</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 5 Stat Cards (Image 2 Style with Circular Badges & Arrow Buttons) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Applied Jobs */}
        <div className="bg-white dark:bg-[#0D1B33] rounded-2xl p-5 border border-slate-200/80 dark:border-[#203858] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 00.75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 00-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0112 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 01-.673-.38m0 0A2.18 2.18 0 013 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 013.413-.387m7.5 0V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25v.894m7.5 0a48.667 48.667 0 00-7.5 0" />
              </svg>
            </div>
            <Link
              to="/candidate/applications"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="View Applications"
            >
              &rarr;
            </Link>
          </div>
          <div className="mt-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Applied Jobs</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{totalApplied}</span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">Total applications</span>
          </div>
        </div>

        {/* Card 2: Shortlisted */}
        <div className="bg-white dark:bg-[#0D1B33] rounded-2xl p-5 border border-slate-200/80 dark:border-[#203858] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
              </svg>
            </div>
            <Link
              to="/candidate/applications"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="View Shortlisted"
            >
              &rarr;
            </Link>
          </div>
          <div className="mt-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Shortlisted</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{shortlistedCount}</span>
              <span className="text-xs font-semibold text-purple-600 dark:text-purple-300 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-500" /> Reviewing
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">Passed initial screening</span>
          </div>
        </div>

        {/* Card 3: Interviews Scheduled */}
        <div className="bg-white dark:bg-[#0D1B33] rounded-2xl p-5 border border-slate-200/80 dark:border-[#203858] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
              </svg>
            </div>
            <Link
              to="/candidate/interview-history"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="View Interviews"
            >
              &rarr;
            </Link>
          </div>
          <div className="mt-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Interviews</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{interviewCount}</span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Scheduled
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">Interview stage</span>
          </div>
        </div>

        {/* Card 4: Assessments */}
        <div className="bg-white dark:bg-[#0D1B33] rounded-2xl p-5 border border-slate-200/80 dark:border-[#203858] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
            </div>
            <Link
              to="/candidate/assessments"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="View Assessments"
            >
              &rarr;
            </Link>
          </div>
          <div className="mt-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Assessments</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{assessmentCount}</span>
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Active
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">Technical evaluations</span>
          </div>
        </div>

        {/* Card 5: Offers Received */}
        <div className="bg-white dark:bg-[#0D1B33] rounded-2xl p-5 border border-slate-200/80 dark:border-[#203858] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/20 text-violet-400 border border-violet-500/30">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.504-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.004 0V5.625c0-.621-.504-1.125-1.125-1.125h-2.758c-.621 0-1.125.504-1.125 1.125v8.75m5.008 0H9.496" />
              </svg>
            </div>
            <Link
              to="/candidate/offers-onboarding"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="View Offers"
            >
              &rarr;
            </Link>
          </div>
          <div className="mt-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Offers Received</span>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{offersCount}</span>
              <span className="text-xs font-semibold text-violet-600 dark:text-violet-300 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> Placed
              </span>
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">Selected & offered</span>
          </div>
        </div>
      </div>

      {/* ── Phase 2: AI Career Intelligence & Personalized Skill Development ── */}
      <CareerIntelligenceSection
        candidateSkills={skills}
        experienceYears={3}
      />

      {/* ── Middle Row: Application Status Donut + Skills Overview + Quick Links ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Card 1: Application Status (Donut Chart) */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0f172a] rounded-2xl p-6 border border-slate-200/80 dark:border-[#1e293b] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Application Status</h3>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200/60 dark:border-slate-700">
              Live
            </span>
          </div>

          <div className="flex flex-col items-center justify-center my-auto py-2">
            <div className="relative flex items-center justify-center h-32 w-32">
              <svg className="h-full w-full transform -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="14" fill="transparent" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="4.5" />
                {totalApplied > 0 && (
                  <>
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="transparent"
                      stroke="#3b82f6"
                      strokeWidth="4.5"
                      strokeDasharray={`${appliedPct} ${100 - appliedPct}`}
                      strokeDashoffset="0"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="transparent"
                      stroke="#a855f7"
                      strokeWidth="4.5"
                      strokeDasharray={`${shortlistedPct} ${100 - shortlistedPct}`}
                      strokeDashoffset={`-${appliedPct}`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="transparent"
                      stroke="#06b6d4"
                      strokeWidth="4.5"
                      strokeDasharray={`${interviewPct} ${100 - interviewPct}`}
                      strokeDashoffset={`-${appliedPct + shortlistedPct}`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="transparent"
                      stroke="#f59e0b"
                      strokeWidth="4.5"
                      strokeDasharray={`${assessmentPct} ${100 - assessmentPct}`}
                      strokeDashoffset={`-${appliedPct + shortlistedPct + interviewPct}`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="transparent"
                      stroke="#10b981"
                      strokeWidth="4.5"
                      strokeDasharray={`${offerPct} ${100 - offerPct}`}
                      strokeDashoffset={`-${appliedPct + shortlistedPct + interviewPct + assessmentPct}`}
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="transparent"
                      stroke="#f43f5e"
                      strokeWidth="4.5"
                      strokeDasharray={`${rejectedPct} ${100 - rejectedPct}`}
                      strokeDashoffset={`-${appliedPct + shortlistedPct + interviewPct + assessmentPct + offerPct}`}
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold text-slate-900 dark:text-white leading-tight">{totalApplied}</span>
                <span className="text-[10px] text-slate-400 font-medium">Total</span>
              </div>
            </div>

            {/* Status Legend with real numbers */}
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400 w-full px-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                <span className="truncate">Applied <span className="font-semibold text-slate-800 dark:text-slate-200">{inReviewCount}</span></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-purple-500 shrink-0" />
                <span className="truncate">Shortlist <span className="font-semibold text-slate-800 dark:text-slate-200">{shortlistedCount}</span></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-cyan-500 shrink-0" />
                <span className="truncate">Interview <span className="font-semibold text-slate-800 dark:text-slate-200">{interviewCount}</span></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                <span className="truncate">Assessment <span className="font-semibold text-slate-800 dark:text-slate-200">{assessmentCount}</span></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate">Offers <span className="font-semibold text-slate-800 dark:text-slate-200">{offersCount}</span></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" />
                <span className="truncate">Rejected <span className="font-semibold text-slate-800 dark:text-slate-200">{rejectedCount}</span></span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Skills Overview */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0f172a] rounded-2xl p-6 border border-slate-200/80 dark:border-[#1e293b] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Skills Overview</h3>
            <Link to="/candidate/profile" className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              View All →
            </Link>
          </div>

          <div className="space-y-3.5 my-auto">
            {skills.length > 0 ? (
              skills.slice(0, 5).map((sk, idx) => {
                const name = sk.skill?.name || `Skill #${sk.skill_id}`;
                const prof = (sk.proficiency || "intermediate").toLowerCase();
                const pct =
                  prof === "expert" ? 90 :
                  prof === "advanced" ? 75 :
                  prof === "intermediate" ? 55 : 35;
                const colors = [
                  "bg-blue-600",
                  "bg-indigo-500",
                  "bg-cyan-500",
                  "bg-amber-500",
                  "bg-emerald-500",
                ][idx % 5];

                return (
                  <div key={sk.skill_id || idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-800 dark:text-slate-200 font-semibold">{name}</span>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px] capitalize">{prof} ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div className={`${colors} h-full rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-slate-400">
                <p className="text-xs">No skills registered yet.</p>
                <Link to="/candidate/profile" className="mt-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-block">
                  Add skills to your profile →
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Card 3: Quick Links */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0f172a] rounded-2xl p-6 border border-slate-200/80 dark:border-[#1e293b] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Quick Links</h3>
          </div>

          <div className="space-y-2.5 my-auto">
            <Link
              to="/candidate/applications"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-700/50 hover:bg-blue-50/20 dark:hover:bg-slate-800/40 transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">My Applications</h4>
                  <p className="text-[11px] text-slate-400">Track your applications & status</p>
                </div>
              </div>
              <span className="text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">→</span>
            </Link>

            <Link
              to="/candidate/resume"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-purple-200 dark:hover:border-purple-700/50 hover:bg-purple-50/20 dark:hover:bg-slate-800/40 transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Resume & CV</h4>
                  <p className="text-[11px] text-slate-400">Manage versions & ATS analysis</p>
                </div>
              </div>
              <span className="text-slate-400 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">→</span>
            </Link>

            <Link
              to="/candidate/profile"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-emerald-200 dark:hover:border-emerald-700/50 hover:bg-emerald-50/20 dark:hover:bg-slate-800/40 transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Skill Profile</h4>
                  <p className="text-[11px] text-slate-400">Update skills & certifications</p>
                </div>
              </div>
              <span className="text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">→</span>
            </Link>

            <Link
              to="/skill2job"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-cyan-200 dark:hover:border-cyan-700/50 hover:bg-cyan-50/20 dark:hover:bg-slate-800/40 transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12l-2.731-8.875A59.769 59.769 0 0121.485 12 59.768 59.768 0 013.27 20.875L5.999 12zm0 0h7.5" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Career Guidance</h4>
                  <p className="text-[11px] text-slate-400">Skill2Job intelligence & gap radar</p>
                </div>
              </div>
              <span className="text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">→</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── Bottom Section: Recent Applications & Upcoming Interviews ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Recent Applications Table */}
        <div className="lg:col-span-8 bg-white dark:bg-[#0f172a] rounded-2xl p-6 border border-slate-200/80 dark:border-[#1e293b] shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent Applications</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Your submitted job applications</p>
            </div>
            <Link to="/candidate/applications" className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              View All ({applications.length}) →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase text-[10px] font-semibold tracking-wider">
                  <th className="pb-3 font-semibold">Job Title</th>
                  <th className="pb-3 font-semibold">Company</th>
                  <th className="pb-3 font-semibold">Applied On</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {applications.length > 0 ? (
                  applications.slice(0, 5).map((app, idx) => (
                    <tr key={app.id || idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 font-semibold text-slate-900 dark:text-slate-100">
                        <Link to={`/candidate/applications`} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                          {app.job_title || `Job Application #${app.id.slice(0, 8)}`}
                        </Link>
                      </td>
                      <td className="py-3 text-slate-600 dark:text-slate-400">{app.company || "Direct Hire"}</td>
                      <td className="py-3 text-slate-400">{formatTimeAgo(app.created_at)}</td>
                      <td className="py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                            app.status === "selected" || app.status === "hired"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                              : app.status === "interview_scheduled" || app.status === "interviewed"
                              ? "bg-purple-500/10 text-purple-600 dark:text-purple-300 border border-purple-500/20"
                              : app.status === "shortlisted"
                              ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                              : app.status === "rejected"
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {app.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          to="/candidate/applications"
                          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Track →
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      <p className="text-xs">You haven&apos;t submitted any job applications yet.</p>
                      <Link to="/candidate/jobs" className="mt-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-block">
                        Explore matching jobs now →
                      </Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Upcoming Interviews */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0f172a] rounded-2xl p-6 border border-slate-200/80 dark:border-[#1e293b] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Upcoming Interviews</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Live interview schedule</p>
            </div>
            <Link to="/candidate/interview-history" className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              View All →
            </Link>
          </div>

          <div className="space-y-3 my-auto">
            {interviews.length > 0 ? (
              interviews.slice(0, 3).map((item, idx) => (
                <div key={item.id || idx} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                        {item.job_title || "Technical Interview"}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">{item.interview_type.replace(/_/g, " ")}</p>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        item.status === "scheduled"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : item.status === "in_progress"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 animate-pulse"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">{formatScheduledDate(item.scheduled_at)}</span>
                    <Link
                      to={`/interviews/${item.id}/room`}
                      className="font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Join Room →
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-slate-400">
                <div className="h-9 w-9 mx-auto rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-2">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                  </svg>
                </div>
                <p className="text-xs">No interviews scheduled yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Invitations will appear here once scheduled.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Recommended Jobs For You (Real Database Jobs) ── */}
      {recommendedJobs.length > 0 && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-6 border border-slate-200/80 dark:border-[#1e293b] shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Recommended Jobs For You</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Live openings matching your skills</p>
            </div>
            <Link to="/candidate/jobs" className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              View All Jobs →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recommendedJobs.map((job) => (
              <div
                key={job.id}
                className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-700/50 bg-slate-50/30 dark:bg-slate-800/30 flex flex-col justify-between space-y-3 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{job.title}</h4>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-semibold shrink-0">
                      {job.employment_type || "Full Time"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{job.company} • {job.location}</p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {job.salary_min && job.salary_max
                      ? `${job.salary_currency || "₹"} ${job.salary_min} - ${job.salary_max}`
                      : "Competitive"}
                  </span>
                  <Link
                    to={`/candidate/jobs/${job.id}`}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Apply →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
