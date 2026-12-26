import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Award,
  BookOpen,
  Briefcase,
  GraduationCap,
  Target,
  ShieldCheck,
  Layers,
  ArrowRight,
  Clock,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Info,
} from "lucide-react";

import { candidateJobApi } from "../../api/jobs";
import { getMyExplanation } from "../../api/screening";
import type { CandidateExplanation, RoadmapStep } from "../../types/screening";
import {
  ConfidenceIndicator,
  FeatureImportanceBar,
  FactorList,
  StatBox,
  ScoreRing,
} from "../../components/xai/XAIComponents";

export function CandidateExplainability() {
  const [loading, setLoading] = useState(true);
  const [explanation, setExplanation] = useState<CandidateExplanation | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "matched" | "transferable" | "missing">("all");
  const [roadmapStatus, setRoadmapStatus] = useState<Record<number, "not_started" | "in_progress" | "completed">>({});
  const [showMethodology, setShowMethodology] = useState(false);
  const [appliedJobs, setAppliedJobs] = useState<{ id: string; title: string; score?: number }[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      try {
        const explPromise = getMyExplanation(selectedJobId || undefined);
        const appsPromise = candidateJobApi.getMyApplications().catch(() => []);

        const [expl, apps] = await Promise.all([explPromise, appsPromise]);
        if (!isMounted) return;

        if (apps && Array.isArray(apps) && apps.length > 0) {
          const seen = new Set<string>();
          const jobs: { id: string; title: string; score?: number }[] = [];
          for (const a of apps) {
            if (a.job_id && !seen.has(a.job_id)) {
              seen.add(a.job_id);
              jobs.push({
                id: a.job_id,
                title: a.job_title || "Target Position",
                score: a.overall_match_score || a.score || undefined,
              });
            }
          }
          setAppliedJobs(jobs);
        }

        setExplanation(expl);

        if (expl?.job_id && !selectedJobId && isMounted) {
          setSelectedJobId(expl.job_id);
        }

        const roadmapItems = expl?.learning_roadmap || expl?.improvement_suggestions?.learning_roadmap;
        if (roadmapItems && Array.isArray(roadmapItems)) {
          const initialStatus: Record<number, "not_started" | "in_progress" | "completed"> = {};
          roadmapItems.forEach((step: RoadmapStep) => {
            initialStatus[step.step] = step.status || "not_started";
          });
          setRoadmapStatus(initialStatus);
        }
      } catch {
        if (!isMounted) return;
        setExplanation(null);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [selectedJobId]);

  const toggleRoadmapStep = (stepNumber: number) => {
    setRoadmapStatus((prev) => {
      const current = prev[stepNumber] || "not_started";
      const next = current === "not_started" ? "in_progress" : current === "in_progress" ? "completed" : "not_started";
      return { ...prev, [stepNumber]: next };
    });
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-9 w-64" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="skeleton h-28 w-full" />
          <div className="skeleton h-28 w-full" />
          <div className="skeleton h-28 w-full" />
          <div className="skeleton h-28 w-full" />
        </div>
        <div className="skeleton h-44 w-full" />
        <div className="skeleton h-60 w-full" />
      </div>
    );
  }

  if (!explanation) {
    return (
      <div className="space-y-6 animate-fade-up max-w-4xl mx-auto py-8">
        <div>
          <h1 className="page-title text-slate-900 font-display text-2xl font-bold">My AI Explanation</h1>
          <p className="page-subtitle text-slate-500 mt-1">
            Understand how our AI evaluates your candidate profile against role requirements.
          </p>
        </div>
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
            <Sparkles className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">No AI explanation available yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 leading-relaxed">
            AI explanations are generated once you apply for an open position and screening completes. Apply for open roles or complete your profile to unlock comprehensive AI insights.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/candidate/jobs"
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 transition-colors"
            >
              <Briefcase className="h-4 w-4" />
              Browse Open Jobs
            </Link>
            <Link
              to="/candidate/profile"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
            >
              Update Profile & Skills
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const recs = explanation.improvement_suggestions || {
    skill_improvements: [],
    certification_recommendations: [],
    project_suggestions: [],
    resume_improvements: [],
    interview_preparation: [],
  };

  const matchedSkills = explanation.matched_skills || [];
  const missingSkills = explanation.missing_skills || [];
  const transferableSkills = explanation.transferable_skills || explanation.partially_matched_skills || [];

  const roadmap: RoadmapStep[] =
    (explanation.learning_roadmap && explanation.learning_roadmap.length > 0)
      ? explanation.learning_roadmap
      : (recs.learning_roadmap && recs.learning_roadmap.length > 0)
        ? recs.learning_roadmap
        : [
          {
            step: 1,
            title: missingSkills[0] ? `Master ${missingSkills[0]}` : "Advanced Cloud Architecture",
            description: "Targeted skill acquisition aligned with core role requirements.",
            duration: "2-3 weeks",
            resource_type: "Hands-on Lab Track",
            status: "in_progress",
          },
          {
            step: 2,
            title: "Professional Domain Certification",
            description: "Industry-recognized credential validating architectural depth.",
            duration: "4-6 weeks",
            resource_type: "Certification Program",
            status: "not_started",
          },
          {
            step: 3,
            title: "Production Scalability Project",
            description: "Build an end-to-end multi-region infrastructure demonstrator.",
            duration: "2-3 weeks",
            resource_type: "Portfolio Project",
            status: "not_started",
          },
        ];

  const overallScore = explanation.overall_score || 0;
  const matchClassification =
    overallScore >= 85
      ? "Excellent Match"
      : overallScore >= 70
        ? "Strong Match"
        : overallScore >= 50
          ? "Moderate Match"
          : "Developing Match";

  const classificationColor =
    overallScore >= 85
      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
      : overallScore >= 70
        ? "bg-teal-100 text-teal-800 border-teal-200"
        : overallScore >= 50
          ? "bg-amber-100 text-amber-800 border-amber-200"
          : "bg-rose-100 text-rose-800 border-rose-200";

  return (
    <div className="space-y-6 animate-fade-up max-w-7xl mx-auto pb-12">
      {/* ─── Page Header ────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="page-title text-slate-900 font-display text-2xl font-bold tracking-tight">
              My AI Explanation
            </h1>
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classificationColor}`}>
              {matchClassification}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Target Position: <span className="font-semibold text-slate-800">{explanation.job_title || "General Candidate Evaluation"}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {appliedJobs.length > 1 && (
            <div className="flex items-center gap-2">
              <label htmlFor="position-selector" className="text-xs font-medium text-slate-500">
                Position:
              </label>
              <select
                id="position-selector"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs hover:border-slate-300 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                {appliedJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} {j.score !== undefined ? `(${j.score}%)` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            onClick={() => setShowMethodology(!showMethodology)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs hover:bg-slate-50 hover:text-slate-900"
          >
            <Info className="h-3.5 w-3.5 text-teal-600" />
            AI Transparency & Methodology
            {showMethodology ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* ─── AI Methodology Collapsible Drawer ──────────────────────── */}
      {showMethodology && (
        <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-4 text-xs text-slate-700 space-y-2 animate-fade-up">
          <div className="flex items-center gap-2 font-semibold text-teal-900 text-sm">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            Responsible AI & Transparent Evaluation Principles
          </div>
          <p className="leading-relaxed text-slate-600">
            Our Explainable AI (XAI) engine evaluates candidates using deterministic multi-dimensional scoring: verified skill semantic overlap, experience alignment, educational relevance, and portfolio evidence. Evaluations are calibrated against job criteria without demographic, age, or gender indicators. AI scores serve as objective intelligence for recruiters; all interview decisions remain human-governed.
          </p>
        </div>
      )}

      {/* ─── Top Overview Cards ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* Match Card */}
        <div className="card p-4 border border-slate-200/80 bg-white shadow-xs flex items-center gap-4">
          <ScoreRing score={overallScore} size={64} />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Overall Match</p>
            <p className="text-xl font-bold text-slate-900">{overallScore}%</p>
            <p className="text-[11px] text-teal-600 font-medium">
              {explanation.recommendation?.replace(/_/g, " ") || "Recommended"}
            </p>
          </div>
        </div>

        {/* Matched Skills */}
        <StatBox
          label="Matched Skills"
          value={matchedSkills.length}
          color="text-emerald-600"
          subtitle="Verified role requirements"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
        />

        {/* Missing Skills */}
        <StatBox
          label="Skill Gaps"
          value={missingSkills.length}
          color={missingSkills.length > 0 ? "text-amber-600" : "text-emerald-600"}
          subtitle={missingSkills.length > 0 ? "Targeted growth areas" : "All requirements met"}
          icon={<Target className="h-4 w-4 text-amber-500" />}
        />

        {/* Experience */}
        <StatBox
          label="Experience Fit"
          value={explanation.experience_years ? `${explanation.experience_years.toFixed(1)} yrs` : "Aligned"}
          color="text-blue-600"
          subtitle={explanation.required_experience_years ? `Target: ${explanation.required_experience_years} yrs` : "Meets requirement"}
          icon={<Briefcase className="h-4 w-4 text-blue-500" />}
        />

        {/* Education */}
        <StatBox
          label="Education Fit"
          value={explanation.education_degree || "Degree Verified"}
          color="text-indigo-600"
          subtitle="Meets academic prerequisite"
          icon={<GraduationCap className="h-4 w-4 text-indigo-500" />}
        />
      </div>

      {/* ─── AI Assessment Summary ─────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900 font-display">AI Assessment & Decision Rationale</h2>
          </div>
          <ConfidenceIndicator confidence={explanation.confidence} />
        </div>
        <p className="text-sm leading-relaxed text-slate-700">
          {explanation.reasoning_summary}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">Model Decision:</span>
          <span className="capitalize font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200/60">
            {explanation.recommendation?.replace(/_/g, " ") || "Recommended"}
          </span>
          <span className="text-slate-300">•</span>
          <span>Screening Strength: <strong className="text-slate-700 capitalize">{explanation.strength_level}</strong></span>
          <span className="text-slate-300">•</span>
          <span>SHAP Interpretability: <strong className="text-slate-700">{explanation.shap_available ? "Active" : "Rule-Engine Calibrated"}</strong></span>
        </div>
      </div>

      {/* ─── Feature Importance Breakdown ───────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">Feature Importance & Score Breakdown</h2>
            <p className="text-xs text-slate-500">
              How candidate profile dimensions contribute to the overall match score
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-400">Total Contribution: 100%</span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {explanation.feature_importance.map((f) => (
            <FeatureImportanceBar key={f.category} feature={f} />
          ))}
        </div>
      </div>

      {/* ─── Detailed Skill Alignment ───────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">Skill Alignment Analysis</h2>
            <p className="text-xs text-slate-500">
              Direct verification of role competencies and transferable technical coverage
            </p>
          </div>
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold text-slate-600">
            <button
              onClick={() => setActiveTab("all")}
              className={`rounded-md px-3 py-1 transition-all ${activeTab === "all" ? "bg-white text-slate-900 shadow-xs" : "hover:text-slate-900"}`}
            >
              All ({matchedSkills.length + transferableSkills.length + missingSkills.length})
            </button>
            <button
              onClick={() => setActiveTab("matched")}
              className={`rounded-md px-3 py-1 transition-all ${activeTab === "matched" ? "bg-white text-emerald-700 shadow-xs" : "hover:text-slate-900"}`}
            >
              Matched ({matchedSkills.length})
            </button>
            <button
              onClick={() => setActiveTab("transferable")}
              className={`rounded-md px-3 py-1 transition-all ${activeTab === "transferable" ? "bg-white text-blue-700 shadow-xs" : "hover:text-slate-900"}`}
            >
              Transferable ({transferableSkills.length})
            </button>
            <button
              onClick={() => setActiveTab("missing")}
              className={`rounded-md px-3 py-1 transition-all ${activeTab === "missing" ? "bg-white text-amber-700 shadow-xs" : "hover:text-slate-900"}`}
            >
              Gaps ({missingSkills.length})
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {/* Matched Skills Grid */}
          {(activeTab === "all" || activeTab === "matched") && matchedSkills.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified Matched Skills ({matchedSkills.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {matchedSkills.map((s, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Transferable Skills */}
          {(activeTab === "all" || activeTab === "transferable") && transferableSkills.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700 mb-2 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                Transferable / Related Skills ({transferableSkills.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {transferableSkills.map((t, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 shadow-xs"
                  >
                    <ArrowRight className="h-3.5 w-3.5 text-blue-500" />
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Missing Skills */}
          {(activeTab === "all" || activeTab === "missing") && missingSkills.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-2 flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5" />
                Target Skills to Acquire ({missingSkills.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {missingSkills.map((s, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-xs"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Strengths vs Areas for Improvement ─────────────────────── */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 font-display">Verified Strengths</h2>
              <p className="text-[11px] text-slate-500">Key competencies that elevate your profile</p>
            </div>
          </div>
          <FactorList factors={explanation.positive_factors} type="positive" />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Lightbulb className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 font-display">Actionable Areas for Improvement</h2>
              <p className="text-[11px] text-slate-500">Constructive recommendations to reach the top tier</p>
            </div>
          </div>
          <FactorList factors={explanation.negative_factors} type="negative" />
        </div>
      </div>

      {/* ─── Personalized Recommendations ───────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-4 border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900 font-display">Personalized AI Recommendations</h2>
          <p className="text-xs text-slate-500">High-impact guidance tailored to this target position</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Skill Improvements */}
          {recs.skill_improvements.length > 0 && (
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Target className="h-4 w-4 text-teal-600" />
                Target Skills
              </div>
              <div className="space-y-2">
                {recs.skill_improvements.map((s, i) => (
                  <div key={i} className="rounded-lg bg-white p-2.5 border border-slate-200/60 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-slate-900">{s.skill}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${s.priority === "high" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>
                        {s.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 leading-snug">{s.reason}</p>
                    {s.estimated_time && (
                      <p className="mt-1.5 flex items-center gap-1 text-[10px] text-teal-600 font-medium">
                        <Clock className="h-3 w-3" />
                        Estimated effort: {s.estimated_time}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Certifications */}
          {recs.certification_recommendations.length > 0 && (
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Award className="h-4 w-4 text-indigo-600" />
                Recommended Certifications
              </div>
              <div className="space-y-2">
                {recs.certification_recommendations.map((c, i) => (
                  <div key={i} className="rounded-lg bg-white p-2.5 border border-slate-200/60 shadow-2xs">
                    <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">{c.area}</span>
                    <p className="font-medium text-xs text-slate-900 mt-0.5">{c.suggestion}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Interview Tips */}
          {recs.interview_preparation.length > 0 && (
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <BookOpen className="h-4 w-4 text-blue-600" />
                Interview Preparation Focus
              </div>
              <div className="space-y-2">
                {recs.interview_preparation.map((t, i) => (
                  <div key={i} className="rounded-lg bg-white p-2.5 border border-slate-200/60 shadow-2xs text-xs text-slate-700 leading-relaxed">
                    {t}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Interactive Learning Roadmap ───────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">Interactive Learning Roadmap</h2>
            <p className="text-xs text-slate-500">Track and advance your career progression step-by-step</p>
          </div>
          <span className="text-xs text-slate-500 font-medium">Click any milestone status to update progress</span>
        </div>

        <div className="space-y-3">
          {roadmap.map((step) => {
            const status = roadmapStatus[step.step] || step.status || "not_started";
            return (
              <div
                key={step.step}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200/70 bg-slate-50/40 p-4 transition-all hover:border-teal-200 hover:bg-white hover:shadow-xs"
              >
                <div className="flex items-start gap-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-xs font-bold text-white">
                    {step.step}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{step.title}</p>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {step.resource_type}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">{step.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <span className="flex items-center gap-1 text-xs text-slate-400 font-medium">
                    <Clock className="h-3.5 w-3.5" />
                    {step.duration}
                  </span>
                  <button
                    onClick={() => toggleRoadmapStep(step.step)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-all border ${
                      status === "completed"
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : status === "in_progress"
                          ? "bg-teal-100 text-teal-800 border-teal-300 shadow-2xs"
                          : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                    }`}
                  >
                    {status === "completed" ? "✓ Completed" : status === "in_progress" ? "In Progress" : "Not Started"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}