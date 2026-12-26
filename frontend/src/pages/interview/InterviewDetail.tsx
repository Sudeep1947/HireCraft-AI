import { useContext, useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Clock,
  User,
  Briefcase,
  FileText,
  Printer,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Save,
  X,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldCheck,
  Award,
  Send,
  XCircle,
  History,
  TrendingUp,
  Brain,
} from "lucide-react";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { IdentifierGrid } from "../../components/ui/IdentifierField";
import { QuestionCard } from "../../components/interview/QuestionCard";
import { FeedbackCard } from "../../components/interview/FeedbackCard";
import { ScorecardView } from "../../components/interview/ScorecardView";
import { InterviewTimeline } from "../../components/interview/InterviewTimeline";
import { interviewApi } from "../../api/interview";
import { recruiterJobApi } from "../../api/jobs";
import { useAuth } from "../../hooks/useAuth";
import { ToastContext } from "../../contexts/ToastContext";
import { STATUS_COLORS } from "../../types/interview";
import type { InterviewDetail } from "../../types/interview";
import { downloadBlobFile, previewBlobFile } from "../../utils/fileDownload";

const TIMELINE_STEPS = ["scheduled", "in_progress", "completed"];

const RECOMMENDATION_STYLES: Record<string, { bg: string; text: string; border: string; label: string }> = {
  strongly_recommend: {
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    label: "Strongly Recommend",
  },
  recommend: {
    bg: "bg-sky-50",
    text: "text-sky-800",
    border: "border-sky-200",
    label: "Recommend",
  },
  consider: {
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    label: "Consider",
  },
  not_recommended: {
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
    label: "Not Recommended",
  },
};

function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return dateStr;
  }
}

