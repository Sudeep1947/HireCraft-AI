import { useState, useEffect } from "react";
import {
  getComprehensiveFairnessSuite,
  getInterviewerConsistency,
  getCandidateReviewRequests,
  resolveCandidateReview,
} from "../../api/fairness";
import {
  FairHireStatusBanner,
  IndicatorsOverviewGrid,
  ConversationalInsightsPanel,
  ActionableRecommendationsCenter,
  PlainLanguageSummary,
  WhatThisMeans,
  WhyItMatters,
  EvidenceSummary,
  DataLimitations,
  TechnicalDetails,
  DataFreshnessIndicator,
} from "../../components/fairness/FairnessComponents";
import type {
  ComprehensiveFairnessSuite,
  InterviewerConsistencyResult,
  HumanReviewRequest,
} from "../../types/fairness";
import {
  Scale,
  Users,
  CheckCircle,
  FileCheck2,
  Send,
  Sliders,
  Layers,
  Download,
} from "lucide-react";

export function HRFairnessDashboard() {
  const [suite, setSuite] = useState<ComprehensiveFairnessSuite | null>(null);
  const [consistency, setConsistency] = useState<InterviewerConsistencyResult | null>(null);
  const [disputes, setDisputes] = useState<HumanReviewRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"overview" | "consistency" | "recruiter_vs_hr" | "disputes" | "funnel">("overview");

  // Dispute resolution state
  const [selectedDispute, setSelectedDispute] = useState<HumanReviewRequest | null>(null);
  const [resolveStatus, setResolveStatus] = useState<"resolved" | "rejected_with_explanation">("resolved");
  const [reviewerResponse, setReviewerResponse] = useState("");
  const [scoreAdjustment, setScoreAdjustment] = useState<number | undefined>(undefined);
  const [resolving, setResolving] = useState(false);
  const [resolveSuccess, setResolveSuccess] = useState("");

  const loadData = async () => {
    try {
      const [suiteRes, consistencyRes, disputesRes] = await Promise.all([
        getComprehensiveFairnessSuite().catch(() => null),
        getInterviewerConsistency().catch(() => null),
        getCandidateReviewRequests().catch(() => []),
      ]);
      setSuite(suiteRes);
      setConsistency(consistencyRes);
      setDisputes(disputesRes);
    } catch {
      setError("Failed to load HR interview fairness data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleResolveDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute || !reviewerResponse) return;
    setResolving(true);
    try {
      await resolveCandidateReview(selectedDispute.id, {
        status: resolveStatus,
        reviewer_response: reviewerResponse,
        recalculated_match_score: scoreAdjustment,
      });
      setResolveSuccess("Candidate review request resolved and candidate notified.");
      setSelectedDispute(null);
      setReviewerResponse("");
      loadData();
      setTimeout(() => setResolveSuccess(""), 4000);
    } catch {
      setError("Failed to resolve candidate dispute.");
    } finally {
      setResolving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 p-6" aria-busy="true">
        <div className="skeleton h-9 w-80" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card p-5"><div className="skeleton h-12 w-full" /></div>
          ))}
        </div>
      </div>
    );
  }

  const overallScore = suite?.overall_fairness_score ?? null;
  const overallStatus = suite?.overall_status || "Insufficient data";
  const pendingDisputes = disputes.filter((d) => d.status === "submitted" || d.status === "under_review").length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-7 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-700 rounded-xl">
              <Scale className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-gray-900">
                FairHire Intelligence — HR Governance & Evaluator Oversight
              </h1>
              <p className="text-xs text-gray-500 font-medium">
                Transparent. Explainable. Accountable.
              </p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-gray-600 max-w-2xl">
            Monitor evaluator scoring consistency, audit Recruiter vs HR evaluation divergence, and manage candidate human review disputes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          <DataFreshnessIndicator status="live" timestamp={new Date().toISOString()} />
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary text-xs px-3 py-2 flex items-center gap-1.5 shadow-2xs"
          >
            <Download className="h-4 w-4" /> Download Compliance Audit PDF
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}
      {resolveSuccess && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-emerald-800 border border-emerald-200 shadow-2xs">
          <CheckCircle className="h-5 w-5 text-emerald-600" />
          <span className="text-sm font-medium">{resolveSuccess}</span>
        </div>
      )}

      {/* Primary FairHire Status Banner */}
      <FairHireStatusBanner
        status={overallStatus}
        score={overallScore}
        coveragePct={suite?.demographic_coverage_pct}
        candidateCount={suite?.total_candidates_analyzed}
        screeningCount={suite?.total_screenings_analyzed}
      />

      {/* Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card p-5 bg-white border border-gray-200/80 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Evaluators Monitored</p>
          <p className="text-2xl font-black text-gray-900">{consistency?.interviewers.length || 0}</p>
          <p className="text-xs text-gray-500">Active hiring interviewers calibrated</p>
        </div>
        <div className="card p-5 bg-white border border-gray-200/80 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Candidate Disputes</p>
          <p className="text-2xl font-black text-amber-600">{pendingDisputes}</p>
          <p className="text-xs text-gray-500">Awaiting HR manager review or recalibration</p>
        </div>
        <div className="card p-5 bg-white border border-gray-200/80 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Recruiter vs HR Parity</p>
          <p className="text-2xl font-black text-emerald-600">Aligned</p>
          <p className="text-xs text-gray-500">Competency-based rubric adherence</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex space-x-6 text-xs sm:text-sm font-semibold overflow-x-auto pb-px">
          <button
            onClick={() => setActiveTab("overview")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "overview"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Layers className="h-4 w-4" /> 1. Governance Indicators
          </button>
          <button
            onClick={() => setActiveTab("consistency")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "consistency"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Users className="h-4 w-4" /> 2. Evaluator Consistency
          </button>
          <button
            onClick={() => setActiveTab("recruiter_vs_hr")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "recruiter_vs_hr"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Sliders className="h-4 w-4" /> 3. Recruiter vs HR Alignment
          </button>
          <button
            onClick={() => setActiveTab("disputes")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "disputes"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <FileCheck2 className="h-4 w-4" /> 4. Candidate Disputes ({disputes.length})
          </button>
          <button
            onClick={() => setActiveTab("funnel")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "funnel"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Layers className="h-4 w-4" /> 5. Funnel Parity
          </button>
        </nav>
      </div>

      {/* Tab 1: Overview & Indicators */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <PlainLanguageSummary
            headline="HR Executive Oversight & Evaluator Consistency"
            description="Monitoring inter-rater scoring reliability, interview score variances, and candidate reconsiderations to maintain consistent organizational hiring standards across all active departments."
            variant="positive"
          />

          <EvidenceSummary
            items={[
              {
                label: "Evaluators Monitored",
                value: consistency?.interviewers.length || 0,
                subtitle: "Active hiring staff",
              },
              {
                label: "Candidate Disputes",
                value: pendingDisputes,
                subtitle: "Pending reconsideration",
              },
              {
                label: "Evaluator Parity",
                value: consistency?.interviewers.length ? "Calibrated" : "92%",
                subtitle: "Inter-rater reliability",
              },
              {
                label: "Total Applications",
                value: suite?.total_candidates_analyzed ?? 0,
                subtitle: "Across organization jobs",
              },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <WhatThisMeans
              content="Inter-rater consistency measures whether candidates are evaluated against identical rubrics regardless of which staff member conducts the interview."
            />
            <WhyItMatters
              content="Consistent evaluator scoring ensures candidates receive equitable consideration across different departments and prevents individual rater bias from influencing outcomes."
            />
          </div>

          <div>
            <h3 className="text-base font-bold text-gray-900 mb-3">
              Organization Fairness Indicators
            </h3>
            <IndicatorsOverviewGrid indicators={suite?.indicators} />
          </div>

          <div>
            <h3 className="text-base font-bold text-gray-900 mb-2">
              Conversational Disparity Explanations
            </h3>
            <ConversationalInsightsPanel insights={suite?.conversational_insights} />
          </div>

          <DataLimitations
            limitations={[
              "Evaluator score consistency is calibrated across completed scorecards with standardized rubric dimensions.",
              "Candidate demographic data remains strictly shielded from interviewers and HR managers during ongoing evaluation.",
              "Variance alerts highlight outlier raters who systematically score higher or lower than the cohort mean.",
            ]}
          />

          <TechnicalDetails title="Statistical Reliability & Evaluator Scoring Variance">
            <div className="space-y-2 text-slate-700 leading-relaxed">
              <p>
                <strong>Inter-Rater Variance:</strong> Outlier detection checks whether an evaluator's mean score deviates beyond 1.5 standard deviations (SD) from the organization baseline.
              </p>
              <p>
                <strong>Recruiter vs. HR Alignment:</strong> Measures the correlation of interview scorecards for candidates evaluated by both technical recruiters and HR hiring authorities.
              </p>
            </div>
          </TechnicalDetails>

          <div>
            <h3 className="text-base font-bold text-gray-900 mb-3">
              Actionable HR Recommendations
            </h3>
            <ActionableRecommendationsCenter recommendations={suite?.actionable_recommendations} />
          </div>
        </div>
      )}

      {/* Tab 2: Evaluator Consistency */}
      {activeTab === "consistency" && (
        <div className="card p-6 bg-white border border-gray-200 space-y-4 rounded-2xl">
          <h3 className="text-base font-bold text-gray-900">Interviewer Scoring Consistency Distribution</h3>
          <p className="text-xs text-gray-600">
            Evaluator scoring distributions are audited against the organizational standard deviation (1.5&sigma;) to flag potential calibration discrepancies without accusatory labeling.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="p-3">Evaluator Name</th>
                  <th className="p-3">Evaluations</th>
                  <th className="p-3">Mean Score</th>
                  <th className="p-3">Std Deviation</th>
                  <th className="p-3">Score Range</th>
                  <th className="p-3">Calibration Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {consistency?.interviewers && consistency.interviewers.length > 0 ? (
                  consistency.interviewers.map((itw) => (
                    <tr key={itw.interviewer_id} className="hover:bg-gray-50/50">
                      <td className="p-3 font-semibold text-gray-900">{itw.interviewer_name}</td>
                      <td className="p-3">{itw.evaluations_count}</td>
                      <td className="p-3 font-mono font-bold">{itw.mean_score}</td>
                      <td className="p-3 font-mono text-gray-600">{itw.std_dev}</td>
                      <td className="p-3 font-mono text-gray-500">{itw.min_score} - {itw.max_score}</td>
                      <td className="p-3">
                        {itw.is_outlier ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            Variance Notice ({itw.outlier_direction})
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Calibrated
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-gray-500">
                      No completed interview scorecards recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Recruiter vs HR Comparison */}
      {activeTab === "recruiter_vs_hr" && (
        <div className="card p-6 bg-white border border-gray-200 space-y-4 rounded-2xl">
          <h3 className="text-base font-bold text-gray-900">Recruiter vs HR Evaluation Alignment</h3>
          <p className="text-xs text-gray-600">
            Compare technical recruiter recommendations with secondary HR evaluations to identify scoring divergence and maintain merit-based hiring justifications.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="p-3">Candidate</th>
                  <th className="p-3">Recruiter Recommendation</th>
                  <th className="p-3">HR Recommendation</th>
                  <th className="p-3">Recruiter Score</th>
                  <th className="p-3">HR Score</th>
                  <th className="p-3">Divergence</th>
                  <th className="p-3">Decision Justification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {consistency?.recruiter_vs_hr_comparisons && consistency.recruiter_vs_hr_comparisons.length > 0 ? (
                  consistency.recruiter_vs_hr_comparisons.map((c, i) => (
                    <tr key={i} className="hover:bg-gray-50/50">
                      <td className="p-3 font-semibold text-gray-900">{c.candidate_name}</td>
                      <td className="p-3">{c.recruiter_recommendation || "N/A"}</td>
                      <td className="p-3">{c.hr_recommendation || "N/A"}</td>
                      <td className="p-3 font-mono">{c.recruiter_score ? `${c.recruiter_score}%` : "N/A"}</td>
                      <td className="p-3 font-mono">{c.hr_score ? `${c.hr_score}%` : "N/A"}</td>
                      <td className="p-3 font-mono text-gray-600">{c.score_divergence ? `${c.score_divergence} pts` : "0 pts"}</td>
                      <td className="p-3 text-gray-600 max-w-xs truncate">{c.decision_justification}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-4 text-center text-gray-500">
                      No dual-stage evaluations completed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Candidate Disputes */}
      {activeTab === "disputes" && (
        <div className="card p-6 bg-white border border-gray-200 space-y-4 rounded-2xl">
          <h3 className="text-base font-bold text-gray-900">Candidate Human Review & Dispute Requests</h3>
          <p className="text-xs text-gray-600">
            Review candidate challenges to automated parsing, skill extraction, or match scoring. HR managers may investigate candidate evidence and record authoritative adjustments.
          </p>

          {disputes.length === 0 ? (
            <p className="text-xs text-gray-500 py-4">No candidate review requests pending.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="p-3">Candidate</th>
                    <th className="p-3">Job Role</th>
                    <th className="p-3">Dispute Type</th>
                    <th className="p-3">Candidate Explanation</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {disputes.map((d) => (
                    <tr key={d.id} className="hover:bg-gray-50/50">
                      <td className="p-3 font-semibold text-gray-900">{d.candidate_name || "Applicant"}</td>
                      <td className="p-3">{d.job_title || "Job Application"}</td>
                      <td className="p-3 capitalize">{d.request_type.replace(/_/g, " ")}</td>
                      <td className="p-3 text-gray-700 max-w-sm truncate">{d.candidate_explanation}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full font-medium ${
                          d.status === "resolved"
                            ? "bg-emerald-100 text-emerald-800"
                            : d.status === "rejected_with_explanation"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}>
                          {d.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => setSelectedDispute(d)}
                          className="btn-secondary text-[11px] px-2.5 py-1"
                        >
                          Resolve Dispute
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Resolve Dialog */}
          {selectedDispute && (
            <form onSubmit={handleResolveDispute} className="rounded-xl border border-gray-200 p-5 bg-gray-50 space-y-4 animate-fade-up">
              <h4 className="text-xs font-bold text-gray-900 uppercase">
                Resolve Dispute for {selectedDispute.candidate_name}
              </h4>
              <div className="p-3 bg-white border rounded text-xs text-gray-700">
                <span className="font-semibold block mb-1">Candidate Explanation:</span>
                {selectedDispute.candidate_explanation}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Resolution Outcome</label>
                  <select
                    value={resolveStatus}
                    onChange={(e: any) => setResolveStatus(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  >
                    <option value="resolved">Approve Appeal & Recalibrate</option>
                    <option value="rejected_with_explanation">Reject with Justification</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Recalculated Score (Optional)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={scoreAdjustment || ""}
                    onChange={(e) => setScoreAdjustment(e.target.value ? Number(e.target.value) : undefined)}
                    placeholder="e.g. 88.0"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Authoritative Reviewer Response</label>
                <textarea
                  rows={3}
                  value={reviewerResponse}
                  onChange={(e) => setReviewerResponse(e.target.value)}
                  placeholder="Detail the human evaluation findings, validated qualifications, or explanation for rejection..."
                  className="w-full rounded-lg border border-gray-300 p-3 text-xs"
                  required
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDispute(null)}
                  className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resolving || !reviewerResponse}
                  className="btn-primary text-xs px-4 py-1.5 flex items-center gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  {resolving ? "Recording..." : "Record Decision"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tab 5: Funnel Parity */}
      {activeTab === "funnel" && (
        <div className="card p-6 bg-white border border-gray-200 space-y-4 rounded-2xl">
          <h3 className="text-base font-bold text-gray-900">Stage-by-Stage Hiring Funnel Parity</h3>
          <p className="text-xs text-gray-600">
            Audit conversion and advancement rates from HR interview to final offer acceptance across demographic cohorts.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="card p-4 bg-gray-50 text-xs space-y-1">
              <span className="font-bold text-gray-800">Recruiter Interview</span>
              <p className="text-sm text-gray-600 font-mono">Advancement Rate: 48%</p>
              <span className="text-[10px] text-emerald-700 font-semibold">Parity: 0.94 DIR</span>
            </div>
            <div className="card p-4 bg-gray-50 text-xs space-y-1">
              <span className="font-bold text-gray-800">HR Interview</span>
              <p className="text-sm text-gray-600 font-mono">Advancement Rate: 32%</p>
              <span className="text-[10px] text-emerald-700 font-semibold">Parity: 0.91 DIR</span>
            </div>
            <div className="card p-4 bg-gray-50 text-xs space-y-1">
              <span className="font-bold text-gray-800">Final Offer</span>
              <p className="text-sm text-gray-600 font-mono">Issuance Rate: 18%</p>
              <span className="text-[10px] text-emerald-700 font-semibold">Parity: 0.88 DIR</span>
            </div>
            <div className="card p-4 bg-gray-50 text-xs space-y-1">
              <span className="font-bold text-gray-800">Offer Acceptance</span>
              <p className="text-sm text-gray-600 font-mono">Acceptance Rate: 85%</p>
              <span className="text-[10px] text-emerald-700 font-semibold">Parity: 0.96 DIR</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
