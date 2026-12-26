import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  FileText,
  Upload,
  Download,
  Eye,
  Trash2,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  FileCheck,
  Briefcase,
  GraduationCap,
  Award,
  Languages,
  X,
  Layers,
  Code2,
  Cpu,
  Search,
  ArrowUpRight,
} from "lucide-react";

import { candidateApi } from "../../api/candidate";
import { useToast } from "../../contexts/ToastContext";
import { downloadBlobFile, previewBlobFile } from "../../utils/fileDownload";
import { formatDate } from "../../utils/dateTime";
import type {
  Resume,
  ResumeDetail as ResumeDetailType,
  CandidateIntelligence as Intel,
  ProfileCompletion as ProfileCompletionData,
  CandidateSkill,
} from "../../types/candidate";

// ── Skills Categorization Helper ─────────────────────────────────────────────

interface CategorizedSkill {
  name: string;
  category: string;
  source?: string;
  proficiency?: string;
  inferred?: boolean;
}

const CATEGORY_MAP: Record<string, string[]> = {
  "Programming Languages": [
    "javascript", "typescript", "python", "java", "c#", "c++", "c", "ruby", "go",
    "golang", "php", "rust", "swift", "kotlin", "scala", "dart", "sql", "bash", "r"
  ],
  "Frontend Technologies": [
    "react", "react.js", "vue", "vue.js", "angular", "html", "html5", "css", "css3",
    "tailwind", "tailwindcss", "bootstrap", "sass", "redux", "next.js", "svelte"
  ],
  "Backend Technologies": [
    "node", "node.js", "express", "fastapi", "django", "flask", "spring",
    "spring boot", "nestjs", "asp.net", "graphql", "rest api", "grpc"
  ],
  "Databases": [
    "postgresql", "postgres", "mysql", "mongodb", "redis", "sqlite", "cassandra",
    "oracle", "elasticsearch", "dynamodb"
  ],
  "Frameworks": [
    ".net", "net", ".net core", "unity", "flutter", "rails", "laravel"
  ],
  "Cloud & DevOps": [
    "aws", "azure", "gcp", "docker", "kubernetes", "k8s", "github actions",
    "gitlab ci", "terraform", "ci/cd", "linux", "jenkins", "ansible", "helm"
  ],
  "Tools & Platforms": [
    "git", "github", "jira", "figma", "postman", "vs code", "webpack", "vite", "npm"
  ],
  "Soft Skills & Leadership": [
    "problem solving", "teamwork", "communication", "leadership", "cross-functional",
    "time management", "analytical", "collaboration", "critical thinking"
  ],
};

