import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { useToast } from "../../contexts/ToastContext";
import { recruiterJobApi } from "../../api/jobs";
import type { Job, JobApplication } from "../../types/jobs";
import type { StructuredCompatibilityReport } from "../../types/screening";

export function RecruiterJobDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [job, setJob] = useState<Job | null>(null);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);

  // Phase 1: Search, Filter, Sort, Comparison, and Explainability state
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"match_desc" | "match_asc" | "newest" | "name">("match_desc");
  const [selectedCandidates, setSelectedCandidates] = useState<Set<string>>(new Set());
  const [expandedReports, setExpandedReports] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!id) return;
    async function load() {
      try {
        const [jobData, appData] = await Promise.all([
          recruiterJobApi.getJob(id!),
          recruiterJobApi.getApplications(id!),
        ]);
        setJob(jobData);
        setApplications(appData);
      } catch {
        addToast("Failed to load job details", "error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, addToast]);

  async function handleStatusChange(status: string) {
    if (!id) return;
    try {
      const updated = await recruiterJobApi.changeStatus(id, status);
      setJob(updated);
      addToast(`Job status updated to ${status.replace(/_/g, " ")}`, "success");
    } catch {
      addToast("Failed to update job status", "error");
    }
  }

  async function handleDelete() {
    if (!id || !window.confirm("Delete this job posting?")) return;
    try {
      await recruiterJobApi.deleteJob(id);
      addToast("Job deleted", "success");
      navigate("/recruiter/jobs");
    } catch {
      addToast("Failed to delete job", "error");
    }
  }

  function toggleCandidateSelection(candidateId: string) {
    setSelectedCandidates((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) {
        next.delete(candidateId);
      } else {
        next.add(candidateId);
      }
      return next;
    });
  }

  function toggleReportExpansion(appId: string) {
    setExpandedReports((prev) => {
      const next = new Set(prev);
      if (next.has(appId)) {
        next.delete(appId);
      } else {
        next.add(appId);
      }
      return next;
    });
  }

  function handleCompare() {
    if (!id) return;
    if (selectedCandidates.size > 0) {
      const candidateList = Array.from(selectedCandidates).join(",");
      navigate(`/recruiter/jobs/${id}/compare?candidates=${candidateList}`);
    } else {
      navigate(`/recruiter/jobs/${id}/compare`);
    }
  }

  // Filtered and Sorted Applicants (Phase 1 Semantic Match Engine integration)
  const filteredApplications = useMemo(() => {
    return applications
      .filter((app) => {
        if (statusFilter !== "all" && app.status !== statusFilter) return false;
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const name = (app.candidate_name || "").toLowerCase();
          const email = (app.candidate_email || "").toLowerCase();
          if (!name.includes(term) && !email.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const scoreA = a.overall_match_score ?? a.screening_result?.overall_match_score ?? -1;
        const scoreB = b.overall_match_score ?? b.screening_result?.overall_match_score ?? -1;

        if (sortBy === "match_desc") return scoreB - scoreA;
        if (sortBy === "match_asc") return scoreA - scoreB;
        if (sortBy === "name") return (a.candidate_name || "").localeCompare(b.candidate_name || "");
        // newest
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [applications, statusFilter, searchTerm, sortBy]);

  if (loading) return <LoadingSpinner size="lg" className="mt-20" />;
  if (!job) return <div className="mt-10 text-center text-gray-500">Job not found</div>;

  return (
    <div className="space-y-6">
      {/* Top Navigation & Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            onClick={() => navigate("/recruiter/jobs")}
            className="mb-2 inline-flex items-center text-sm font-medium text-primary-600 hover:text-primary-700"
          >
            &larr; Back to Jobs
          </button>
          <h1 className="text-2xl font-bold text-gray-900">{job.title}</h1>
          <p className="text-sm text-gray-500">
            {job.company} &middot; {job.location} &middot; {job.employment_type.replace(/_/g, " ")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${
              job.status === "published"
                ? "bg-green-100 text-green-800"
                : job.status === "draft"
                ? "bg-yellow-100 text-yellow-800"
                : "bg-gray-100 text-gray-800"
            }`}
          >
            {job.status}
          </span>
          <button
            onClick={handleCompare}
            className="rounded-lg border border-primary-600 bg-white px-3 py-2 text-sm font-medium text-primary-600 hover:bg-primary-50"
          >
            {selectedCandidates.size > 1
              ? `Compare Selected (${selectedCandidates.size})`
              : "Compare Candidates"}
          </button>
          <button
            onClick={() => navigate(`/recruiter/jobs/${id}/applicants`)}
            className="rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700"
          >
            View All Applicants ({applications.length})
          </button>
          <button
            onClick={() => navigate(`/recruiter/jobs/${id}/edit`)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Edit
          </button>
          <button
            onClick={handleDelete}
            className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      {job.status === "draft" && (
        <div className="rounded-lg bg-yellow-50 p-4">
          <p className="text-sm text-yellow-800">
            This job is in draft mode.{" "}
            <button
              onClick={() => handleStatusChange("published")}
              className="font-medium underline"
            >
              Publish now
            </button>
          </p>
        </div>
      )}

      {/* Main Content Grid: 2 cols on left, 1 col sidebar on right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* Job Description */}
          <div className="rounded-lg border bg-white p-6">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Description</h2>
            <p className="whitespace-pre-wrap text-sm text-gray-700">{job.description}</p>
          </div>

          {/* Benefits */}
          {job.benefits && (
            <div className="rounded-lg border bg-white p-6">
              <h2 className="mb-3 text-lg font-semibold text-gray-900">Benefits</h2>
              <p className="whitespace-pre-wrap text-sm text-gray-700">{job.benefits}</p>
            </div>
          )}

          {/* Applicants with Phase 1 AI Semantic Matching & Explainability */}
          <div className="rounded-lg border bg-white p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Applicants ({filteredApplications.length}
                  {filteredApplications.length !== applications.length ? ` of ${applications.length}` : ""})
                </h2>
                <p className="text-xs text-gray-500">
                  AI Semantic Matching &amp; Explainable Compatibility Score
                </p>
              </div>

              {selectedCandidates.size > 0 && (
                <button
                  onClick={handleCompare}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100"
                >
                  Compare ({selectedCandidates.size}) Selected &rarr;
                </button>
              )}
            </div>

            {/* Filter and Sort Toolbar (Phase 1 Requirement) */}
            <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                placeholder="Search candidates..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="all">All Statuses</option>
                <option value="applied">Applied</option>
                <option value="under_review">Under Review</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="interview_scheduled">Interview Scheduled</option>
                <option value="offered">Offered</option>
                <option value="hired">Hired</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="match_desc">Sort: Highest Match Score</option>
                <option value="match_asc">Sort: Lowest Match Score</option>
                <option value="newest">Sort: Newest Applied</option>
                <option value="name">Sort: Candidate Name (A-Z)</option>
              </select>
            </div>

            {/* Applicant Cards List */}
            {filteredApplications.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">
                {applications.length === 0 ? "No applications yet." : "No candidates match your search/filter."}
              </p>
            ) : (
              <div className="space-y-4">
                {filteredApplications.map((app) => {
                  const score = app.overall_match_score ?? app.screening_result?.overall_match_score ?? null;
                  const result = app.screening_result;
                  const isExpanded = expandedReports.has(app.id);
                  const isSelected = selectedCandidates.has(app.candidate_id);

                  // Extract Phase 1 details
                  const matchedSkills = result?.matched_skills || [];
                  const missingReq = result?.missing_required_skills || [];
                  const reqMatchedCount = job.required_skills.filter((s) => matchedSkills.includes(s)).length;
                  const reqTotal = job.required_skills.length;
                  const report = result?.explanation_report as (StructuredCompatibilityReport | undefined);

                  return (
                    <div
                      key={app.id}
                      className={`rounded-lg border transition-all ${
                        isSelected ? "border-primary-400 bg-primary-50/20" : "border-gray-200 bg-white hover:border-gray-300"
                      } p-4`}
                    >
                      {/* Top Header: Candidate Info + Status + Match Score */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleCandidateSelection(app.candidate_id)}
                            className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                            title="Select for comparison"
                          />
                          <div>
                            <span className="font-medium text-gray-900">{app.candidate_name || "Candidate"}</span>
                            <span className="ml-2 text-xs text-gray-500">{app.candidate_email}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Phase 1 Compatibility Score Badge */}
                          {score !== null ? (
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                score >= 75
                                  ? "bg-emerald-100 text-emerald-800"
                                  : score >= 50
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {score}% Compatibility
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                              Not Screened
                            </span>
                          )}

                          {/* Application Status Badge */}
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                              app.status === "applied"
                                ? "bg-blue-100 text-blue-800"
                                : app.status === "shortlisted"
                                ? "bg-purple-100 text-purple-800"
                                : app.status === "under_review"
                                ? "bg-yellow-100 text-yellow-800"
                                : app.status === "rejected"
                                ? "bg-red-100 text-red-800"
                                : app.status === "hired"
                                ? "bg-green-100 text-green-800"
                                : "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {app.status.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>

                      {/* Phase 1 Compatibility Breakdown Row */}
                      {result && (
                        <div className="mt-3 grid grid-cols-2 gap-2 rounded-md bg-gray-50 p-2.5 sm:grid-cols-4 text-xs">
                          <div>
                            <span className="text-gray-500">Required Skills: </span>
                            <span className="font-semibold text-gray-900">
                              {report?.required_skills_match?.matched_count ?? reqMatchedCount}/{report?.required_skills_match?.total_count ?? reqTotal}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500">Skill Match: </span>
                            <span className="font-semibold text-gray-900">
                              {result.skill_match_score}%
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500">Experience Fit: </span>
                            <span className="font-semibold text-gray-900">
                              {result.experience_match_score}%
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500">Education Fit: </span>
                            <span className="font-semibold text-gray-900">
                              {result.education_match_score}%
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Skills Quick Preview Tags */}
                      {result && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-medium text-gray-500">Skills:</span>
                          {matchedSkills.slice(0, 5).map((s) => (
                            <span key={s} className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                              &check; {s}
                            </span>
                          ))}
                          {missingReq.slice(0, 3).map((s) => (
                            <span key={s} className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                              &times; {s}
                            </span>
                          ))}
                          {matchedSkills.length > 5 && (
                            <span className="text-gray-400">+{matchedSkills.length - 5} more</span>
                          )}
                        </div>
                      )}

                      {app.cover_letter && (
                        <p className="mt-2 text-xs text-gray-600 line-clamp-2">{app.cover_letter}</p>
                      )}

                      {/* Phase 1 Explainability Accordion */}
                      {isExpanded && result && (
                        <div className="mt-3 rounded-lg border border-gray-200 bg-white p-3.5 text-xs space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between border-b pb-1.5">
                            <h4 className="font-semibold text-gray-900">
                              Explainable Compatibility Report &middot; {app.candidate_name}
                            </h4>
                            <span className="font-semibold text-primary-700">
                              Overall: {result.overall_match_score}%
                            </span>
                          </div>

                          {/* Why the candidate received the score */}
                          {report?.score_explanation && (
                            <div>
                              <p className="font-medium text-gray-700">Why this score:</p>
                              <p className="text-gray-600 mt-0.5">{report.score_explanation}</p>
                            </div>
                          )}

                          {/* Strengths & Positive Contributors */}
                          {((report?.positive_contributors && report.positive_contributors.length > 0) || (result.strengths && result.strengths.length > 0)) && (
                            <div>
                              <p className="font-medium text-emerald-800">Positive Contributors &amp; Strengths:</p>
                              <ul className="mt-0.5 list-disc pl-4 text-emerald-700 space-y-0.5">
                                {(report?.positive_contributors || result.strengths || []).map((item, idx) => (
                                  <li key={idx}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Missing Qualifications */}
                          {((report?.missing_qualifications && report.missing_qualifications.length > 0) || (result.weaknesses && result.weaknesses.length > 0) || missingReq.length > 0) && (
                            <div>
                              <p className="font-medium text-amber-800">Missing Qualifications &amp; Gaps:</p>
                              <ul className="mt-0.5 list-disc pl-4 text-amber-700 space-y-0.5">
                                {missingReq.length > 0 && (
                                  <li>Missing required skills: {missingReq.join(", ")}</li>
                                )}
                                {(report?.missing_qualifications || result.weaknesses || []).map((item, idx) => (
                                  <li key={idx}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Transferable Skills Recognized */}
                          {result.transferable_skills && result.transferable_skills.length > 0 && (
                            <div>
                              <p className="font-medium text-indigo-800">Transferable Skills Recognized:</p>
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {result.transferable_skills.map((ts: any, idx: number) => (
                                  <span key={idx} className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-700">
                                    {typeof ts === "string" ? ts : `${ts.candidate_skill} &rarr; ${ts.target_skill}`}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Scoring Weights */}
                          {result.scoring_weights && (
                            <div className="pt-1 text-[11px] text-gray-400">
                              Scoring weights applied:{" "}
                              {Object.entries(result.scoring_weights)
                                .map(([k, v]) => `${k.replace(/_/g, " ")}: ${Math.round(v * 100)}%`)
                                .join(" · ")}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Action Links */}
                      <div className="mt-3 flex flex-wrap items-center justify-between border-t border-gray-100 pt-2.5">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => navigate(`/recruiter/jobs/${id}/applicants?application=${app.id}`)}
                            className="text-xs font-medium text-primary-600 hover:text-primary-700"
                          >
                            View Details &rarr;
                          </button>
                          <Link
                            to={`/recruiter/jobs/${id}/candidates/${app.candidate_id}/fit`}
                            className="text-xs font-medium text-gray-600 hover:text-gray-900"
                          >
                            View Job Fit
                          </Link>
                          {result && (
                            <button
                              onClick={() => toggleReportExpansion(app.id)}
                              className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                            >
                              {isExpanded ? "Hide Explanation" : "Why this score?"}
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => {
                            navigate(`/recruiter/jobs/${id}/compare?candidates=${app.candidate_id}`);
                          }}
                          className="text-xs font-medium text-gray-500 hover:text-primary-600"
                        >
                          Compare Candidate
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar: Job Details, Skills, Actions */}
        <div className="space-y-4">
          <div className="rounded-lg border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Job Details</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Department</dt>
                <dd className="font-medium text-gray-900">{job.department || "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Experience</dt>
                <dd className="font-medium text-gray-900">{job.experience_required || "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Education</dt>
                <dd className="font-medium text-gray-900">{job.education_required || "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Salary</dt>
                <dd className="font-medium text-gray-900">
                  {job.salary_min && job.salary_max
                    ? `${job.salary_currency} ${job.salary_min.toLocaleString()} - ${job.salary_max.toLocaleString()}`
                    : "Not specified"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Deadline</dt>
                <dd className="font-medium text-gray-900">{job.application_deadline || "None"}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Required Skills</h3>
            <div className="flex flex-wrap gap-2">
              {job.required_skills.map((s) => (
                <span
                  key={s}
                  className="rounded-full bg-primary-100 px-2.5 py-1 text-xs font-medium text-primary-800"
                >
                  {s}
                </span>
              ))}
              {job.required_skills.length === 0 && <span className="text-xs text-gray-400">None</span>}
            </div>
          </div>

          {job.preferred_skills && job.preferred_skills.length > 0 && (
            <div className="rounded-lg border bg-white p-4">
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Preferred Skills</h3>
              <div className="flex flex-wrap gap-2">
                {job.preferred_skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 rounded-lg border bg-white p-4">
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Actions</h3>
            {job.status === "published" && (
              <button
                onClick={() => handleStatusChange("closed")}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Close Job
              </button>
            )}
            {job.status === "closed" && (
              <button
                onClick={() => handleStatusChange("published")}
                className="w-full rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700"
              >
                Reopen Job
              </button>
            )}
            {job.status !== "archived" && (
              <button
                onClick={() => handleStatusChange("archived")}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Archive Job
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
