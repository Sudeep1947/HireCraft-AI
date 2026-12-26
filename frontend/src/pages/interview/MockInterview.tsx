import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { 
  Sparkles, 
  Brain, 
  Award, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowRight, 
  History, 
  Briefcase, 
  Play, 
  Target,
  RefreshCw
} from "lucide-react";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { MockInterviewConsole } from "../../components/interview/MockInterviewConsole";
import { interviewApi } from "../../api/interview";
import { candidateJobApi } from "../../api/jobs";
import type { InterviewQuestion, InterviewEvaluation, InterviewCompleteResponse } from "../../types/interview";
import type { JobSearchResult } from "../../types/jobs";

export function MockInterview() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("jobId");

  const [phase, setPhase] = useState<"select" | "interview" | "complete">("select");
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [interviewId, setInterviewId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<InterviewCompleteResponse | null>(null);
  const [jobs, setJobs] = useState<JobSearchResult | null>(null);
  const [selectedJobId, setSelectedJobId] = useState("");

  useEffect(() => {
    if (!jobId) {
      candidateJobApi
        .searchJobs({ page_size: 20 })
        .then(setJobs)
        .catch(() => setJobs(null));
    }
  }, [jobId]);

  useEffect(() => {
    if (jobId) {
      startInterview(jobId);
    }
  }, [jobId]);

  const startInterview = async (jid: string) => {
    setLoading(true);
    setError("");
    try {
      const response = await interviewApi.startMockInterview(jid);
      setInterviewId(response.interview_id);
      setQuestions([response.first_question]);
      setPhase("interview");
    } catch {
      setError("Failed to start mock interview. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswer = async (
    questionId: string,
    answer: string,
    timeSeconds: number,
  ): Promise<InterviewEvaluation> => {
    const response = await interviewApi.submitAnswer(questionId, answer, timeSeconds);
    if (response.next_question) {
      setQuestions((prev) => [...prev, response.next_question!]);
    }
    return response.evaluation;
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      const response = await interviewApi.completeMockInterview(interviewId);
      setResult(response);
      setPhase("complete");
    } catch {
      setError("Failed to complete interview.");
    } finally {
      setLoading(false);
    }
  };

  if (loading && phase === "select") {
    return (
      <div className="flex h-96 flex-col items-center justify-center space-y-4">
        <LoadingSpinner size="lg" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Preparing your AI mock interview session...
        </p>
      </div>
    );
  }

  if (phase === "complete" && result) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Header Score Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-xs transition-all dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-inner dark:bg-emerald-950/40 dark:text-emerald-400">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            <Award className="h-3.5 w-3.5" />
            Interview Completed Successfully
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Interview Evaluation Summary
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {result.feedback_summary || "Great job completing your mock interview session. Review your AI-assessed performance metrics below."}
          </p>

          <div className="mt-6 flex items-center justify-center">
            <div className="relative flex flex-col items-center justify-center rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/60 to-indigo-50/60 px-8 py-5 dark:border-blue-900/30 dark:from-blue-950/20 dark:to-indigo-950/20">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Overall AI Score
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-5xl font-black tracking-tight text-blue-600 dark:text-blue-400">
                  {result.overall_score}
                </span>
                <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">
                  / 100
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Strong vs Weak Areas */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {/* Strong Areas */}
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-6 shadow-xs dark:border-emerald-900/30 dark:bg-emerald-950/20">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <h3 className="font-semibold text-emerald-900 dark:text-emerald-200">
                Strong Areas
              </h3>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {result.strong_areas && result.strong_areas.length > 0 ? (
                result.strong_areas.map((area, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium capitalize text-emerald-800 shadow-xs dark:border-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                  >
                    ✓ {area.replace(/_/g, " ")}
                  </span>
                ))
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No specific standout areas identified yet.
                </p>
              )}
            </div>
          </div>

          {/* Areas to Improve */}
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-6 shadow-xs dark:border-amber-900/30 dark:bg-amber-950/20">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <h3 className="font-semibold text-amber-900 dark:text-amber-200">
                Areas to Improve
              </h3>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {result.weak_areas && result.weak_areas.length > 0 ? (
                result.weak_areas.map((area, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium capitalize text-amber-800 shadow-xs dark:border-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                  >
                    • {area.replace(/_/g, " ")}
                  </span>
                ))
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No major weakness flags detected.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Improvement Suggestions */}
        {result.improvement_suggestions && result.improvement_suggestions.length > 0 && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400">
                <Target className="h-4 w-4" />
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Personalized Improvement Suggestions
              </h3>
            </div>
            <ul className="mt-4 space-y-2.5">
              {result.improvement_suggestions.map((s, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700 dark:bg-blue-900/50 dark:text-blue-400">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => navigate("/candidate/interview-history")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <History className="h-4 w-4 text-slate-500" />
            View Interview History
          </button>
          <button
            onClick={() => {
              setPhase("select");
              setResult(null);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition hover:from-blue-700 hover:to-indigo-700"
          >
            <RefreshCw className="h-4 w-4" />
            Start Another Session
          </button>
        </div>
      </div>
    );
  }

  if (phase === "interview") {
    return (
      <div className="mx-auto max-w-4xl">
        <MockInterviewConsole
          questions={questions}
          onSubmitAnswer={handleSubmitAnswer}
          onComplete={handleComplete}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Mock Interview
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-300">
              <Sparkles className="h-3 w-3" />
              AI Studio
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Practice with AI-generated interview questions and receive instant feedback tailored to real job profiles.
          </p>
        </div>

        <button
          onClick={() => navigate("/candidate/interview-history")}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0B1528] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <History className="h-4 w-4 text-slate-500" />
          View History
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200/80 bg-red-50/80 p-4 text-sm text-red-700 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-300">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Feature Value Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
            <Brain className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            Adaptive Questions
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Dynamic AI questions calibrated to specific role requirements, tech stack, and seniority.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
            <Award className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            Instant Rubric Scoring
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Detailed evaluation of technical accuracy, structured communication, and clarity.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0B1528]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            Skill Gap Guidance
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Targeted insights into strong competencies and exact areas that need review before live rounds.
          </p>
        </div>
      </div>

      {/* Main Setup Card */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-xs transition-all dark:border-slate-800 dark:bg-[#0B1528] md:p-12">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/25">
          <Play className="ml-1 h-8 w-8 fill-white" />
        </div>

        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Start a Mock Interview Session
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Select an active job posting below to generate tailored interview questions and simulate a real interview round.
        </p>

        {jobs && jobs.items && jobs.items.length > 0 ? (
          <div className="mx-auto mt-8 max-w-lg space-y-4">
            <div className="relative text-left">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Target Job Role
              </label>
              <div className="relative">
                <Briefcase className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200/90 bg-white py-3 pl-10 pr-10 text-sm font-medium text-slate-800 shadow-xs transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">Select a job role...</option>
                  {jobs.items.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} · {j.company} ({j.location})
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                </div>
              </div>
            </div>

            <button
              onClick={() => selectedJobId && startInterview(selectedJobId)}
              disabled={!selectedJobId || loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 hover:shadow-lg hover:shadow-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-white" />
              Start Mock Interview
            </button>
          </div>
        ) : (
          <div className="mx-auto mt-6 max-w-md rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center dark:border-slate-800 dark:bg-slate-900/30">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No active jobs currently loaded. Browse the Job Portal to pick a job or pass a job ID to begin.
            </p>
            <button
              onClick={() => navigate("/candidate/jobs")}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              Browse Job Portal
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