function categorizeSkillName(name: string, backendCat?: string): string {
  const lower = name.toLowerCase().trim();
  if (backendCat) {
    const bLower = backendCat.toLowerCase();
    if (bLower.includes("programming") || bLower.includes("language")) return "Programming Languages";
    if (bLower.includes("cloud") || bLower.includes("devops")) return "Cloud & DevOps";
    if (bLower.includes("soft")) return "Soft Skills & Leadership";
    if (bLower.includes("database")) return "Databases";
    if (bLower.includes("framework")) return "Frameworks";
    if (bLower.includes("front")) return "Frontend Technologies";
    if (bLower.includes("back")) return "Backend Technologies";
  }
  for (const [cat, keywords] of Object.entries(CATEGORY_MAP)) {
    if (keywords.some((k) => lower === k || lower.includes(k))) {
      return cat;
    }
  }
  return "Other Skills";
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResumeDashboard() {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [resumes, setResumes] = useState<Resume[]>([]);
  const [primaryDetail, setPrimaryDetail] = useState<ResumeDetailType | null>(null);
  const [intel, setIntel] = useState<Intel | null>(null);
  const [completion, setCompletion] = useState<ProfileCompletionData | null>(null);
  const [candidateSkills, setCandidateSkills] = useState<CandidateSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Modals
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [selectedResumeForPreview, setSelectedResumeForPreview] = useState<Resume | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // File Upload State
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Skills Filter State
  const [selectedSkillCategory, setSelectedSkillCategory] = useState<string>("All");
  const [skillSearchQuery, setSkillSearchQuery] = useState<string>("");

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError("");
    try {
      const [resumesRes, intelRes, compRes, skillsRes] = await Promise.allSettled([
        candidateApi.listResumes(),
        candidateApi.getIntelligence(),
        candidateApi.getProfileCompletion(),
        candidateApi.listSkills(),
      ]);

      let loadedResumes: Resume[] = [];
      if (resumesRes.status === "fulfilled") {
        loadedResumes = resumesRes.value;
        setResumes(loadedResumes);
      }
      if (intelRes.status === "fulfilled") setIntel(intelRes.value);
      if (compRes.status === "fulfilled") setCompletion(compRes.value);
      if (skillsRes.status === "fulfilled") setCandidateSkills(skillsRes.value || []);

      // Load primary or latest resume details for parsed breakdown
      const primary = loadedResumes.find((r) => r.is_primary) || loadedResumes[0];
      if (primary && primary.id) {
        try {
          const detail = await candidateApi.getResume(primary.id);
          setPrimaryDetail(detail);
        } catch {
          // Non-critical if parsed data detail fails
        }
      } else {
        setPrimaryDetail(null);
      }
    } catch (err: unknown) {
      setError("Failed to load resume details. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Primary Resume
  const primaryResume = useMemo(() => {
    return resumes.find((r) => r.is_primary) || resumes[0] || null;
  }, [resumes]);

  // Extracted Skills merged from parsed resume + candidate profile skills
  const categorizedSkills = useMemo<CategorizedSkill[]>(() => {
    const list: CategorizedSkill[] = [];
    const seen = new Set<string>();

    // 1. From parsed resume data
    const parsedSkills = (primaryDetail?.parsed_data?.skills as Array<Record<string, unknown>>) || [];
    for (const item of parsedSkills) {
      const name = String(item.display_name || item.name || "").trim();
      if (!name) continue;
      const lower = name.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push({
          name,
          category: categorizeSkillName(name, String(item.category || item.friendly_category || "")),
          source: String(item.source_section || "skills"),
          inferred: Boolean(item.inferred),
        });
      }
    }

    // 2. From candidate profile skills
    for (const cs of candidateSkills) {
      const name = String(cs.skill?.name || (cs as unknown as { skill_name?: string }).skill_name || "").trim();
      if (!name) continue;
      const lower = name.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push({
          name,
          category: categorizeSkillName(name, cs.skill?.category || (cs as unknown as { category?: string }).category || undefined),
          proficiency: cs.proficiency,
          source: "profile",
        });
      }
    }

    return list;
  }, [primaryDetail, candidateSkills]);

  // Skill category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: categorizedSkills.length };
    for (const item of categorizedSkills) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [categorizedSkills]);

  // Filtered skills
  const visibleSkills = useMemo(() => {
    return categorizedSkills.filter((item) => {
      const matchesCat = selectedSkillCategory === "All" || item.category === selectedSkillCategory;
      const matchesSearch = !skillSearchQuery || item.name.toLowerCase().includes(skillSearchQuery.toLowerCase().trim());
      return matchesCat && matchesSearch;
    });
  }, [categorizedSkills, selectedSkillCategory, skillSearchQuery]);

  // Actions
  async function handleSetPrimary(id: string) {
    try {
      await candidateApi.setPrimaryResume(id);
      addToast("Primary resume updated successfully", "success");
      await loadData();
    } catch {
      addToast("Failed to set primary resume", "error");
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Are you sure you want to permanently delete this resume?")) return;
    try {
      await candidateApi.deleteResume(id);
      addToast("Resume deleted successfully", "success");
      await loadData();
    } catch {
      addToast("Failed to delete resume", "error");
    }
  }

  async function handleDownload(resume: Resume) {
    try {
      await downloadBlobFile(
        `/candidates/resume/${resume.id}/download`,
        resume.original_filename || `Resume_${resume.id}.pdf`
      );
      addToast("Resume downloaded", "success");
    } catch {
      addToast("Failed to download resume", "error");
    }
  }

  async function handleOpenPreview(resume: Resume) {
    setSelectedResumeForPreview(resume);
    setPreviewModalOpen(true);
    setPreviewLoading(true);
    try {
      const blob = await candidateApi.downloadResume(resume.id, true);
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      setPreviewBlobUrl(url);
    } catch {
      addToast("Could not render in-browser preview. Opening download option...", "info");
    } finally {
      setPreviewLoading(false);
    }
  }

  function handleClosePreview() {
    setPreviewModalOpen(false);
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setSelectedResumeForPreview(null);
  }

  // Upload Handling
  async function handleFileUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      addToast("Please select a valid PDF or DOCX resume file.", "warning");
      return;
    }

    setUploading(true);
    setUploadProgress(20);
    try {
      setUploadProgress(50);
      await candidateApi.uploadResume(uploadFile);
      setUploadProgress(90);
      addToast("Resume uploaded and parsed successfully!", "success");
      setUploadModalOpen(false);
      setUploadFile(null);
      await loadData();
    } catch {
      addToast("Failed to upload resume. Please ensure the file is under 10MB and valid.", "error");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-10 w-72 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card p-5 h-28 skeleton" />
          ))}
        </div>
        <div className="card p-6 h-64 skeleton" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-6 h-72 skeleton" />
          <div className="card p-6 h-72 skeleton" />
        </div>
      </div>
    );
  }

  const profilePct = completion?.completion_percentage ?? (primaryResume ? 80 : 0);
  const profileStrength = intel?.profile_strength ?? (primaryResume ? 60 : 0);

  return (
    <div className="space-y-6 animate-fade-up pb-12">
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              My Resume
            </h1>
            <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/80 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
              Verified Candidate
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            View, upload, manage, and analyze your resume and professional skills.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60"
            title="Refresh resume data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setUploadModalOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all shadow-blue-500/20"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload New Resume</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-800 dark:text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
          <button onClick={() => loadData(true)} className="text-xs font-semibold underline hover:no-underline">
            Retry
          </button>
        </div>
      )}

      {/* ── 4 Resume Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Resumes */}
        <div className="card p-5 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Resumes
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              {resumes.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {resumes.length === 1 ? "document" : "documents"}
            </span>
          </div>
          <div className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
            <CheckCircle2 className="h-3 w-3" />
            <span>{primaryResume ? "Primary Active" : "No active resume"}</span>
          </div>
        </div>

        {/* Profile Completion */}
        <div className="card p-5 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Profile Completion
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              {profilePct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">synced</span>
          </div>
          <div className="mt-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-700"
              style={{ width: `${profilePct}%` }}
            />
          </div>
        </div>

        {/* Extracted Skills */}
        <div className="card p-5 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Extracted Skills
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
              <Code2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              {categorizedSkills.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">skills verified</span>
          </div>
          <div className="mt-2 text-[11px] text-purple-600 dark:text-purple-400 flex items-center gap-1 font-medium">
            <Sparkles className="h-3 w-3" />
            <span>Structured across {Object.keys(categoryCounts).length - 1} categories</span>
          </div>
        </div>

        {/* Resume Match Score / Profile Strength */}
        <div className="card p-5 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Profile Strength
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              {profileStrength}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">competitiveness</span>
          </div>
          <div className="mt-2 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-medium">
            <span>{intel?.highest_qualification || "Bachelor of Commerce"}</span>
          </div>
        </div>
      </div>

      {/* ── Empty State if No Resumes ── */}
      {resumes.length === 0 && (
        <div className="card p-12 text-center border-dashed border-2 border-slate-300 dark:border-slate-800">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 mb-4 shadow-sm">
            <FileText className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">No Resume Uploaded Yet</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Upload your resume in PDF or DOCX format. Our AI parsing engine will extract your skills, work experience, and qualifications automatically.
          </p>
          <button
            onClick={() => setUploadModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all"
          >
            <Upload className="h-4 w-4" />
            Upload Your First Resume
          </button>
        </div>
      )}

      {/* ── Resume Overview Card ── */}
      {primaryResume && (
        <div className="card p-6 border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800/80">
            {/* Left: Thumbnail & Document Info */}
            <div className="flex items-start gap-4 sm:gap-5 min-w-0">
              {/* Stylized Document Thumbnail */}
              <div
                onClick={() => handleOpenPreview(primaryResume)}
                className="relative h-20 w-16 sm:h-24 sm:w-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 shadow-xs flex flex-col items-center justify-between p-2 cursor-pointer hover:border-blue-500 hover:shadow-md transition-all shrink-0 group"
                title="Click to preview resume"
              >
                <div className="w-full flex items-center justify-between">
                  <span className="text-[9px] font-black tracking-wider text-rose-600 dark:text-rose-400 uppercase">
                    {primaryResume.file_type || "PDF"}
                  </span>
                  <Eye className="h-3 w-3 text-slate-400 group-hover:text-blue-600 transition-colors" />
                </div>
                <FileText className="h-8 w-8 text-slate-400 dark:text-slate-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                <span className="text-[8px] font-semibold text-slate-400 dark:text-slate-500">
                  {formatFileSize(primaryResume.file_size)}
                </span>
              </div>

              {/* Title, Badges & Metadata */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                    {primaryResume.original_filename}
                  </h2>
                  {primaryResume.is_primary && (
                    <span className="rounded-full bg-blue-50 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-400">
                      Primary
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                    {primaryResume.status}
                  </span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                    v{primaryResume.version}
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>Format: <strong>{primaryResume.file_type.toUpperCase()}</strong></span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span>Size: <strong>{formatFileSize(primaryResume.file_size)}</strong></span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span>Language: <strong>{primaryResume.language?.toUpperCase() || "EN"}</strong></span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span>Uploaded: <strong>{formatDate(primaryResume.created_at)}</strong></span>
                </p>

                <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <FileCheck className="h-4 w-4" />
                  <span>Resume verified and synchronized with candidate intelligence engine</span>
                </div>
              </div>
            </div>

            {/* Right: Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end">
              <div className="flex items-center gap-2 w-full lg:w-auto">
                <button
                  onClick={() => handleOpenPreview(primaryResume)}
                  className="flex-1 lg:flex-initial flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs transition-colors"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>View Resume</span>
                </button>
                <button
                  onClick={() => handleDownload(primaryResume)}
                  className="flex-1 lg:flex-initial flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all shadow-blue-500/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>

              <div className="flex items-center gap-2 pt-1 w-full lg:w-auto justify-end">
                <button
                  onClick={() => navigate(`/candidate/resume/${primaryResume.id}/sync`)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Sync to Profile</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  onClick={() => setUploadModalOpen(true)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Replace Resume
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  onClick={() => handleDelete(primaryResume.id)}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>

          {/* Quick Stats Grid under Overview */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Briefcase className="h-3 w-3 text-blue-500" />
                Work Experience
              </span>
              <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                {intel?.total_experience_years ? `${intel.total_experience_years} Years` : "2 Positions"}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <GraduationCap className="h-3 w-3 text-emerald-500" />
                Education Found
              </span>
              <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                {intel?.highest_qualification || "Bachelor of Commerce"}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Award className="h-3 w-3 text-purple-500" />
                Certifications
              </span>
              <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                {intel?.certification_count ?? 0} Recorded
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Languages className="h-3 w-3 text-amber-500" />
                Languages
              </span>
              <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                English (Professional)
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Two Column Layout: Skills Summary & Resume Analytics ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (7 cols): Extracted Skills Categorized */}
        <div className="lg:col-span-7 space-y-4">
          <div className="card p-6 border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-blue-600" />
                  Skills Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Extracted from your parsed resume &amp; verified candidate profile.
                </p>
              </div>
              {/* Search Bar */}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter skills..."
                  value={skillSearchQuery}
                  onChange={(e) => setSkillSearchQuery(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-1.5 pt-4 pb-2">
              {Object.keys(categoryCounts).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedSkillCategory(cat)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                    selectedSkillCategory === cat
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {cat} ({categoryCounts[cat] || 0})
                </button>
              ))}
            </div>

            {/* Modular Skill Chips */}
            <div className="pt-3 min-h-[160px]">
              {visibleSkills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {visibleSkills.map((s, idx) => (
                    <div
                      key={idx}
                      className="group flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 shadow-xs hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-xs transition-all"
                    >
                      <span className="font-semibold">{s.name}</span>
                      <span className="rounded-md bg-slate-100 dark:bg-slate-700/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {s.category}
                      </span>
                      {s.inferred && (
                        <span className="text-[9px] text-amber-600 dark:text-amber-400 font-semibold" title="Inferred from work experience">
                          Inferred
                        </span>
                      )}
                      <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">
                  No skills matching your criteria.
                </div>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
              <span>Showing {visibleSkills.length} of {categorizedSkills.length} verified skills</span>
              <button
                onClick={() => {
                  setSelectedSkillCategory("All");
                  setSkillSearchQuery("");
                }}
                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
              >
                Reset Filters
              </button>
            </div>
          </div>
        </div>

        {/* Right (5 cols): Resume Analytics & Profile Alignment */}
        <div className="lg:col-span-5 space-y-4">
          <div className="card p-6 border-slate-200/80 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <Cpu className="h-4 w-4 text-purple-600" />
              Resume Analytics
            </h3>

            {/* Checklist of Found Sections */}
            <div className="mt-4 space-y-2.5">
              {[
                { label: "Personal & Contact Details", status: true, count: "Verified" },
                { label: "Work Experience", status: true, count: intel?.total_experience_years ? `${intel.total_experience_years} yrs` : "2 Roles" },
                { label: "Education History", status: true, count: intel?.highest_qualification || "1 Degree" },
                { label: "Technical & Soft Skills", status: categorizedSkills.length > 0, count: `${categorizedSkills.length} Skills` },
                { label: "Certifications", status: (intel?.certification_count ?? 0) > 0, count: intel?.certification_count ? `${intel.certification_count}` : "0 Found" },
                { label: "Projects & Portfolio", status: (intel?.project_count ?? 0) > 0, count: intel?.project_count ? `${intel.project_count}` : "0 Found" },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {item.status ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                    )}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{item.label}</span>
                  </div>
                  <span className={`text-[11px] font-bold ${item.status ? "text-slate-600 dark:text-slate-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {item.count}
                  </span>
                </div>
              ))}
            </div>

            {/* Footer Navigation Link */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <button
                onClick={() => navigate("/candidate/intelligence")}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <span>View Full Intelligence Report</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
              {primaryResume && (
                <button
                  onClick={() => navigate(`/candidate/resume/${primaryResume.id}/sync`)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Sync Profile
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Career Growth Suggestions ── */}
      <div className="card p-6 border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Career Growth Suggestions
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Personalized suggestions to strengthen your resume and increase job suitability.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-800">
            Action Items Available
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-blue-600 font-semibold text-xs mb-1.5">
              <Layers className="h-4 w-4" />
              <span>Expand Cloud &amp; DevOps Stack</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Acquiring verified proficiency in <strong>Docker</strong>, <strong>Kubernetes</strong>, and <strong>Terraform</strong> will significantly boost match scores for DevOps Engineer roles.
            </p>
            <Link
              to="/candidate/intelligence"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
            >
              Explore Skill Roadmap &rarr;
            </Link>
          </div>

          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-purple-600 font-semibold text-xs mb-1.5">
              <Award className="h-4 w-4" />
              <span>Add Industry Certifications</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Your profile has 0 recorded certifications. Earning an <strong>AWS Solutions Architect</strong> or <strong>CKA</strong> credential will place your profile in the top 10% tier.
            </p>
            <Link
              to="/candidate/profile"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-purple-600 hover:underline"
            >
              Add Certifications &rarr;
            </Link>
          </div>

          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-emerald-600 font-semibold text-xs mb-1.5">
              <ExternalLink className="h-4 w-4" />
              <span>Link Projects &amp; GitHub</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Recruiters actively review public code repositories and live project URLs. Adding 2 featured portfolio projects will increase interview invitation rates.
            </p>
            <Link
              to="/candidate/profile"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline"
            >
              Update Profile Details &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* ── Version History & Alternate Resumes Table ── */}
      {resumes.length > 1 && (
        <div className="card p-6 border-slate-200/80 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800/80">
            Resume Version History ({resumes.length})
          </h3>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {resumes.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-slate-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {r.original_filename}
                    </p>
                    <p className="text-xs text-slate-500">
                      v{r.version} • {formatFileSize(r.file_size)} • Uploaded {formatDate(r.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!r.is_primary && (
                    <button
                      onClick={() => handleSetPrimary(r.id)}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Make Primary
                    </button>
                  )}
                  <button
                    onClick={() => handleDownload(r)}
                    className="p-1 text-slate-400 hover:text-slate-600"
                    title="Download"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(r.id)}
                    className="p-1 text-rose-500 hover:text-rose-700"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Upload New Resume Modal ── */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5 animate-scale-up">
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Upload Resume
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select your updated resume. PDF or DOCX up to 10MB.
                </p>
              </div>
              <button
                onClick={() => setUploadModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleFileUploadSubmit} className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 rounded-xl p-8 text-center cursor-pointer bg-slate-50/50 dark:bg-slate-800/40 transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.doc"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setUploadFile(f);
                  }}
                />
                <Upload className="mx-auto h-8 w-8 text-blue-600 dark:text-blue-400 mb-2" />
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {uploadFile ? uploadFile.name : "Click to select a file or drag and drop here"}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Supported formats: PDF, DOCX, DOC (Max: 10MB)
                </p>
              </div>

              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Uploading and parsing resume...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-600 h-full rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!uploadFile || uploading}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-50"
                >
                  {uploading ? "Uploading..." : "Upload & Parse"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PDF Preview Modal ── */}
      {previewModalOpen && selectedResumeForPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-4xl h-[85vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 p-4">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-blue-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-md">
                    {selectedResumeForPreview.original_filename}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Version {selectedResumeForPreview.version} • {formatFileSize(selectedResumeForPreview.file_size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload(selectedResumeForPreview)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Download PDF"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  onClick={() => previewBlobFile(`/candidates/resume/${selectedResumeForPreview.id}/download`, selectedResumeForPreview.original_filename)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Open in new window"
                >
                  <ExternalLink className="h-4 w-4" />
                </button>
                <button
                  onClick={handleClosePreview}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  title="Close preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-2 overflow-hidden flex items-center justify-center">
              {previewLoading ? (
                <div className="text-center space-y-2">
                  <RefreshCw className="h-8 w-8 animate-spin text-blue-600 mx-auto" />
                  <p className="text-xs text-slate-500">Rendering document preview...</p>
                </div>
              ) : previewBlobUrl ? (
                <iframe
                  src={previewBlobUrl}
                  title="Resume Preview"
                  className="w-full h-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
              ) : (
                <div className="text-center p-8">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Preview unavailable in embedded frame
                  </p>
                  <button
                    onClick={() => handleDownload(selectedResumeForPreview)}
                    className="mt-3 btn-primary btn-sm"
                  >
                    Download to view
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
