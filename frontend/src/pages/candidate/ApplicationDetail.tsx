/**
 * Candidate Application Tracking and Onboarding Dashboard
 *
 * Professional, intelligent workspace for candidates to track their complete
 * recruitment lifecycle, review and accept offers, verify documents, complete
 * onboarding, and view interview and profile match details.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  MapPin,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  UserCheck,
  Users,
  X,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { CandidateApplicationAssessmentCard } from "../../components/candidate/CandidateApplicationAssessmentCard";
import { InterviewRoomPanel } from "../../components/interview/InterviewRoomPanel";
import OfferLetterModal from "../../components/postHiring/OfferLetterModal";
import { useToast } from "../../contexts/ToastContext";
import { candidateJobApi } from "../../api/jobs";
import postHiringApi from "../../api/postHiring";
import { getMyApplicationExplanation } from "../../api/screening";
import { getErrorMessage } from "../../utils/error";
import { formatDate as utilsFormatDate } from "../../utils/dateTime";
import type { CandidateApplicationTrack } from "../../types/jobs";
import type {
  CandidateDocument,
  Employee,
  JobOffer,
  PostHiringTimelineEvent,
} from "../../types/postHiring";
import type { CandidateApplicationExplanation } from "../../types/screening";
import type { CandidateApplicationInterviewView } from "../../types/interview";

// Standard 4 required verification document types
const REQUIRED_DOC_TYPES = [
  {
    type: "gov_id",
    title: "Government Photo ID (Passport / Aadhaar / National ID)",
    category: "Identity Proof",
    description: "Clear color scan of valid Passport, National ID, Aadhaar, or Driver's License.",
  },
  {
    type: "address_proof",
    title: "Proof of Address (Utility Bill / Bank Statement)",
    category: "Address Proof",
    description: "Utility bill, rental agreement, or bank statement issued within the last 3 months.",
  },
  {
    type: "education",
    title: "Educational Degree Certificate & Transcripts",
    category: "Academic Records",
    description: "Highest completed degree certificate or consolidated mark transcripts.",
  },
  {
    type: "previous_employment",
    title: "Previous Employment Relieving / Experience Letter",
    category: "Employment History",
    description: "Relieving letter, experience certificate, or recent payslips from your previous employer.",
  },
];

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const res = utilsFormatDate(value, "");
  return res || null;
}

const STATUS_BADGE_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  applied: {
    label: "Applied",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    dot: "bg-blue-500",
  },
  under_review: {
    label: "Under Review",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    dot: "bg-amber-500",
  },
  shortlisted: {
    label: "Shortlisted",
    bg: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-200",
    dot: "bg-indigo-500",
  },
  recruiter_interview: {
    label: "Recruiter Interview",
    bg: "bg-purple-50",
    text: "text-purple-700",
    border: "border-purple-200",
    dot: "bg-purple-500",
  },
  interview_scheduled: {
    label: "Interview Scheduled",
    bg: "bg-purple-50",
    text: "text-purple-700",
    border: "border-purple-200",
    dot: "bg-purple-500",
  },
  interviewed: {
    label: "Interview Completed",
    bg: "bg-teal-50",
    text: "text-teal-700",
    border: "border-teal-200",
    dot: "bg-teal-500",
  },
  hr_interview: {
    label: "HR Interview",
    bg: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-200",
    dot: "bg-indigo-500",
  },
  selected: {
    label: "Selected for Offer",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    dot: "bg-emerald-500",
  },
  offer_sent: {
    label: "Offer Letter Sent",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-300",
    dot: "bg-emerald-600 animate-pulse",
  },
  offer_accepted: {
    label: "Offer Accepted",
    bg: "bg-emerald-100",
    text: "text-emerald-900",
    border: "border-emerald-300",
    dot: "bg-emerald-600",
  },
  offer_declined: {
    label: "Offer Declined",
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    dot: "bg-rose-500",
  },
  hired: {
    label: "Officially Hired",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-300",
    dot: "bg-emerald-600",
  },
  rejected: {
    label: "Application Closed",
    bg: "bg-gray-100",
    text: "text-gray-700",
    border: "border-gray-200",
    dot: "bg-gray-400",
  },
  withdrawn: {
    label: "Withdrawn",
    bg: "bg-gray-100",
    text: "text-gray-700",
    border: "border-gray-200",
    dot: "bg-gray-400",
  },
};

interface TimelineStageItem {
  id: number;
  name: string;
  status: "completed" | "current" | "upcoming" | "action_required" | "rejected";
  date: string | null;
  description: string;
  pendingAction?: string | null;
}

export function CandidateApplicationDetail() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [track, setTrack] = useState<CandidateApplicationTrack | null>(null);
  const [offer, setOffer] = useState<JobOffer | null>(null);
  const [documents, setDocuments] = useState<CandidateDocument[]>([]);
  const [onboarding, setOnboarding] = useState<Employee | null>(null);
  const [postHiringTimeline, setPostHiringTimeline] = useState<PostHiringTimelineEvent[]>([]);
  const [explanation, setExplanation] = useState<CandidateApplicationExplanation | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  // Modals & UI States
  const [viewingOfferModal, setViewingOfferModal] = useState<JobOffer | null>(null);
  const [showAcceptOfferModal, setShowAcceptOfferModal] = useState(false);
  const [showDeclineOfferModal, setShowDeclineOfferModal] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [acceptNotes, setAcceptNotes] = useState("");
  const [acceptConfirmed, setAcceptConfirmed] = useState(false);
  const [actionInProgress, setActionInProgress] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Document Upload Modal
  const [uploadDocType, setUploadDocType] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Technical Details Collapsible
  const [techDetailsOpen, setTechDetailsOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadData = useCallback(
    async (isSilent = false) => {
      if (!applicationId) return;
      if (!isSilent) setLoading(true);
      else setRefreshing(true);
      setError(null);
      setUnavailable(null);

      try {
        const trackData = await candidateJobApi.getMyApplicationTrack(applicationId);
        setTrack(trackData);

        // Fetch post-hiring details in parallel (safe fallbacks)
        const [offersRes, docsRes, onboardingRes, timelineRes, explanationRes] =
          await Promise.allSettled([
            postHiringApi.candidateGetOffers(),
            postHiringApi.candidateGetDocuments(),
            postHiringApi.candidateGetOnboarding(),
            postHiringApi.getTimeline(applicationId),
            getMyApplicationExplanation(applicationId),
          ]);

        if (offersRes.status === "fulfilled" && Array.isArray(offersRes.value)) {
          const matched =
            offersRes.value.find((o) => o.application_id === applicationId) ||
            offersRes.value[0] ||
            null;
          setOffer(matched);
        }

        if (docsRes.status === "fulfilled" && Array.isArray(docsRes.value)) {
          const matchedDocs = docsRes.value.filter(
            (d) => !d.application_id || d.application_id === applicationId,
          );
          setDocuments(matchedDocs);
        }

        if (onboardingRes.status === "fulfilled") {
          setOnboarding(onboardingRes.value);
        }

        if (timelineRes.status === "fulfilled" && Array.isArray(timelineRes.value)) {
          setPostHiringTimeline(timelineRes.value);
        }

        if (explanationRes.status === "fulfilled") {
          setExplanation(explanationRes.value);
        }
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          setUnavailable("This application does not exist or is not available for your account.");
        } else {
          setError(getErrorMessage(err, "Failed to load application data."));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applicationId],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Copy Identifier Helper
  const copyToClipboard = (key: string, value: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    addToast("Copied to clipboard", "success");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Withdraw Application Handler
  async function handleWithdraw() {
    if (!track || !window.confirm("Are you sure you want to withdraw this application?")) return;
    setWithdrawing(true);
    try {
      await candidateJobApi.withdrawApplication(track.application_id);
      addToast("Application withdrawn successfully", "success");
      await loadData();
    } catch {
      addToast("Failed to withdraw application", "error");
    } finally {
      setWithdrawing(false);
    }
  }

  // Offer Letter PDF Download Handler
  async function handleDownloadOfferPdf(offerId: string) {
    if (!offer) return;
    setDownloadingPdf(true);
    try {
      const blob = await postHiringApi.downloadOfferPdf(offerId);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Job_Offer_${(offer.designation || track?.job_title || "Position").replace(/\s+/g, "_")}.pdf`,
      );
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
      addToast("Offer letter downloaded", "success");
    } catch {
      addToast("Failed to download offer PDF", "error");
    } finally {
      setDownloadingPdf(false);
    }
  }

  // Respond to Offer (Accept / Decline)
  async function handleRespondOffer(action: "accept" | "decline") {
    if (!offer) return;
    setActionInProgress(true);
    try {
      const updated = await postHiringApi.candidateRespondOffer(
        offer.id,
        action,
        action === "decline" ? declineReason : undefined,
        action === "accept" ? acceptNotes : undefined,
      );
      setOffer(updated);
      setShowAcceptOfferModal(false);
      setShowDeclineOfferModal(false);
      addToast(
        action === "accept"
          ? "🎉 Congratulations! You have accepted the offer."
          : "Offer response recorded.",
        "success",
      );
      await loadData(true);
    } catch (err) {
      addToast(getErrorMessage(err, "Failed to submit offer response"), "error");
    } finally {
      setActionInProgress(false);
    }
  }

  // Document Upload Handler
  async function handleUploadDocument() {
    if (!uploadDocType || !uploadFile || !track) {
      addToast("Please choose a valid document file", "error");
      return;
    }
    const def = REQUIRED_DOC_TYPES.find((d) => d.type === uploadDocType);
    const title = def?.title || uploadDocType;

    setUploadingDoc(true);
    try {
      const newDoc = await postHiringApi.candidateUploadDocument(
        track.application_id,
        uploadDocType,
        title,
        uploadFile,
      );
      setDocuments((prev) => [newDoc, ...prev.filter((d) => d.document_type !== uploadDocType)]);
      setUploadDocType(null);
      setUploadFile(null);
      addToast("Document uploaded successfully for review", "success");
      await loadData(true);
    } catch (err) {
      addToast(getErrorMessage(err, "Failed to upload document"), "error");
    } finally {
      setUploadingDoc(false);
    }
  }

  // Onboarding Task Toggle Handler
  async function handleToggleOnboardingTask(taskId: string) {
    if (!onboarding) return;
    try {
      const updatedTask = await postHiringApi.candidateToggleTask(taskId);
      setOnboarding((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          tasks: (prev.tasks || []).map((t) => (t.id === taskId ? updatedTask : t)),
        };
      });
      addToast(
        updatedTask.is_completed ? "Task completed" : "Task marked incomplete",
        "success",
      );
    } catch (err) {
      addToast(getErrorMessage(err, "Failed to update task"), "error");
    }
  }

  // Compute 10 Stages Timeline dynamically
  const timelineStages = useMemo((): TimelineStageItem[] => {
    if (!track) return [];

    const appStatus = (track.status || "").toLowerCase();
    const isRejected = appStatus === "rejected";
    const isHired = appStatus === "hired";
    const isOfferAccepted = appStatus === "offer_accepted" || isHired;
    const isOfferSent = appStatus === "offer_sent" || isOfferAccepted;
    const isSelected = appStatus === "selected" || isOfferSent;

    // Detect interviews
    const interviewsList = track.interviews || (track.interview ? [track.interview] : []);
    const recruiterInt =
      interviewsList.find((i) => (i.stage || "").includes("recruiter")) || interviewsList[0];
    const hrInt =
      interviewsList.find((i) => (i.stage || "").includes("hr")) ||
      (interviewsList.length > 1 ? interviewsList[1] : null);

    const hasCompletedRecruiter = recruiterInt?.has_completed || recruiterInt?.status === "completed";
    const hasCompletedHR = hrInt?.has_completed || hrInt?.status === "completed";

    // Documentation check
    const verifiedCount = documents.filter((d) => d.status === "verified").length;
    const hasAllDocsUploaded = REQUIRED_DOC_TYPES.every((req) =>
      documents.some(
        (d) => d.document_type === req.type && (d.status === "verified" || d.status === "submitted"),
      ),
    );

    // Onboarding check
    const totalTasks = onboarding?.tasks?.length || 0;
    const completedTasks = onboarding?.tasks?.filter((t) => t.is_completed).length || 0;
    const onboardingComplete = totalTasks > 0 && completedTasks === totalTasks;

    // 1. Application Submitted
    const stage1: TimelineStageItem = {
      id: 1,
      name: "Application Submitted",
      status: "completed",
      date: formatDate(track.applied_at),
      description: "Application and resume submitted successfully.",
    };

    // 2. Resume Screening
    let stage2Status: TimelineStageItem["status"] = "upcoming";
    if (track.screening_status === "completed") {
      stage2Status = "completed";
    } else if (track.screening_status === "running" || track.screening_status === "queued") {
      stage2Status = "current";
    } else if (appStatus !== "applied") {
      stage2Status = "completed";
    }
    const stage2: TimelineStageItem = {
      id: 2,
      name: "Resume Screening",
      status: stage2Status,
      date: formatDate(track.screening_completed_at),
      description: "Automated profile screening and keyword evaluation.",
    };

    // 3. Recruiter Interview
    let stage3Status: TimelineStageItem["status"] = "upcoming";
    if (hasCompletedRecruiter || isSelected) {
      stage3Status = "completed";
    } else if (
      appStatus === "recruiter_interview" ||
      recruiterInt?.status === "scheduled" ||
      recruiterInt?.status === "in_progress"
    ) {
      stage3Status = recruiterInt?.can_join ? "action_required" : "current";
    }
    const stage3: TimelineStageItem = {
      id: 3,
      name: "Recruiter Interview",
      status: stage3Status,
      date: formatDate(recruiterInt?.completed_at || recruiterInt?.scheduled_at),
      description: "Initial technical and professional competencies round.",
      pendingAction:
        stage3Status === "action_required"
          ? "Interview room open · Ready to join"
          : stage3Status === "current"
            ? "Scheduled"
            : null,
    };

    // 4. HR Interview
    let stage4Status: TimelineStageItem["status"] = "upcoming";
    if (hasCompletedHR || isSelected) {
      stage4Status = "completed";
    } else if (
      appStatus === "hr_interview" ||
      hrInt?.status === "scheduled" ||
      hrInt?.status === "in_progress"
    ) {
      stage4Status = hrInt?.can_join ? "action_required" : "current";
    }
    const stage4: TimelineStageItem = {
      id: 4,
      name: "HR Interview",
      status: stage4Status,
      date: formatDate(hrInt?.completed_at || hrInt?.scheduled_at),
      description: "Culture fit, collaboration values, and expectations discussion.",
      pendingAction:
        stage4Status === "action_required"
          ? "Interview room open · Ready to join"
          : stage4Status === "current"
            ? "Scheduled"
            : null,
    };

    // 5. Final Hiring Decision
    let stage5Status: TimelineStageItem["status"] = "upcoming";
    if (isRejected) {
      stage5Status = "rejected";
    } else if (isSelected) {
      stage5Status = "completed";
    } else if (hasCompletedRecruiter && hasCompletedHR) {
      stage5Status = "current";
    }
    const stage5: TimelineStageItem = {
      id: 5,
      name: "Final Hiring Decision",
      status: stage5Status,
      date: formatDate(track.decided_at),
      description: isRejected
        ? "Application evaluation concluded."
        : "Evaluation by hiring manager & executive review committee.",
    };

    // 6. Offer Letter Generated
    let stage6Status: TimelineStageItem["status"] = "upcoming";
    if (offer || isOfferSent) {
      stage6Status = "completed";
    } else if (appStatus === "selected") {
      stage6Status = "current";
    }
    const stage6: TimelineStageItem = {
      id: 6,
      name: "Offer Letter Generated",
      status: stage6Status,
      date: formatDate(offer?.sent_at || offer?.created_at),
      description: "Official compensation package and employment terms drafted.",
    };

    // 7. Offer Accepted
    let stage7Status: TimelineStageItem["status"] = "upcoming";
    if (offer?.status === "accepted" || isOfferAccepted) {
      stage7Status = "completed";
    } else if (offer?.status === "sent" || appStatus === "offer_sent") {
      stage7Status = "action_required";
    } else if (offer?.status === "declined") {
      stage7Status = "rejected";
    }
    const stage7: TimelineStageItem = {
      id: 7,
      name: "Offer Accepted",
      status: stage7Status,
      date: formatDate(offer?.responded_at),
      description: "Candidate review and formal acceptance of job terms.",
      pendingAction: stage7Status === "action_required" ? "Action Required · Review & Respond" : null,
    };

    // 8. Document Verification
    let stage8Status: TimelineStageItem["status"] = "upcoming";
    if (verifiedCount >= 4 || isHired) {
      stage8Status = "completed";
    } else if (isOfferAccepted) {
      stage8Status = hasAllDocsUploaded ? "current" : "action_required";
    }
    const stage8: TimelineStageItem = {
      id: 8,
      name: "Document Verification",
      status: stage8Status,
      date: null,
      description: "Identity, educational background, and employment background checks.",
      pendingAction:
        stage8Status === "action_required"
          ? "Action Required · Upload required documents"
          : stage8Status === "current"
            ? "Under HR review"
            : null,
    };

    // 9. Onboarding
    let stage9Status: TimelineStageItem["status"] = "upcoming";
    if (onboardingComplete || isHired) {
      stage9Status = "completed";
    } else if (isOfferAccepted && (onboarding?.tasks?.length || 0) > 0) {
      stage9Status = "action_required";
    }
    const stage9: TimelineStageItem = {
      id: 9,
      name: "Onboarding Checklist",
      status: stage9Status,
      date: null,
      description: "Orientation, IT credentials, team introductions, and policies.",
      pendingAction:
        stage9Status === "action_required"
          ? `${completedTasks}/${totalTasks} tasks completed`
          : null,
    };

    // 10. Hiring Completed
    let stage10Status: TimelineStageItem["status"] = "upcoming";
    if (isHired) {
      stage10Status = "completed";
    }
    const stage10: TimelineStageItem = {
      id: 10,
      name: "Hiring Completed",
      status: stage10Status,
      date: formatDate(onboarding?.joining_date || track.last_status_change_at),
      description: "Official welcome to the organization. First day commencement.",
    };

    return [
      stage1,
      stage2,
      stage3,
      stage4,
      stage5,
      stage6,
      stage7,
      stage8,
      stage9,
      stage10,
    ];
  }, [track, offer, documents, onboarding]);

  // Loading state
  if (loading) return <LoadingSpinner size="lg" className="mt-20" />;

  // Unavailable state
  if (unavailable) {
    return (
      <div className="mx-auto max-w-2xl animate-fade-up py-12">
        <div className="flex flex-col items-center justify-center rounded-[8px] border border-gray-200 bg-white p-8 text-center shadow-xs">
          <AlertCircle className="h-10 w-10 text-amber-500 mb-3" />
          <p className="text-base font-semibold text-gray-900">Application Unavailable</p>
          <p className="mt-2 text-sm text-gray-600">{unavailable}</p>
          <Button
            variant="secondary"
            className="rounded-[6px] mt-5"
            onClick={() => navigate("/candidate/applications")}
          >
            Back to my applications
          </Button>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !track) {
    return (
      <div className="mx-auto max-w-2xl animate-fade-up py-12">
        <div className="flex flex-col items-center gap-3 rounded-[8px] border border-red-200 bg-red-50/90 p-8 text-center shadow-xs">
          <AlertCircle className="h-10 w-10 text-red-600" />
          <p className="text-base font-semibold text-red-800">Could not load this application</p>
          <p className="text-sm text-red-700">
            {error || "An unexpected error occurred while loading this application."}
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-2">
            <Button
              variant="secondary"
              className="rounded-[6px]"
              onClick={() => void loadData()}
            >
              Try again
            </Button>
            <Button
              variant="ghost"
              className="rounded-[6px]"
              onClick={() => navigate("/candidate/applications")}
            >
              Back to my applications
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const appStatus = (track.status || "").toLowerCase();
  const statusCfg = STATUS_BADGE_CONFIG[appStatus] || {
    label: track.status_label || track.status,
    bg: "bg-gray-100",
    text: "text-gray-800",
    border: "border-gray-200",
    dot: "bg-gray-500",
  };

  const appliedDate = formatDate(track.applied_at);
  const lastChangeDate = formatDate(track.last_status_change_at);
  const candidateInitials = (track.candidate_name || "Candidate")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Interviews list
  const interviewsList: CandidateApplicationInterviewView[] =
    track.interviews && track.interviews.length > 0
      ? track.interviews
      : track.interview
        ? [track.interview]
        : [];

  const activeInterview = interviewsList.find((i) => i.status === "scheduled" || i.status === "in_progress");

  return (
    <div className="animate-fade-up space-y-6 pb-16">
      {/* ─────────────────────────────────────────────────────────────
          TOP BAR & NAVIGATION
      ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200/80 pb-3">
        <Link
          to="/candidate/applications"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to My Applications
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="rounded-[6px] text-xs text-gray-600 gap-1.5"
            onClick={() => void loadData(true)}
            isLoading={refreshing}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="rounded-[6px] text-xs gap-1.5"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" /> Print Summary
          </Button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          PART 2: APPLICATION HEADER
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          {/* Candidate & Job Identity */}
          <div className="flex items-start gap-4">
            {track.candidate_avatar_url ? (
              <img
                src={track.candidate_avatar_url}
                alt={track.candidate_name || "Candidate"}
                className="h-16 w-16 rounded-full border-2 border-indigo-200 object-cover shadow-xs"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 text-lg font-bold text-white shadow-xs">
                {candidateInitials}
              </div>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {track.candidate_name || "Candidate Application"}
                </span>
                {track.candidate_email && (
                  <span className="text-xs text-gray-400">· {track.candidate_email}</span>
                )}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-gray-900">
                {track.job_title || "Position Not Specified"}
              </h1>
              <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-gray-600">
                <span className="inline-flex items-center gap-1 font-medium text-gray-800">
                  <Building2 className="h-3.5 w-3.5 text-gray-400" />
                  {track.company || "Hiring Company"}
                </span>
                {track.department && (
                  <span className="inline-flex items-center gap-1">
                    <span className="text-gray-300">•</span>
                    <span>{track.department}</span>
                  </span>
                )}
                {track.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-gray-400" />
                    <span>{track.location}</span>
                  </span>
                )}
                {track.employment_type && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5 text-gray-400" />
                    <span className="capitalize">{track.employment_type.replace("_", " ")}</span>
                  </span>
                )}
              </div>
              <p className="pt-1 text-[11px] text-gray-400">
                {appliedDate ? `Submitted ${appliedDate}` : "Application date unavailable"}
                {lastChangeDate ? ` · Last activity ${lastChangeDate}` : ""}
              </p>
            </div>
          </div>

          {/* Status Badge & Actions */}
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-2xs ${statusCfg.bg} ${statusCfg.text} ${statusCfg.border}`}
            >
              <span className={`h-2 w-2 rounded-full ${statusCfg.dot}`} />
              <span>{statusCfg.label}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="rounded-[6px] text-xs gap-1"
                onClick={() => navigate(`/candidate/jobs/${track.job_id}`)}
              >
                <ExternalLink className="h-3 w-3" /> Job Details
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-[6px] text-xs gap-1 text-gray-600"
                onClick={() => navigate("/candidate/resumes")}
              >
                <FileText className="h-3 w-3" /> My Resumes
              </Button>
              {track.can_withdraw && (
                <Button
                  variant="danger"
                  size="sm"
                  className="rounded-[6px] text-xs"
                  isLoading={withdrawing}
                  onClick={() => void handleWithdraw()}
                >
                  Withdraw
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          PART 3: INTELLIGENT APPLICATION STATUS OVERVIEW
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-white to-blue-50/40 dark:bg-[#0D1B33] dark:from-[#0D1B33] dark:via-[#0D1B33] dark:to-[#0D1B33] dark:border-[#203858] p-5 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-300">
                Application Status Overview
              </h2>
            </div>
            <p className="text-base font-semibold text-gray-900 dark:text-white">
              {appStatus === "hired" && "Congratulations! You are officially hired."}
              {appStatus === "offer_accepted" && "Offer accepted. Document verification and onboarding in progress."}
              {appStatus === "offer_sent" && "Your official employment offer letter is ready for review."}
              {appStatus === "selected" && "You have been selected! An official offer letter is being generated."}
              {appStatus === "hr_interview" && "HR values and culture interview phase in progress."}
              {appStatus === "interview_scheduled" && "Your upcoming interview has been scheduled."}
              {appStatus === "recruiter_interview" && "Technical recruiter assessment interview in progress."}
              {appStatus === "shortlisted" && "Your profile has been shortlisted for upcoming rounds."}
              {appStatus === "under_review" && "Your application is currently under review by our hiring team."}
              {appStatus === "applied" && "Your application has been received and queued for screening."}
              {appStatus === "rejected" && "This application has been closed by the recruitment committee."}
            </p>
            <p className="text-xs text-gray-600 dark:text-[#A9B9D0]">
              {track.decision?.candidate_message ||
                "Our automated tracking synchronizes directly with the recruitment committee pipeline."}
            </p>
          </div>

          {/* Action Required Callout */}
          {appStatus === "offer_sent" && (
            <div className="flex items-center gap-2 rounded-[8px] border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 shadow-2xs">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>Action Required: Please review & respond to your offer</span>
            </div>
          )}
          {appStatus === "offer_accepted" && documents.length < 4 && (
            <div className="flex items-center gap-2 rounded-[8px] border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800 shadow-2xs">
              <Upload className="h-4 w-4 text-blue-600 shrink-0" />
              <span>Action Required: Upload verification documents below</span>
            </div>
          )}
          {activeInterview?.can_join && (
            <div className="flex items-center gap-2 rounded-[8px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
              <span>Interview room is open now · Ready to attend</span>
            </div>
          )}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          PART 4: 10-STAGE RECRUITMENT & ONBOARDING TIMELINE
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <h2 className="text-base font-bold text-gray-900">Recruitment & Onboarding Journey</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Live progression tracking across all 10 milestones of your hiring process.
            </p>
          </div>
          <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-full px-3 py-1">
            {timelineStages.filter((s) => s.status === "completed").length} of 10 Completed
          </span>
        </div>

        {/* Desktop Step Flow */}
        <div className="relative">
          <div className="hidden lg:grid grid-cols-10 gap-2 mb-8">
            {timelineStages.map((stage) => {
              const isCompleted = stage.status === "completed";
              const isCurrent = stage.status === "current";
              const isAction = stage.status === "action_required";
              const isRejected = stage.status === "rejected";

              return (
                <div key={stage.id} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition-all shadow-2xs ${
                      isCompleted
                        ? "bg-emerald-600 text-white"
                        : isAction
                          ? "bg-amber-500 text-white animate-pulse"
                          : isCurrent
                            ? "bg-indigo-600 text-white ring-4 ring-indigo-100"
                            : isRejected
                              ? "bg-rose-500 text-white"
                              : "bg-gray-100 text-gray-400 border border-gray-200"
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="h-4 w-4" />
                    ) : isRejected ? (
                      <X className="h-4 w-4" />
                    ) : (
                      stage.id
                    )}
                  </div>
                  <p
                    className={`mt-2 text-[11px] font-semibold leading-tight line-clamp-2 ${
                      isCompleted || isCurrent || isAction ? "text-gray-900" : "text-gray-400"
                    }`}
                  >
                    {stage.name}
                  </p>
                  {stage.date && (
                    <span className="text-[10px] text-gray-400 mt-0.5">{stage.date}</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Detailed Stage List */}
          <div className="space-y-3">
            {timelineStages.map((stage) => {
              const isCompleted = stage.status === "completed";
              const isCurrent = stage.status === "current";
              const isAction = stage.status === "action_required";
              const isRejected = stage.status === "rejected";

              return (
                <div
                  key={stage.id}
                  className={`flex items-start justify-between gap-4 rounded-[8px] border p-3.5 transition-colors ${
                    isAction
                      ? "border-amber-300 bg-amber-50/50"
                      : isCurrent
                        ? "border-indigo-300 bg-indigo-50/40"
                        : isCompleted
                          ? "border-gray-200 bg-white"
                          : isRejected
                            ? "border-rose-200 bg-rose-50/30"
                            : "border-gray-100 bg-gray-50/50 opacity-70"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shrink-0 ${
                        isCompleted
                          ? "bg-emerald-100 text-emerald-700"
                          : isAction
                            ? "bg-amber-100 text-amber-700"
                            : isCurrent
                              ? "bg-indigo-100 text-indigo-700"
                              : isRejected
                                ? "bg-rose-100 text-rose-700"
                                : "bg-gray-200 text-gray-500"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : isRejected ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        stage.id
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">
                          {stage.id}. {stage.name}
                        </span>
                        {isAction && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Action Needed
                          </span>
                        )}
                        {isCurrent && (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            Current Stage
                          </span>
                        )}
                        {isCompleted && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Completed
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-600 mt-0.5">{stage.description}</p>
                      {stage.pendingAction && (
                        <p className="text-xs font-semibold text-indigo-600 mt-1">
                          👉 {stage.pendingAction}
                        </p>
                      )}
                    </div>
                  </div>
                  {stage.date && (
                    <span className="text-xs font-medium text-gray-500 whitespace-nowrap">
                      {stage.date}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          PART 5: DYNAMIC "WHAT'S NEXT?" SECTION
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900">
            What Happens Next?
          </h2>
        </div>

        {appStatus === "hired" && (
          <div className="rounded-[8px] border border-emerald-200 bg-emerald-50/70 p-4">
            <h3 className="text-sm font-bold text-emerald-900">Welcome aboard to {track.company}!</h3>
            <p className="text-xs text-emerald-800 mt-1">
              Your recruitment and onboarding process is officially complete. Please review your
              onboarding checklist below and check your inbox for day-one calendar invites.
            </p>
          </div>
        )}

        {appStatus === "offer_accepted" && (
          <div className="rounded-[8px] border border-blue-200 bg-blue-50/70 p-4">
            <h3 className="text-sm font-bold text-blue-900">Next Step: Pre-Employment Verification</h3>
            <p className="text-xs text-blue-800 mt-1">
              Thank you for accepting our offer! Our HR compliance team requires you to upload
              proof of identification, address, and credentials in the Document Verification Center
              below.
            </p>
          </div>
        )}

        {appStatus === "offer_sent" && (
          <div className="rounded-[8px] border border-amber-200 bg-amber-50/80 p-4">
            <h3 className="text-sm font-bold text-amber-900">Next Step: Review Formal Offer Letter</h3>
            <p className="text-xs text-amber-800 mt-1">
              Congratulations! Your official job offer is waiting for your review. Please inspect
              the compensation structure, joining date, and employment terms, then accept or decline
              the offer.
            </p>
          </div>
        )}

        {appStatus === "selected" && (
          <div className="rounded-[8px] border border-indigo-200 bg-indigo-50/70 p-4">
            <h3 className="text-sm font-bold text-indigo-900">Next Step: Offer Letter Generation</h3>
            <p className="text-xs text-indigo-800 mt-1">
              You have been selected! Our HR team is finalizing your formal offer package and
              compensation details. You will receive an alert once your offer letter is published.
            </p>
          </div>
        )}

        {(appStatus === "interview_scheduled" ||
          appStatus === "recruiter_interview" ||
          appStatus === "hr_interview") && (
          <div className="rounded-[8px] border border-purple-200 bg-purple-50/70 p-4">
            <h3 className="text-sm font-bold text-purple-900">Next Step: Attend Your Video Interview</h3>
            <p className="text-xs text-purple-800 mt-1">
              Your interview is scheduled. Please ensure a stable internet connection and test your
              audio/video devices. The interview room panel below activates when the session is ready.
            </p>
          </div>
        )}

        {(appStatus === "applied" || appStatus === "under_review" || appStatus === "shortlisted") && (
          <div className="rounded-[8px] border border-gray-200 bg-gray-50 p-4">
            <h3 className="text-sm font-bold text-gray-900">Next Step: Profile Screening & Shortlisting</h3>
            <p className="text-xs text-gray-700 mt-1">
              Our recruitment team and AI matching engine are reviewing your resume and credentials
              against the role requirements. We will notify you via email when an interview is
              scheduled.
            </p>
          </div>
        )}

        {appStatus === "rejected" && (
          <div className="rounded-[8px] border border-gray-200 bg-gray-50 p-4">
            <h3 className="text-sm font-bold text-gray-900">Application Closed</h3>
            <p className="text-xs text-gray-600 mt-1">
              Thank you for taking the time to interview with us. While this role has been closed,
              we encourage you to explore tailored learning pathways and other roles on the platform.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="rounded-[6px] mt-3 text-xs"
              onClick={() => navigate("/candidate/skill2job")}
            >
              Explore Skill2Job Pathways
            </Button>
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────
          PART 6: OFFER LETTER & EMPLOYMENT DETAILS SECTION
      ───────────────────────────────────────────────────────────── */}
      {(offer ||
        appStatus === "selected" ||
        appStatus === "offer_sent" ||
        appStatus === "offer_accepted" ||
        appStatus === "hired") && (
        <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold text-gray-900">
                  Employment Offer & Compensation
                </h2>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Official terms of employment and compensation details.
              </p>
            </div>
            {offer && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                  offer.status === "accepted"
                    ? "bg-emerald-100 text-emerald-800"
                    : offer.status === "declined"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800"
                }`}
              >
                Offer {offer.status}
              </span>
            )}
          </div>

          {offer ? (
            <div className="mt-5 space-y-6">
              {/* Compensation Breakdown Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-[8px] border border-emerald-100 bg-emerald-50/40 p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                    Total Annual CTC
                  </span>
                  <p className="text-xl font-bold text-emerald-950 mt-1">
                    {offer.currency || "INR"} {Number(offer.offered_salary || 0).toLocaleString()}
                  </p>
                  <span className="text-[10px] text-emerald-700">Gross annual compensation</span>
                </div>

                <div className="rounded-[8px] border border-gray-100 bg-gray-50/60 p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                    Designation
                  </span>
                  <p className="text-sm font-bold text-gray-900 mt-1">
                    {offer.designation || track.job_title}
                  </p>
                  <span className="text-[10px] text-gray-500">{offer.department || "Engineering"}</span>
                </div>

                <div className="rounded-[8px] border border-gray-100 bg-gray-50/60 p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                    Joining Date
                  </span>
                  <p className="text-sm font-bold text-gray-900 mt-1">
                    {formatDate(offer.joining_date) || "To be confirmed"}
                  </p>
                  <span className="text-[10px] text-gray-500">
                    {offer.work_location || track.location}
                  </span>
                </div>

                <div className="rounded-[8px] border border-gray-100 bg-gray-50/60 p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                    Offer Reference
                  </span>
                  <p className="text-xs font-mono font-bold text-gray-800 mt-1">
                    {offer.offer_reference_no || `OFF-${offer.id.slice(0, 8).toUpperCase()}`}
                  </p>
                  <span className="text-[10px] text-gray-500">
                    Sent: {formatDate(offer.sent_at) || "Recently"}
                  </span>
                </div>
              </div>

              {/* Offer Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border rounded-[8px] p-4 bg-slate-50/40">
                <div className="space-y-2">
                  <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                    <span className="text-gray-500">Employment Type</span>
                    <span className="font-semibold text-gray-900 capitalize">
                      {(offer.employment_type || track.employment_type).replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                    <span className="text-gray-500">Work Location</span>
                    <span className="font-semibold text-gray-900">
                      {offer.work_location || track.location}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                    <span className="text-gray-500">Reporting Manager</span>
                    <span className="font-semibold text-gray-900">
                      {offer.reporting_manager || "Engineering Lead"}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                    <span className="text-gray-500">Offer Expiry</span>
                    <span className="font-semibold text-gray-900">
                      {formatDate(offer.offer_expiry_date) || "14 days from issue"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                    <span className="text-gray-500">Probation Period</span>
                    <span className="font-semibold text-gray-900">
                      {offer.probation_period_months ? `${offer.probation_period_months} Months` : "3 Months"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                    <span className="text-gray-500">Response Recorded</span>
                    <span className="font-semibold text-gray-900">
                      {formatDate(offer.responded_at) || "Pending candidate response"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Offer Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-[6px] text-xs gap-1.5"
                  onClick={() => setViewingOfferModal(offer)}
                >
                  <Eye className="h-3.5 w-3.5" /> Preview Offer Letter
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-[6px] text-xs gap-1.5"
                  isLoading={downloadingPdf}
                  onClick={() => void handleDownloadOfferPdf(offer.id)}
                >
                  <Download className="h-3.5 w-3.5" /> Download Official PDF
                </Button>

                {offer.status === "sent" && (
                  <div className="ml-auto flex items-center gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      className="rounded-[6px] text-xs"
                      onClick={() => setShowDeclineOfferModal(true)}
                    >
                      Decline Offer
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="rounded-[6px] text-xs bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => setShowAcceptOfferModal(true)}
                    >
                      Accept Offer
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-[8px] bg-gray-50 p-6 text-center">
              <Clock className="h-8 w-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-800">Offer Letter Under Preparation</p>
              <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                Congratulations on reaching the final stage! Our HR department is currently preparing
                your formal compensation letter. It will appear here shortly.
              </p>
            </div>
          )}
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          PART 7: DOCUMENT VERIFICATION CENTER
      ───────────────────────────────────────────────────────────── */}
      {(offer?.status === "accepted" ||
        appStatus === "offer_accepted" ||
        appStatus === "hired" ||
        documents.length > 0) && (
        <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-gray-900">Document Verification Center</h2>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Required pre-employment compliance and background verification records.
              </p>
            </div>
            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-full px-3 py-1">
              {documents.filter((d) => d.status === "verified").length} of{" "}
              {REQUIRED_DOC_TYPES.length} Verified
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {REQUIRED_DOC_TYPES.map((req) => {
              const uploaded = documents.find((d) => d.document_type === req.type);
              const isVerified = uploaded?.status === "verified";
              const isSubmitted = uploaded?.status === "submitted";
              const isRejected = uploaded?.status === "rejected";
              const isResubmission = uploaded?.status === "resubmission_required";

              return (
                <div
                  key={req.type}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[8px] border border-gray-200 p-4 transition-colors hover:border-gray-300"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg ${
                        isVerified
                          ? "bg-emerald-100 text-emerald-700"
                          : isSubmitted
                            ? "bg-blue-100 text-blue-700"
                            : isRejected || isResubmission
                              ? "bg-rose-100 text-rose-700"
                              : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      {isVerified ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : isSubmitted ? (
                        <Clock className="h-5 w-5" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">{req.title}</span>
                        <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded px-1.5 py-0.5">
                          Required
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{req.description}</p>
                      {uploaded?.file_name && (
                        <p className="text-[11px] font-mono text-gray-600 mt-1">
                          File: {uploaded.file_name} · Uploaded{" "}
                          {formatDate(uploaded.submitted_at || uploaded.created_at)}
                        </p>
                      )}
                      {uploaded?.hr_remarks && (
                        <p className="text-xs font-medium text-rose-600 mt-1 bg-rose-50 border border-rose-100 rounded p-1.5">
                          HR Remark: {uploaded.hr_remarks}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center">
                    {isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                        <Check className="h-3 w-3" /> Verified
                      </span>
                    ) : isSubmitted ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-bold text-blue-700">
                        <Clock className="h-3 w-3" /> Under Review
                      </span>
                    ) : isRejected || isResubmission ? (
                      <Button
                        variant="danger"
                        size="sm"
                        className="rounded-[6px] text-xs gap-1"
                        onClick={() => setUploadDocType(req.type)}
                      >
                        <Upload className="h-3 w-3" /> Resubmit
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="rounded-[6px] text-xs gap-1"
                        onClick={() => setUploadDocType(req.type)}
                      >
                        <Upload className="h-3 w-3" /> Upload Document
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          PART 8: ONBOARDING CHECKLIST
      ───────────────────────────────────────────────────────────── */}
      {(onboarding || appStatus === "offer_accepted" || appStatus === "hired") && (
        <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-gray-900">Candidate Onboarding Checklist</h2>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Complete your day-one orientation, IT setup, and policy acknowledgments.
              </p>
            </div>
            {onboarding?.employee_id && (
              <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-2.5 py-1">
                Employee ID: {onboarding.employee_id}
              </span>
            )}
          </div>

          {/* Progress bar */}
          {onboarding?.tasks && onboarding.tasks.length > 0 && (
            <div className="mt-4">
              {(() => {
                const total = onboarding.tasks.length;
                const completed = onboarding.tasks.filter((t) => t.is_completed).length;
                const pct = Math.round((completed / total) * 100);
                return (
                  <div>
                    <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1.5">
                      <span>Onboarding Completion</span>
                      <span>
                        {completed} of {total} Tasks ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Tasks List */}
          <div className="mt-5 space-y-3">
            {onboarding?.tasks && onboarding.tasks.length > 0 ? (
              onboarding.tasks.map((task) => (
                <div
                  key={task.id}
                  onClick={() => void handleToggleOnboardingTask(task.id)}
                  className={`flex cursor-pointer items-start justify-between gap-4 rounded-[8px] border p-3.5 transition-all ${
                    task.is_completed
                      ? "border-emerald-200 bg-emerald-50/30"
                      : "border-gray-200 bg-white hover:border-indigo-300"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      className="mt-0.5 text-gray-400 hover:text-indigo-600"
                      aria-label={task.is_completed ? "Completed" : "Mark as completed"}
                    >
                      {task.is_completed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Square className="h-5 w-5" />
                      )}
                    </button>
                    <div>
                      <p
                        className={`text-xs font-bold ${
                          task.is_completed ? "text-gray-500 line-through" : "text-gray-900"
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="text-xs text-gray-500 mt-0.5">{task.description}</p>
                      )}
                      {task.deadline && (
                        <span className="text-[10px] text-gray-400 mt-1 inline-block">
                          Due: {formatDate(task.deadline)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      task.is_completed
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {task.is_completed ? "Done" : "Pending"}
                  </span>
                </div>
              ))
            ) : (
              <div className="rounded-[8px] bg-gray-50 p-5 text-center text-xs text-gray-500">
                Onboarding checklist tasks will be assigned upon offer acceptance.
              </div>
            )}
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          PART 9: COMPACT INTERVIEW HISTORY & ATTENDANCE
      ───────────────────────────────────────────────────────────── */}
      {interviewsList.length > 0 && (
        <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-gray-900">Interview Sessions & History</h2>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Scheduled and completed conversation rounds with the hiring team.
              </p>
            </div>
            <span className="text-xs text-gray-400 font-medium">
              Confidential · Recruiter notes not disclosed
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {interviewsList.map((intv, idx) => {
              const isScheduled = intv.status === "scheduled" || intv.status === "in_progress";
              const isCompleted = intv.has_completed || intv.status === "completed";
              const roundTitle =
                intv.stage === "hr_interview"
                  ? "HR Culture & Values Round"
                  : intv.stage === "recruiter_interview"
                    ? "Technical Recruiter Assessment"
                    : idx === 0
                      ? "Technical Assessment Round"
                      : "HR Executive Round";

              return (
                <div
                  key={intv.interview_id || idx}
                  className="rounded-[8px] border border-gray-200 p-4 space-y-3 bg-gray-50/30"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-gray-900">{roundTitle}</h3>
                      <p className="text-[11px] text-gray-500">
                        Interviewer: {intv.interviewer_name || "Assigned Hiring Specialist"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        isCompleted
                          ? "bg-emerald-100 text-emerald-800"
                          : isScheduled
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {isCompleted ? "Completed" : isScheduled ? "Scheduled" : intv.status || "Planned"}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-xs border-y border-gray-200/60 py-2">
                    <div>
                      <dt className="text-[10px] text-gray-400">Date & Time</dt>
                      <dd className="font-semibold text-gray-800">
                        {formatDate(isCompleted ? intv.completed_at : intv.scheduled_at) ||
                          "Pending schedule"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-gray-400">Duration</dt>
                      <dd className="font-semibold text-gray-800">
                        {intv.duration_minutes ? `${intv.duration_minutes} Minutes` : "45 Minutes"}
                      </dd>
                    </div>
                  </dl>

                  {/* Active video room entrance ONLY when scheduled/in_progress */}
                  {isScheduled && intv.interview_id ? (
                    <div className="pt-2">
                      <InterviewRoomPanel
                        interviewId={intv.interview_id}
                        className="rounded-[8px] border-slate-200"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-500 italic">
                      {isCompleted
                        ? "Interview successfully completed. Feedback recorded."
                        : intv.message || "Interview scheduling details will be updated here."}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Assessment assigned to application (if any) */}
      <CandidateApplicationAssessmentCard applicationId={track.application_id} />

      {/* ─────────────────────────────────────────────────────────────
          PART 10: CHRONOLOGICAL ACTIVITY FEED
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
          <Clock className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-bold text-gray-900">Application Activity Log</h2>
        </div>

        {track.timeline.length === 0 && postHiringTimeline.length === 0 ? (
          <p className="text-xs text-gray-500">No events recorded yet.</p>
        ) : (
          <ol className="relative border-l-2 border-indigo-200 ml-3 space-y-4">
            {track.timeline.map((event, index) => {
              const occurred = formatDate(event.occurred_at);
              return (
                <li key={`${event.status}-${index}`} className="ml-4">
                  <span
                    className={`absolute -left-[5px] mt-1.5 h-2 w-2 rounded-full ring-2 ring-white ${
                      event.is_current ? "bg-indigo-600 animate-pulse" : "bg-gray-300"
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-gray-900">{event.status_label}</p>
                    {event.is_current && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.2 text-[10px] font-semibold text-indigo-700">
                        Current
                      </span>
                    )}
                    {occurred && <span className="text-[11px] text-gray-400">· {occurred}</span>}
                  </div>
                  {event.message && (
                    <p className="text-xs text-gray-600 mt-0.5">{event.message}</p>
                  )}
                </li>
              );
            })}

            {postHiringTimeline.map((pEvent, pIdx) => {
              const occurred = formatDate(pEvent.timestamp);
              return (
                <li key={`post-hiring-${pIdx}`} className="ml-4">
                  <span className="absolute -left-[5px] mt-1.5 h-2 w-2 rounded-full ring-2 ring-white bg-emerald-500" />
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-gray-900">{pEvent.title}</p>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.2 text-[10px] font-semibold text-emerald-700">
                      Post-Hiring
                    </span>
                    {occurred && <span className="text-[11px] text-gray-400">· {occurred}</span>}
                  </div>
                  {pEvent.description && (
                    <p className="text-xs text-gray-600 mt-0.5">{pEvent.description}</p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────
          PART 11: RESUME & JOB PROFILE MATCH SECTION
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-gray-900">Profile & Skill Match Insights</h2>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Explainable AI analysis of your resume alignment with this role.
            </p>
          </div>
          {explanation?.score?.overall_score && (
            <div className="flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1">
              <span className="text-xs font-bold text-emerald-800">
                Match Score: {Math.round(explanation.score.overall_score)}%
              </span>
            </div>
          )}
        </div>

        <div className="mt-5 space-y-4">
          {explanation ? (
            <>
              {/* Matched skills */}
              {explanation.matched_skills && explanation.matched_skills.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">
                    ✓ Strong Matching Qualifications
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {explanation.matched_skills.map((skill, i) => (
                      <span
                        key={i}
                        className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-800"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing skills / growth areas */}
              {explanation.areas_with_limited_evidence &&
                explanation.areas_with_limited_evidence.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-2">
                      ⚡ Growth Opportunities & Missing Skills
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {explanation.areas_with_limited_evidence.map((skill, i) => (
                        <span
                          key={i}
                          className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-medium text-amber-800"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              {/* Explainability notice */}
              <p className="text-xs text-gray-500 bg-gray-50 rounded p-2.5">
                {explanation.screening_notice ||
                  "Profile matching is automated decision support. It never changes your application status or decides an outcome."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-[6px] text-xs gap-1.5"
                  onClick={() =>
                    navigate(`/candidate/applications/${track.application_id}/explanation`)
                  }
                >
                  <Eye className="h-3.5 w-3.5" /> View Detailed Match Analysis
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-[6px] text-xs gap-1.5 text-indigo-600"
                  onClick={() => navigate("/candidate/skill2job")}
                >
                  Explore Skill2Job Pathways &rarr;
                </Button>
              </div>
            </>
          ) : (
            <div className="text-center py-4">
              <p className="text-xs text-gray-500">
                Detailed profile match explanation is being processed by the AI copilot engine.
              </p>
              {track.has_match_explanation && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-[6px] mt-3 text-xs"
                  onClick={() =>
                    navigate(`/candidate/applications/${track.application_id}/explanation`)
                  }
                >
                  View Match Analysis
                </Button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          PART 12: COLLAPSIBLE TECHNICAL DETAILS SECTION
      ───────────────────────────────────────────────────────────── */}
      <section className="rounded-[10px] border border-slate-200 bg-white overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setTechDetailsOpen((v) => !v)}
          className="flex w-full items-center justify-between p-4 bg-slate-50/60 hover:bg-slate-100/60 transition-colors text-left"
        >
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
              Technical Details & Identifiers
            </span>
            <span className="text-[11px] text-gray-400">
              (Application, Job, Candidate, & Offer IDs)
            </span>
          </div>
          {techDetailsOpen ? (
            <ChevronUp className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-gray-500" />
          )}
        </button>

        {techDetailsOpen && (
          <div className="p-5 border-t border-gray-100 bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs font-mono">
            <div className="rounded border border-gray-100 bg-gray-50/60 p-3">
              <span className="text-[10px] uppercase font-sans font-semibold text-gray-500">
                Application ID
              </span>
              <div className="flex items-center justify-between mt-1">
                <span className="truncate pr-2 text-gray-800">{track.application_id}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard("app", track.application_id)}
                  className="text-gray-400 hover:text-indigo-600"
                  title="Copy"
                >
                  {copiedKey === "app" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="rounded border border-gray-100 bg-gray-50/60 p-3">
              <span className="text-[10px] uppercase font-sans font-semibold text-gray-500">
                Job ID
              </span>
              <div className="flex items-center justify-between mt-1">
                <span className="truncate pr-2 text-gray-800">{track.job_id}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard("job", track.job_id)}
                  className="text-gray-400 hover:text-indigo-600"
                  title="Copy"
                >
                  {copiedKey === "job" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {offer?.id && (
              <div className="rounded border border-gray-100 bg-gray-50/60 p-3">
                <span className="text-[10px] uppercase font-sans font-semibold text-gray-500">
                  Offer ID
                </span>
                <div className="flex items-center justify-between mt-1">
                  <span className="truncate pr-2 text-gray-800">{offer.id}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard("offer", offer.id)}
                    className="text-gray-400 hover:text-indigo-600"
                    title="Copy"
                  >
                    {copiedKey === "offer" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {interviewsList.map((iv, idx) =>
              iv.interview_id ? (
                <div key={idx} className="rounded border border-gray-100 bg-gray-50/60 p-3">
                  <span className="text-[10px] uppercase font-sans font-semibold text-gray-500">
                    Interview ID ({idx + 1})
                  </span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="truncate pr-2 text-gray-800">{iv.interview_id}</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(`intv-${idx}`, iv.interview_id!)}
                      className="text-gray-400 hover:text-indigo-600"
                      title="Copy"
                    >
                      {copiedKey === `intv-${idx}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ) : null,
            )}
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────
          MODALS
      ───────────────────────────────────────────────────────────── */}

      {/* 1. Preview Offer Letter Modal */}
      {viewingOfferModal && (
        <OfferLetterModal
          offer={viewingOfferModal}
          onClose={() => setViewingOfferModal(null)}
          onOfferUpdated={() => void loadData(true)}
        />
      )}

      {/* 2. Accept Offer Confirmation Modal */}
      {showAcceptOfferModal && offer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-[10px] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">Confirm Offer Acceptance</h3>
              <button
                type="button"
                onClick={() => setShowAcceptOfferModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600">
              You are accepting the official offer for{" "}
              <strong>{offer.designation || track.job_title}</strong> at{" "}
              <strong>{track.company}</strong> with an annual CTC of{" "}
              <strong>
                {offer.currency || "INR"} {Number(offer.offered_salary || 0).toLocaleString()}
              </strong>
              .
            </p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">
                Candidate Note to Hiring Team (Optional)
              </label>
              <textarea
                value={acceptNotes}
                onChange={(e) => setAcceptNotes(e.target.value)}
                placeholder="Excited to join the team! Looking forward to starting on my joining date."
                className="w-full rounded-[6px] border border-gray-300 p-2 text-xs focus:border-indigo-500 focus:outline-none"
                rows={3}
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-gray-700 cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={acceptConfirmed}
                onChange={(e) => setAcceptConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                I have read and agree to all terms and conditions of this employment offer.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button
                variant="ghost"
                size="sm"
                className="rounded-[6px] text-xs"
                onClick={() => setShowAcceptOfferModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="rounded-[6px] text-xs bg-emerald-600 hover:bg-emerald-700"
                disabled={!acceptConfirmed}
                isLoading={actionInProgress}
                onClick={() => void handleRespondOffer("accept")}
              >
                Confirm & Accept Offer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Decline Offer Modal */}
      {showDeclineOfferModal && offer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-[10px] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">Decline Job Offer</h3>
              <button
                type="button"
                onClick={() => setShowDeclineOfferModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600">
              Please provide feedback regarding your decision to decline this offer.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Reason for Declining</label>
              <textarea
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Accepted another offer, compensation expectations, relocation reasons, etc."
                className="w-full rounded-[6px] border border-gray-300 p-2 text-xs focus:border-indigo-500 focus:outline-none"
                rows={3}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button
                variant="ghost"
                size="sm"
                className="rounded-[6px] text-xs"
                onClick={() => setShowDeclineOfferModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="rounded-[6px] text-xs"
                disabled={!declineReason.trim()}
                isLoading={actionInProgress}
                onClick={() => void handleRespondOffer("decline")}
              >
                Confirm Decline
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Upload Document Modal */}
      {uploadDocType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[10px] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">
                Upload Verification Document
              </h3>
              <button
                type="button"
                onClick={() => {
                  setUploadDocType(null);
                  setUploadFile(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-gray-700">Document Type</span>
              <p className="text-xs font-bold text-indigo-700 bg-indigo-50 rounded p-2 border border-indigo-100">
                {REQUIRED_DOC_TYPES.find((d) => d.type === uploadDocType)?.title || uploadDocType}
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Select File (PDF, PNG, JPG &le; 10MB)</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="w-full rounded-[6px] border border-gray-300 p-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button
                variant="ghost"
                size="sm"
                className="rounded-[6px] text-xs"
                onClick={() => {
                  setUploadDocType(null);
                  setUploadFile(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="rounded-[6px] text-xs"
                disabled={!uploadFile}
                isLoading={uploadingDoc}
                onClick={() => void handleUploadDocument()}
              >
                Upload File
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CandidateApplicationDetail;
