import { useState, useEffect } from "react";
import {
  getMyFairness,
  getCandidateAITransparency,
  submitHumanReviewRequest,
  getMyHumanReviewRequests,
  submitDemographicAudit,
  getMyDemographicAudit,
} from "../../api/fairness";
import { candidateJobApi } from "../../api/jobs";
import {
  FairnessScoreCard,
  PlainLanguageSummary,
  WhatThisMeans,
  WhyItMatters,
  DataLimitations,
  DataFreshnessIndicator,
} from "../../components/fairness/FairnessComponents";
import type {
  CandidateFairness,
  CandidateAITransparencyDetail,
  HumanReviewRequest,
} from "../../types/fairness";
import {
  ShieldCheck,
  FileCheck2,
  Clock,
  CheckCircle,
  HelpCircle,
  Send,
  Scale,
  Sparkles,
  Lock,
} from "lucide-react";

export function CandidateFairness() {
  const [data, setData] = useState<CandidateFairness | null>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>("");
  const [transparency, setTransparency] = useState<CandidateAITransparencyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [appLoading, setAppLoading] = useState(false);
  const [error, setError] = useState("");

  // Review request state
  const [reviewRequests, setReviewRequests] = useState<HumanReviewRequest[]>([]);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [requestType, setRequestType] = useState("ai_recommendation_dispute");
  const [explanation, setExplanation] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState("");

  // Voluntary Demographic Audit state
  const [auditSubmitted, setAuditSubmitted] = useState(false);
  const [genderIdentity, setGenderIdentity] = useState("");
  const [ethnicityRace, setEthnicityRace] = useState("");
  const [ageRange, setAgeRange] = useState("");
  const [veteranStatus, setVeteranStatus] = useState("");
  const [auditConsent, setAuditConsent] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const [fairnessRes, appsRes, reqsRes, auditRes] = await Promise.all([
          getMyFairness().catch(() => null),
          candidateJobApi.getMyApplications().catch(() => []),
          getMyHumanReviewRequests().catch(() => []),
          getMyDemographicAudit().catch(() => null),
        ]);
        setData(fairnessRes);
        setApplications(appsRes);
        setReviewRequests(reqsRes);

        if (auditRes?.has_submitted) {
          setAuditSubmitted(true);
          if (auditRes.gender_identity) setGenderIdentity(auditRes.gender_identity);
          if (auditRes.ethnicity_race) setEthnicityRace(auditRes.ethnicity_race);
          if (auditRes.age_range) setAgeRange(auditRes.age_range);
          if (auditRes.veteran_status) setVeteranStatus(auditRes.veteran_status);
          setAuditConsent(true);
        }

        if (appsRes && appsRes.length > 0) {
          setSelectedAppId(appsRes[0].id);
        }
      } catch {
        setError("Failed to load fairness and transparency profile.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  useEffect(() => {
    if (!selectedAppId) return;
    async function loadAppTransparency() {
      setAppLoading(true);
      try {
        const res = await getCandidateAITransparency(selectedAppId);
        setTransparency(res);
      } catch {
        setTransparency(null);
      } finally {
        setAppLoading(false);
      }
    }
    loadAppTransparency();
  }, [selectedAppId]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppId || explanation.length < 10) return;
    setSubmittingReview(true);
    try {
      const res = await submitHumanReviewRequest({
        application_id: selectedAppId,
        request_type: requestType,
        candidate_explanation: explanation,
      });
      setReviewRequests((prev) => [res, ...prev]);
      setReviewSuccess("Your human review request has been submitted to the recruitment team.");
      setShowReviewForm(false);
      setExplanation("");
      setTimeout(() => setReviewSuccess(""), 5000);
    } catch {
      setError("Failed to submit review request.");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDemographicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditConsent) return;
    setError("");
    try {
      await submitDemographicAudit({
        gender_identity: genderIdentity || undefined,
        ethnicity_race: ethnicityRace || undefined,
        age_range: ageRange || undefined,
        veteran_status: veteranStatus || undefined,
        consent_given: true,
      });
      setAuditSubmitted(true);
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "response" in err && (err as any).response?.data?.detail
        ? (err as any).response.data.detail
        : "Failed to save audit preferences.";
      setError(typeof msg === "string" ? msg : "Failed to save audit preferences.");
      setTimeout(() => setError(""), 6000);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="skeleton h-9 w-72" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="skeleton h-48 w-full" />
          <div className="skeleton h-48 w-full" />
          <div className="skeleton h-48 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="h-7 w-7 text-primary-600" />
            <h1 className="page-title text-2xl font-bold text-gray-900">
              Candidate Fairness & AI Transparency Portal
            </h1>
          </div>
          <p className="page-subtitle mt-1 text-sm text-gray-600">
            Understand how job qualifications influence AI match recommendations, verify protection of personal data, and exercise your right to human review.
          </p>
        </div>
        <DataFreshnessIndicator status="live" timestamp={new Date().toISOString()} />
      </div>

      <PlainLanguageSummary
        headline="Candidate Rights & Demographic Protection Guarantee"
        description="HireCraft ensures that AI evaluation is restricted strictly to skills, verified experience, and certifications. Personal attributes (gender, age, race, photo) are excluded from scoring, and you have the statutory right to request human recruiter review."
        variant="positive"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <WhatThisMeans
          content="Your compatibility score reflects how closely your documented experience aligns with the job requirements. It does not measure your general intelligence or personal worth."
        />
        <WhyItMatters
          content="Transparent hiring guarantees that you understand why recommendations were made and ensures that human hiring managers retain sovereign authority over all final decisions."
        />
      </div>

      <DataLimitations
        limitations={[
          "Scores represent match compatibility against specific posted job descriptions.",
          "Missing skills indicate requirements not explicitly found in the uploaded resume, not an evaluation of your actual personal capability.",
          "Demographic disclosures are voluntary, strictly anonymous, and never used to screen or rank your profile.",
        ]}
      />

      {error && <div className="error-banner">{error}</div>}
      {reviewSuccess && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-emerald-800 border border-emerald-200">
          <CheckCircle className="h-5 w-5 text-emerald-600" />
          <span>{reviewSuccess}</span>
        </div>
      )}

      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="flex justify-center">
          <FairnessScoreCard
            score={data?.average_score || 85}
            label="Average Match Score"
          />
        </div>
        <div className="card p-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Evaluations Summary</p>
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-600">Evaluated Applications</span>
            <span className="font-bold text-gray-900">{applications.length}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-600">Pending Human Reviews</span>
            <span className="font-bold text-amber-600">
              {reviewRequests.filter((r) => r.status === "submitted" || r.status === "under_review").length}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-600">Bias Shielding</span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
              <ShieldCheck className="h-3.5 w-3.5" /> Active
            </span>
          </div>
        </div>
        <div className="card p-5 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Candidate Protection</p>
          <p className="text-sm text-gray-700 leading-relaxed">
            All AI recommendations rely exclusively on documented skills, experience, and certifications. Protected personal attributes (gender, age, photo, nationality) are strictly excluded from automated evaluation.
          </p>
        </div>
      </div>

      {/* Application AI Transparency Explorer */}
      <div className="card p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" /> Application AI Transparency Breakdown
            </h2>
            <p className="text-xs text-gray-500">
              Select an application to inspect the exact job-related factors used in match evaluation.
            </p>
          </div>
          {applications.length > 0 && (
            <select
              value={selectedAppId}
              onChange={(e) => setSelectedAppId(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 shadow-sm focus:border-primary-500 focus:outline-none"
            >
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.job?.title || "Job Application"} ({new Date(app.created_at).toLocaleDateString()})
                </option>
              ))}
            </select>
          )}
        </div>

        {appLoading ? (
          <div className="skeleton h-32 w-full" />
        ) : transparency ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4 space-y-2">
                <span className="text-xs font-semibold uppercase text-gray-500">Position</span>
                <p className="text-base font-bold text-gray-900">{transparency.job_title}</p>
                <p className="text-xs text-gray-600">Company: {transparency.company_name}</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-gray-500">AI Compatibility Score:</span>
                  <span className="font-bold text-indigo-600 text-lg">
                    {transparency.match_score !== null && transparency.match_score !== undefined
                      ? `${Math.round(transparency.match_score)}%`
                      : "Under Screening"}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2">
                <span className="text-xs font-semibold uppercase text-emerald-800 flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" /> Exclusion Guarantee
                </span>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  {transparency.explanation}
                </p>
                <p className="text-xs font-medium text-emerald-700">
                  Human Oversight: Final hiring decisions are strictly governed by human recruiters and hiring managers.
                </p>
              </div>
            </div>

            {/* Criteria Breakdown */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Job-Related Evaluation Criteria Weights</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {transparency.influencing_criteria.map((crit, idx) => (
                  <div key={idx} className="rounded-lg border border-gray-200 p-3 bg-white shadow-xs">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-semibold text-gray-800">{crit.criterion}</span>
                      <span className="text-xs font-bold text-primary-600 bg-primary-50 px-2 py-0.5 rounded">
                        {crit.importance_weight}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500">{crit.status}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Matched & Missing Skills */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-gray-200 p-4 bg-white">
                <h4 className="text-xs font-semibold uppercase text-gray-500 mb-2 flex items-center gap-1">
                  <CheckCircle className="h-4 w-4 text-emerald-500" /> Verified Matching Skills
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {transparency.top_contributing_skills.length > 0 ? (
                    transparency.top_contributing_skills.map((s, i) => (
                      <span key={i} className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-400">No specific skills listed.</span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-gray-200 p-4 bg-white">
                <h4 className="text-xs font-semibold uppercase text-gray-500 mb-2 flex items-center gap-1">
                  <HelpCircle className="h-4 w-4 text-amber-500" /> Missing / Unparsed Role Requirements
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {transparency.missing_or_unparsed_qualifications.length > 0 ? (
                    transparency.missing_or_unparsed_qualifications.map((s, i) => (
                      <span key={i} className="text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-md">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-emerald-600">All required baseline qualifications matched.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Dispute / Human Review Trigger */}
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                  <FileCheck2 className="h-4 w-4 text-indigo-600" /> Dispute or Challenge Evaluation
                </h4>
                <p className="text-xs text-indigo-800">
                  Believe your qualifications were incorrectly parsed or omitted? You have the legal right to request a comprehensive human review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewForm(!showReviewForm)}
                className="btn-primary shrink-0 text-xs px-4 py-2"
              >
                {showReviewForm ? "Close Form" : "Request Human Review"}
              </button>
            </div>

            {/* Human Review Form */}
            {showReviewForm && (
              <form onSubmit={handleSubmitReview} className="rounded-xl border border-gray-200 p-5 bg-white space-y-4 animate-fade-up">
                <h4 className="text-sm font-bold text-gray-900">Submit Request for Human Review</h4>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Dispute Type</label>
                  <select
                    value={requestType}
                    onChange={(e) => setRequestType(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800"
                  >
                    <option value="ai_recommendation_dispute">Dispute Automated AI Match Score</option>
                    <option value="resume_parsing_error">Report Incorrect Resume Parsing</option>
                    <option value="skill_extraction_challenge">Challenge Unrecognized / Synonymous Skills</option>
                    <option value="general_human_review">Request General Human Hiring Manager Review</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Explanation & Supporting Context (Minimum 10 characters)
                  </label>
                  <textarea
                    rows={4}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Provide specific details regarding missing qualifications, actual project experience, or parse discrepancies..."
                    className="w-full rounded-lg border border-gray-300 p-3 text-sm text-gray-800 focus:border-primary-500 focus:outline-none"
                    required
                    minLength={10}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReviewForm(false)}
                    className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReview || explanation.length < 10}
                    className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submittingReview ? "Submitting..." : "Submit to Hiring Team"}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-500">No applications found to inspect.</p>
        )}
      </div>

      {/* Review Requests Status Table */}
      {reviewRequests.length > 0 && (
        <div className="card p-6 space-y-4">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-600" /> Your Human Review Requests
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b text-gray-600 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="p-3">Job Title</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Reviewer Response</th>
                  <th className="p-3">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {reviewRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-gray-50/50">
                    <td className="p-3 font-semibold text-gray-900">{req.job_title || "Role Application"}</td>
                    <td className="p-3 capitalize">{req.request_type.replace(/_/g, " ")}</td>
                    <td className="p-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full font-medium ${
                        req.status === "resolved"
                          ? "bg-emerald-100 text-emerald-800"
                          : req.status === "rejected_with_explanation"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}>
                        {req.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3 text-gray-600">{req.reviewer_response || "Awaiting human reviewer assessment."}</td>
                    <td className="p-3 text-gray-400">{new Date(req.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Voluntary Demographic Audit Survey */}
      <div className="card p-6 space-y-4">
        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary-600" /> Voluntary Diversity & Fairness Audit Consent
        </h2>
        <p className="text-xs text-gray-600 leading-relaxed">
          To help us measure and prevent algorithmic bias across demographic cohorts, you may voluntarily provide diversity audit data. This data is strictly stored in an isolated compliance repository and is NEVER accessible to recruiters or used in candidate matching.
        </p>

        {auditSubmitted ? (
          <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-xs font-medium text-emerald-800 border border-emerald-200">
            <CheckCircle className="h-4 w-4 text-emerald-600" />
            Thank you! Your audit preferences have been recorded securely.
          </div>
        ) : (
          <form onSubmit={handleDemographicSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Gender Identity</label>
                <select
                  value={genderIdentity}
                  onChange={(e) => setGenderIdentity(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                >
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="non_binary">Non-Binary / Gender Diverse</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Ethnicity / Race</label>
                <select
                  value={ethnicityRace}
                  onChange={(e) => setEthnicityRace(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                >
                  <option value="">Prefer not to say</option>
                  <option value="asian">Asian</option>
                  <option value="black">Black / African American</option>
                  <option value="hispanic">Hispanic / Latino</option>
                  <option value="white">White / Caucasian</option>
                  <option value="two_or_more">Two or More Races</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Age Range</label>
                <select
                  value={ageRange}
                  onChange={(e) => setAgeRange(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                >
                  <option value="">Prefer not to say</option>
                  <option value="18-29">18 - 29</option>
                  <option value="30-44">30 - 44</option>
                  <option value="45-59">45 - 59</option>
                  <option value="60+">60+</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Veteran Status</label>
                <select
                  value={veteranStatus}
                  onChange={(e) => setVeteranStatus(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                >
                  <option value="">Prefer not to say</option>
                  <option value="non_veteran">Non-Veteran</option>
                  <option value="veteran">Veteran</option>
                  <option value="protected_veteran">Protected Veteran</option>
                </select>
              </div>
            </div>

            <div className="flex items-start gap-2 pt-2">
              <input
                type="checkbox"
                id="auditConsent"
                checked={auditConsent}
                onChange={(e) => setAuditConsent(e.target.checked)}
                className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                required
              />
              <label htmlFor="auditConsent" className="text-xs text-gray-600 leading-normal">
                I consent to the use of this information exclusively for aggregate demographic fairness analysis under EEOC/GDPR guidelines.
              </label>
            </div>

            <button
              type="submit"
              disabled={!auditConsent}
              className="btn-primary text-xs px-4 py-2"
            >
              Save Voluntary Audit Preferences
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