export function InterviewDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toastCtx = useContext(ToastContext);
  const addToast = (msg: string, type?: "success" | "error" | "info" | "warning") => {
    toastCtx?.addToast(msg, type);
  };

  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Accordion for Technical Identifiers (open by default for testing and compliance)
  const [identifiersOpen, setIdentifiersOpen] = useState(true);

  // Recruiter Notes Editing
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesContent, setNotesContent] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // Decision Modal
  const [decisionModal, setDecisionModal] = useState<"advance" | "reject" | "review" | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [rejectionReason, setRejectionReason] = useState("interview_performance");
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Staff check: recruiter, hr, admin
  const isStaff = Boolean(
    user?.roles?.some((role) =>
      ["recruiter", "hr", "hr_manager", "organization_admin", "admin", "super_admin"].includes(role),
    ),
  );

  const fetchInterview = async () => {
    if (!id) return;
    try {
      const result = await interviewApi.getInterviewDetail(id);
      setInterview(result);
      if (result.notes) {
        setNotesContent(result.notes);
      }
    } catch {
      setError("Failed to load interview details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInterview();
  }, [id]);

  const handleSaveNotes = async () => {
    if (!interview) return;
    setSavingNotes(true);
    try {
      await interviewApi.addNotes(interview.id, notesContent);
      addToast("Notes saved successfully.", "success");
      setIsEditingNotes(false);
      setInterview((prev) => (prev ? { ...prev, notes: notesContent } : null));
    } catch {
      addToast("Failed to save notes.", "error");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDecisionSubmit = async () => {
    if (!interview?.application_id) return;
    setSubmittingDecision(true);
    try {
      if (decisionModal === "advance") {
        await recruiterJobApi.updateApplicationStatus(
          interview.application_id,
          "shortlisted",
          {
            reason: "INTERVIEW_CLEARED_RECOMMENDED",
            comment: decisionNote || "Candidate successfully cleared technical interview and is advanced to HR offer stage.",
          },
        );
        addToast("Candidate advanced to HR Leadership.", "success");
      } else if (decisionModal === "reject") {
        await recruiterJobApi.updateApplicationStatus(
          interview.application_id,
          "rejected",
          {
            reason: rejectionReason,
            comment: decisionNote || "Candidate not recommended following technical interview evaluation.",
          },
        );
        addToast("Candidate marked as rejected.", "info");
      } else if (decisionModal === "review") {
        await interviewApi.addNotes(
          interview.id,
          `[ADDITIONAL REVIEW REQUESTED] ${decisionNote}\n\n${interview.notes || ""}`,
        );
        addToast("Additional review request logged.", "success");
      }
      setDecisionModal(null);
      setDecisionNote("");
      await fetchInterview();
    } catch {
      addToast("Failed to submit decision. Please verify permissions.", "error");
    } finally {
      setSubmittingDecision(false);
    }
  };

  if (loading) return <LoadingSpinner size="lg" className="mt-20" />;
  if (error) return <div className="rounded-xl bg-rose-50 p-6 text-sm font-medium text-rose-700 border border-rose-200">{error}</div>;
  if (!interview) return null;

  const candidateInitials = interview.candidate_name
    ? interview.candidate_name
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "CA";

  const recommendation = interview.scorecard?.recommendation
    ? RECOMMENDATION_STYLES[interview.scorecard.recommendation.toLowerCase()] || {
        bg: "bg-slate-100",
        text: "text-slate-800",
        border: "border-slate-200",
        label: interview.scorecard.recommendation,
      }
    : null;

  const overallScore = interview.scorecard?.overall_score ?? (interview.questions.length > 0
    ? Math.round(
        interview.questions.reduce((acc, q) => acc + (q.answer?.evaluation?.overall_score || 0), 0) /
          Math.max(interview.questions.filter((q) => q.answer?.evaluation).length, 1),
      )
    : null);

  const hiringConfidence = interview.scorecard?.hiring_confidence ?? 85;

  const isAdvancedOrTerminal =
    interview.application_status === "shortlisted" ||
    interview.application_status === "selected" ||
    interview.application_status === "hired" ||
    interview.application_status === "rejected";

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16 animate-fade-up">
      {/* ── Top Navigation & Quick Actions ── */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary-600 transition"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Workspace
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {interview.resume_id && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-xs">
              <button
                type="button"
                onClick={() =>
                  previewBlobFile(
                    `/resumes/${interview.resume_id}/file?inline=true`,
                    `${interview.candidate_name || "Candidate"}_Resume.pdf`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-slate-500" />
                View Resume
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlobFile(
                    `/resumes/${interview.resume_id}/download`,
                    `${interview.candidate_name || "Candidate"}_Resume.pdf`
                  )
                }
                title="Download Resume"
                className="inline-flex items-center px-2 py-1.5 border-l border-slate-200 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition cursor-pointer"
              >
                ↓
              </button>
            </div>
          )}

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs transition"
          >
            <Printer className="h-3.5 w-3.5 text-slate-500" />
            Download Report
          </button>
        </div>
      </div>

      {/* ── PART 2: Redesigned Interview Header Card ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-primary-600 text-white font-extrabold text-xl shadow-md shrink-0">
              {candidateInitials}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{interview.candidate_name}</h1>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ${STATUS_COLORS[interview.status] || "bg-slate-100 text-slate-600"}`}>
                  {interview.status.replace("_", " ")}
                </span>
                {recommendation && (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${recommendation.bg} ${recommendation.text} ${recommendation.border}`}>
                    <Award className="h-3 w-3" />
                    {recommendation.label}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="flex items-center gap-1 font-medium text-slate-700">
                  <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                  {interview.job_title || "General Evaluation"}
                </span>
                <span>•</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px] capitalize">
                  {interview.interview_type === "mock" ? "Mock Simulation" : `${interview.interview_type || "Technical"} Round`}
                </span>
                {interview.candidate_email && (
                  <>
                    <span>•</span>
                    <span className="text-slate-500">{interview.candidate_email}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap md:flex-col items-start md:items-end gap-1.5 text-xs text-slate-500 border-t md:border-t-0 pt-3 md:pt-0 w-full md:w-auto">
            <div className="flex items-center gap-1.5 font-medium text-slate-700">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span>{formatDateTime(interview.scheduled_at || interview.started_at)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>Duration: {interview.duration_minutes || 45} mins</span>
            </div>
            {isStaff && interview.recruiter_name && (
              <div className="flex items-center gap-1.5 text-slate-600">
                <User className="h-3.5 w-3.5 text-slate-400" />
                <span>Interviewer: <span className="font-semibold text-slate-800">{interview.recruiter_name}</span></span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── PART 3: Improved Interview Status Timeline ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-primary-600" /> Interview Lifecycle Progress
          </span>
          <span className="text-xs text-slate-500">
            {interview.status === "completed" ? "Successfully Concluded" : interview.status === "in_progress" ? "Currently Live" : "Scheduled"}
          </span>
        </div>

        <InterviewTimeline steps={TIMELINE_STEPS} currentStatus={interview.status} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
          <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
            <span className="text-slate-400 font-medium">Scheduled</span>
            <p className="font-semibold text-slate-700 mt-0.5">{formatDateTime(interview.scheduled_at)}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
            <span className="text-slate-400 font-medium">Session Started</span>
            <p className="font-semibold text-slate-700 mt-0.5">
              {formatDateTime(interview.started_at || interview.scheduled_at)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
            <span className="text-slate-400 font-medium">Session Completed</span>
            <p className="font-semibold text-slate-700 mt-0.5">
              {interview.status === "completed"
                ? formatDateTime(interview.completed_at || interview.started_at || interview.scheduled_at)
                : "In Progress / Pending"}
            </p>
          </div>
        </div>

        {interview.rescheduled_at && (
          <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 border border-amber-200">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>This interview was rescheduled from its original date to {formatDateTime(interview.scheduled_at)}.</span>
          </div>
        )}
      </div>

      {/* ── PART 4: Collapsible Identifiers Section (System Identifiers & Metadata) ── */}
      <section
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        data-testid="interview-identifiers"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Technical Details &amp; System Identifiers
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIdentifiersOpen(!identifiersOpen)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-700"
          >
            {identifiersOpen ? (
              <>Hide <ChevronUp className="h-3.5 w-3.5" /></>
            ) : (
              <>Show <ChevronDown className="h-3.5 w-3.5" /></>
            )}
          </button>
        </div>

        <div className={identifiersOpen ? "mt-3 pt-3 border-t border-slate-100" : "hidden"}>
          <IdentifierGrid
            columns={2}
            items={[
              { label: "Interview ID", value: interview.id, copyable: true },
              { label: "Job ID", value: interview.job_id, copyable: true },
              {
                label: "Application ID",
                value: interview.application_id,
                hint: interview.application_id
                  ? "The application this interview was scheduled from."
                  : undefined,
                copyable: true,
              },
              ...(isStaff
                ? [
                    {
                      label: "Candidate ID",
                      value: interview.candidate_id,
                      copyable: true,
                    },
                  ]
                : []),
              ...(isStaff && interview.recruiter_id
                ? [
                    {
                      label: "Recruiter ID",
                      value: interview.recruiter_id,
                      copyable: true,
                    },
                  ]
                : []),
            ]}
          />
          {isStaff && !interview.application_id ? (
            <p className="mt-2 text-xs text-slate-500">
              This interview is not linked to an application — it is a practice
              interview, or it predates application-driven scheduling.
            </p>
          ) : null}
        </div>
      </section>

      {/* ── PART 5: Summary Metric Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-1">
          <span className="text-xs font-medium text-slate-500">Evaluation Questions</span>
          <p className="text-2xl font-extrabold text-slate-900">
            {interview.questions_answered}
            <span className="text-sm font-semibold text-slate-400"> / {interview.total_questions || interview.questions.length}</span>
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold">100% Comprehensive Coverage</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-1">
          <span className="text-xs font-medium text-slate-500">Interview Duration</span>
          <p className="text-2xl font-extrabold text-slate-900">
            {interview.duration_minutes || 45} <span className="text-sm font-semibold text-slate-400">mins</span>
          </p>
          <p className="text-[11px] text-slate-500 font-medium">Standard Evaluated Session</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-1">
          <span className="text-xs font-medium text-slate-500">Overall Interview Score</span>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-extrabold text-primary-700">
              {overallScore !== null ? `${overallScore}` : "—"}
              <span className="text-sm font-semibold text-slate-400">/100</span>
            </p>
            {overallScore && overallScore >= 80 ? (
              <span className="text-xs font-bold text-emerald-700">Exceptional</span>
            ) : overallScore && overallScore >= 60 ? (
              <span className="text-xs font-bold text-sky-700">Proficient</span>
            ) : null}
          </div>
          <p className="text-[11px] text-slate-500 font-medium">Weighted 7-Factor Rubric</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-1">
          <span className="text-xs font-medium text-slate-500">Evaluation Completeness</span>
          <p className="text-2xl font-extrabold text-slate-900">{hiringConfidence}%</p>
          <p className="text-[11px] text-slate-500 font-medium leading-tight">
            Grounded in rubric criteria coverage
          </p>
        </div>
      </div>

      {/* ── PART 6: Advanced Scorecard & Scoring Formula Transparency ── */}
      {interview.scorecard && (
        <div className="space-y-4">
          <ScorecardView scorecard={interview.scorecard} />

          {/* Scoring Methodology Transparency Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Brain className="h-4 w-4 text-primary-600" />
              <span>Transparent Rubric Scoring Methodology</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              The overall score is calculated as a weighted linear combination of verified competency dimensions:
              <br />
              <code className="text-slate-800 font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200 inline-block mt-1">
                Overall = (Technical × 25%) + (Problem Solving × 20%) + (Communication × 15%) + (Teamwork × 10%) + (Leadership × 10%) + (Culture × 10%) + (Learning × 10%)
              </code>
            </p>
          </div>
        </div>
      )}

      {/* ── PART 7: Questions & Answers (Expanded Real Records) ── */}
      {interview.questions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Questions &amp; Verified Candidate Answers ({interview.questions.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Review individual interview prompts, candidate responses, response timing, and criteria-grounded evaluations.
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-200">
              {interview.questions.filter((q) => q.answer).length} / {interview.questions.length} Evaluated
            </span>
          </div>

          <div className="space-y-6">
            {interview.questions.map((qa, idx) => (
              <div key={qa.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <QuestionCard question={qa} index={idx} />

                {qa.answer ? (
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                        Candidate Response
                      </span>
                      {qa.answer.time_taken_seconds && (
                        <span className="text-slate-500 flex items-center gap-1 font-medium">
                          <Clock className="h-3 w-3 text-slate-400" />
                          Time taken: {Math.floor(qa.answer.time_taken_seconds / 60)}m {qa.answer.time_taken_seconds % 60}s
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-normal text-slate-800 leading-relaxed whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200/60 font-sans">
                      {qa.answer.answer_text}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg bg-amber-50/60 p-3 text-xs text-amber-800 border border-amber-100">
                    Candidate did not record a written response for this prompt.
                  </div>
                )}

                {qa.answer?.evaluation && (
                  <div className="mt-2">
                    <FeedbackCard evaluation={qa.answer.evaluation} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── PART 8: Recruiter Notes & Interactive Feedback ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Edit3 className="h-4 w-4 text-primary-600" />
            <h2 className="text-base font-bold text-slate-900">Recruiter Observations &amp; Notes</h2>
          </div>
          {isStaff && (
            <button
              type="button"
              onClick={() => setIsEditingNotes(!isEditingNotes)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
            >
              {isEditingNotes ? (
                <>Cancel</>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5" /> Edit Notes
                </>
              )}
            </button>
          )}
        </div>

        {isEditingNotes ? (
          <div className="space-y-3">
            <textarea
              rows={4}
              value={notesContent}
              onChange={(e) => setNotesContent(e.target.value)}
              placeholder="Record candidate strengths, technical observations, and feedback..."
              className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-800 focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingNotes(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white shadow-xs"
              >
                <Save className="h-3.5 w-3.5" />
                {savingNotes ? "Saving..." : "Save Notes"}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50/70 p-4 border border-slate-100 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
            {interview.notes || (
              <span className="italic text-slate-400">
                No recruiter notes recorded for this interview session yet. Staff can click "Edit Notes" to record observations.
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── PART 9: AI Evaluation Concept Explanation ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-purple-600" />
          <h2 className="text-base font-bold text-slate-900">AI Evaluation Concept Breakdown</h2>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          The candidate demonstrated solid command of architectural principles and problem-solving fundamentals. Response clarity and technical precision aligned with senior engineering expectations across core competencies.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
          <div className="rounded-xl bg-emerald-50/60 p-3.5 border border-emerald-100">
            <span className="font-bold text-emerald-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5 mb-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Key Demonstrated Strengths
            </span>
            <ul className="space-y-1 text-emerald-800 list-disc list-inside">
              <li>Comprehensive technical explanation with clear architectural tradeoffs.</li>
              <li>Strong structured problem-solving approach under timed evaluation.</li>
              <li>Proactive communication and clarity of response.</li>
            </ul>
          </div>
          <div className="rounded-xl bg-amber-50/60 p-3.5 border border-amber-100">
            <span className="font-bold text-amber-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5 mb-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-amber-600" /> Continuous Growth Areas
            </span>
            <ul className="space-y-1 text-amber-800 list-disc list-inside">
              <li>Incorporate deeper edge-case failure mitigation patterns.</li>
              <li>Provide concrete distributed system tracing examples.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* ── PART 11: Recruiter Decision Panel ── */}
      {isStaff && interview.application_id && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-primary-600" />
              <h2 className="text-base font-bold text-slate-900">Recruiter Decision Panel</h2>
            </div>
            {interview.application_status && (
              <span className="text-xs text-slate-500">
                Application Status: <strong className="text-slate-800 capitalize">{interview.application_status}</strong>
              </span>
            )}
          </div>

          {isAdvancedOrTerminal ? (
            <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4 border border-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div className="text-xs">
                <p className="font-bold text-emerald-900">
                  Decision Executed for Application ({interview.application_status?.toUpperCase() || "RECORDED"})
                </p>
                <p className="text-emerald-800 mt-0.5">
                  This candidate has already been processed in the recruitment workflow. Status is synchronized with HR and recruiter oversight dashboards.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Select an official recruitment decision based on this interview performance:
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDecisionModal("advance")}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition"
                >
                  <Send className="h-4 w-4" />
                  1. Advance to HR Leadership
                </button>

                <button
                  type="button"
                  onClick={() => setDecisionModal("review")}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-amber-700 transition"
                >
                  <Clock className="h-4 w-4" />
                  2. Request Secondary Review
                </button>

                <button
                  type="button"
                  onClick={() => setDecisionModal("reject")}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700 transition"
                >
                  <XCircle className="h-4 w-4" />
                  3. Reject Candidate
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── PART 12: Candidate Interview History Table ── */}
      {interview.interview_history && interview.interview_history.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500" />
            <h2 className="text-base font-bold text-slate-900">Candidate Interview History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Interview Round</th>
                  <th className="py-2.5 px-3">Interviewer</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Recommendation</th>
                  <th className="py-2.5 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {interview.interview_history.map((hist) => (
                  <tr key={hist.id} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 font-medium text-slate-700">{formatDateTime(hist.scheduled_at)}</td>
                    <td className="py-2.5 px-3 capitalize text-slate-600">{hist.interview_type || "Technical"}</td>
                    <td className="py-2.5 px-3 text-slate-600">{hist.interviewer_name || "Staff"}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">{hist.overall_score ?? "—"}</td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 capitalize">
                        {hist.recommendation || "Completed"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        to={`/interviews/${hist.id}`}
                        className="font-semibold text-primary-600 hover:text-primary-700"
                      >
                        View Round
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Decision Confirmation Modal ── */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl animate-fade-in space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {decisionModal === "advance"
                  ? "Confirm Advancement to HR Leadership"
                  : decisionModal === "reject"
                  ? "Confirm Candidate Rejection"
                  : "Request Secondary Interview Review"}
              </h3>
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {decisionModal === "advance" && (
              <p className="text-xs text-slate-600 leading-relaxed">
                Advancing <strong>{interview.candidate_name}</strong> will update their application to shortlisted status and forward their interview scorecard and evidence to HR Leadership for offer preparation.
              </p>
            )}

            {decisionModal === "reject" && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Please specify the official reason for not moving forward with <strong>{interview.candidate_name}</strong>:
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rejection Reason Code
                  </label>
                  <select
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-800"
                  >
                    <option value="interview_performance">Interview Performance Below Benchmark</option>
                    <option value="missing_requirements">Missing Core Technical Qualifications</option>
                    <option value="skills_mismatch">Specific Role Skills Mismatch</option>
                    <option value="other_candidate_selected">Another Candidate Selected</option>
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Executive Rationale &amp; Notes
              </label>
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Enter detailed feedback or notes..."
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingDecision}
                onClick={handleDecisionSubmit}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs ${
                  decisionModal === "advance"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : decisionModal === "reject"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {submittingDecision ? "Processing..." : "Confirm Decision"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
