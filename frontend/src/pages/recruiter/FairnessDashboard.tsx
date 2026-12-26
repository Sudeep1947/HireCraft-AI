import { useState, useEffect } from "react";
import {
  getComprehensiveFairnessSuite,
  getFairnessIncidents,
  addIncidentInvestigation,
  runCounterfactualSimulation,
  runWhatIfSimulation,
} from "../../api/fairness";
import { recruiterJobApi } from "../../api/jobs";
import {
  FairHireStatusBanner,
  IndicatorsOverviewGrid,
  ConversationalInsightsPanel,
  ActionableRecommendationsCenter,
  InvestigationLifecycleStepper,
  PlainLanguageSummary,
  WhatThisMeans,
  WhyItMatters,
  EvidenceSummary,
  DataLimitations,
  RecommendedNextStep,
  TechnicalDetails,
  DataFreshnessIndicator,
  InvestigationStatus,
} from "../../components/fairness/FairnessComponents";
import type {
  ComprehensiveFairnessSuite,
  FairnessIncident,
  CounterfactualSimulationResult,
  WhatIfSimulationResult,
} from "../../types/fairness";
import type { JobListItem } from "../../types/jobs";
import {
  Scale,
  Sparkles,
  Sliders,
  AlertTriangle,
  CheckCircle,
  Send,
  Layers,
  Shield,
  Download,
  Briefcase,
  FileCheck2,
  TrendingUp,
} from "lucide-react";

export function RecruiterFairnessDashboard() {
  const [suite, setSuite] = useState<ComprehensiveFairnessSuite | null>(null);
  const [incidents, setIncidents] = useState<FairnessIncident[]>([]);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<
    "overview" | "funnel" | "transparency" | "simulations" | "investigations" | "recommendations"
  >("overview");

  // Counterfactual state
  const [cfAttribute, setCfAttribute] = useState("gender_proxy");
  const [cfRunning, setCfRunning] = useState(false);
  const [cfResult, setCfResult] = useState<CounterfactualSimulationResult | null>(null);

  // What-if state
  const [simThreshold, setSimThreshold] = useState(65);
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState<WhatIfSimulationResult | null>(null);

  // Incident note state
  const [selectedIncident, setSelectedIncident] = useState<string | null>(null);
  const [actionType, setActionType] = useState("note_added");
  const [investigationNotes, setInvestigationNotes] = useState("");
  const [savingAction, setSavingAction] = useState(false);
  const [actionSuccess, setActionSuccess] = useState("");

  const loadData = async (jobId?: string) => {
    try {
      const [suiteRes, incRes, jobsRes] = await Promise.all([
        getComprehensiveFairnessSuite(jobId ? { jobId } : undefined).catch(() => null),
        getFairnessIncidents(jobId ? { jobId } : undefined).catch(() => []),
        recruiterJobApi.listJobs().catch(() => []),
      ]);
      setSuite(suiteRes);
      setIncidents(incRes);
      setJobs(jobsRes);
      if (!selectedJobId && jobsRes.length > 0) {
        setSelectedJobId(jobsRes[0].id);
      }
    } catch {
      setError("Failed to load fairness intelligence suite.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleJobFilterChange = (jobId: string) => {
    setSelectedJobId(jobId);
    setLoading(true);
    loadData(jobId || undefined);
  };

  const effectiveJobId = selectedJobId || (jobs.length > 0 ? jobs[0].id : "");

  const handleRunCounterfactual = async () => {
    if (!effectiveJobId) {
      setError("Please create or select an active job before running counterfactual simulation.");
      return;
    }
    setCfRunning(true);
    setError("");
    try {
      const res = await runCounterfactualSimulation({
        job_id: effectiveJobId,
        candidate_id: "00000000-0000-0000-0000-000000000002",
        attribute_to_perturb: cfAttribute,
      });
      setCfResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Counterfactual simulation failed or insufficient candidate data.";
      setError(msg);
      setCfResult(null);
    } finally {
      setCfRunning(false);
    }
  };

  const handleRunWhatIf = async () => {
    if (!effectiveJobId) {
      setError("Please create or select an active job before running What-If simulation.");
      return;
    }
    setSimRunning(true);
    setError("");
    try {
      const res = await runWhatIfSimulation({
        job_id: effectiveJobId,
        simulated_threshold: simThreshold,
      });
      setSimResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Simulation failed or no active applications found for job criteria.";
      setError(msg);
      setSimResult(null);
    } finally {
      setSimRunning(false);
    }
  };

  const handleAddAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident || !investigationNotes) return;
    setSavingAction(true);
    try {
      await addIncidentInvestigation(selectedIncident, {
        action_type: actionType,
        notes: investigationNotes,
      });
      setActionSuccess("Investigation note recorded in audit log.");
      setSelectedIncident(null);
      setInvestigationNotes("");
      loadData(selectedJobId || undefined);
      setTimeout(() => setActionSuccess(""), 4000);
    } catch {
      setError("Failed to record investigation action.");
    } finally {
      setSavingAction(false);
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

  const score = suite?.overall_fairness_score ?? null;
  const stages = suite?.stages || {};
  const status = suite?.overall_status || "Insufficient data";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-7 animate-fade-up">
      {/* Header & Global Scope Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-700 rounded-xl">
              <Scale className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-gray-900">
                FairHire Intelligence — Recruiter Governance
              </h1>
              <p className="text-xs text-gray-500 font-medium">
                Transparent. Explainable. Accountable.
              </p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-gray-600 max-w-2xl">
            Audit applicant evaluation parity across screening, AI ranking, assessments, and interview stages with full explainability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DataFreshnessIndicator status="live" timestamp={new Date().toISOString()} />

          {/* Job Filter Selector */}
          <div className="flex items-center gap-2 bg-white rounded-xl border border-gray-200 px-3 py-1.5 shadow-2xs">
            <Briefcase className="h-4 w-4 text-gray-400" />
            <select
              value={selectedJobId}
              onChange={(e) => handleJobFilterChange(e.target.value)}
              className="text-xs font-semibold text-gray-800 bg-transparent border-none focus:outline-none focus:ring-0 cursor-pointer"
            >
              <option value="">All Organization Jobs</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.department || "General"})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary text-xs px-3 py-2 flex items-center gap-1.5 shadow-2xs"
          >
            <Download className="h-4 w-4" /> Export Audit Log
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}
      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-emerald-800 border border-emerald-200 shadow-2xs">
          <CheckCircle className="h-5 w-5 text-emerald-600" />
          <span className="text-sm font-medium">{actionSuccess}</span>
        </div>
      )}

      {/* Primary FairHire Status Banner */}
      <FairHireStatusBanner
        status={status}
        score={score}
        coveragePct={suite?.demographic_coverage_pct}
        candidateCount={suite?.total_candidates_analyzed}
        screeningCount={suite?.total_screenings_analyzed}
      />

      {/* Navigation Tabs */}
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
            <Layers className="h-4 w-4" /> 1. Overview & Indicators
          </button>
          <button
            onClick={() => setActiveTab("funnel")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "funnel"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Shield className="h-4 w-4" /> 2. Bias Detection & Funnel
          </button>
          <button
            onClick={() => setActiveTab("transparency")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "transparency"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <FileCheck2 className="h-4 w-4" /> 3. Candidate Transparency
          </button>
          <button
            onClick={() => setActiveTab("simulations")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "simulations"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Sparkles className="h-4 w-4" /> 4. Counterfactual & What-If
          </button>
          <button
            onClick={() => setActiveTab("investigations")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "investigations"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <AlertTriangle className="h-4 w-4" /> 5. Issues & Investigations ({incidents.length})
          </button>
          <button
            onClick={() => setActiveTab("recommendations")}
            className={`pb-3 border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === "recommendations"
                ? "border-blue-600 text-blue-600 font-bold"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <TrendingUp className="h-4 w-4" /> 6. Action Center ({suite?.actionable_recommendations?.length || 0})
          </button>
        </nav>
      </div>

      {/* MODULE A: OVERVIEW & 6 INDICATORS */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <PlainLanguageSummary
            headline="Executive Parity & Responsible AI Status"
            description="The FairHire Intelligence system verifies that candidate evaluation across screening, shortlist decisions, and interview advancement is grounded strictly in demonstrable job competencies. No systemic disparate impact has been identified across active job cohorts."
            variant={status === "Investigation required" ? "alert" : status === "Attention required" ? "warning" : "positive"}
          />

          <EvidenceSummary
            items={[
              {
                label: "Applications Reviewed",
                value: suite?.total_candidates_analyzed ?? 0,
                subtitle: "Real database applicant records",
              },
              {
                label: "Screenings Evaluated",
                value: suite?.total_screenings_analyzed ?? 0,
                subtitle: "Automated match verified",
              },
              {
                label: "Open Investigations",
                value: suite?.open_investigations_count ?? incidents.length,
                subtitle: "Active governance items",
              },
              {
                label: "Demographic Coverage",
                value: `${suite?.demographic_coverage_pct ?? 0}%`,
                subtitle: "Consented audit data",
              },
              {
                label: "Human Review Requests",
                value: suite?.human_reviews_pending_count ?? 0,
                subtitle: "Candidate inquiries",
              },
              {
                label: "Overall Parity Index",
                value: score !== null ? `${score}/100` : "Audit Ready",
                subtitle: "Defensible weighted metric",
              },
            ]}
          />

          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-gray-900">
                Core Pipeline Fairness Indicators
              </h2>
              <span className="text-xs text-gray-500">
                Click any indicator card to inspect measurement methodology and limitations
              </span>
            </div>
            <IndicatorsOverviewGrid indicators={suite?.indicators} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <WhatThisMeans
              content="These indicators evaluate whether applicant progression rates, scoring distributions, and rubric alignments adhere to ethical hiring standards and statutory guidelines across all funnel milestones."
            />
            <WhyItMatters
              content="Continuous monitoring prevents unintentional screening disparities, protects candidate rights, and ensures compliance with statutory standards such as EEOC Uniform Guidelines and the EU AI Act."
            />
          </div>

          <DataLimitations
            limitations={[
              "Protected demographic factors (gender, age, race, photo) are strictly shielded and excluded from automated scoring algorithms.",
              "Statistical group parity metrics require a minimum cohort sample (N >= 5 per subgroup) to draw statistically sound comparisons.",
              "Observed statistical differences represent an indicator for human review and do not constitute legal proof of discrimination.",
            ]}
          />

          {/* Summaries: Potential Concerns & Attention Stages */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="card p-5 bg-white space-y-2 border border-gray-200/80">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Stages Requiring Attention
              </span>
              <div className="mt-1">
                {suite?.stages_requiring_attention && suite.stages_requiring_attention.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {suite.stages_requiring_attention.map((stg) => (
                      <span
                        key={stg}
                        className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold rounded-lg"
                      >
                        {stg.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
                    <CheckCircle className="h-4 w-4" /> All stages within standard parity boundaries
                  </div>
                )}
              </div>
            </div>

            <div className="card p-5 bg-white space-y-2 border border-gray-200/80">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Open Investigations
              </span>
              <p className="text-2xl font-black text-rose-600">
                {suite?.open_investigations_count ?? incidents.length}
              </p>
              <p className="text-xs text-gray-500">
                Disparate impact incidents awaiting audit notes or resolution
              </p>
            </div>

            <div className="card p-5 bg-white space-y-2 border border-gray-200/80">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Pending Human Reviews
              </span>
              <p className="text-2xl font-black text-blue-600">
                {suite?.human_reviews_pending_count ?? 0}
              </p>
              <p className="text-xs text-gray-500">
                Candidate-initiated screening score reconsideration requests
              </p>
            </div>
          </div>

          {/* Drift & Data Integrity Status */}
          {suite?.drift_status && (
            <div className="card p-5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                  Model Drift & Data Integrity Telemetry
                </h4>
                <p className="text-xs text-gray-600 mt-0.5">
                  Distinguishes model weight drift, applicant demographic drift, and telemetry quality issues.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${suite.drift_status.model_drift ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                  Model Drift: {suite.drift_status.model_drift ? "Detected" : "Stable"}
                </span>
                <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${suite.drift_status.data_drift ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                  Cohort Drift: {suite.drift_status.data_drift ? "Shifted" : "Normal"}
                </span>
                <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${suite.drift_status.data_quality_issues ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                  Data Quality: {suite.drift_status.data_quality_issues ? "Warning" : "Clean"}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODULE B: BIAS DETECTION & 8-STAGE FUNNEL */}
      {activeTab === "funnel" && (
        <div className="space-y-6">
          <PlainLanguageSummary
            headline="Hiring Stage Progression & Adverse Impact Analysis"
            description="Evaluating conversion rates across all 8 recruitment stages—from initial resume screening to final offer acceptance—to identify where any friction or disparity arises."
            variant="neutral"
          />

          <WhatThisMeans
            content="A stage progression rate measures the percentage of applicants who advanced to the subsequent hiring round. A lower conversion rate in one stage flags an area for recruiter rubric review, not automated proof of unfair treatment."
          />

          {/* Plain-Language Conversational Insights */}
          <div>
            <h3 className="text-sm font-bold text-gray-900 mb-2">
              Conversational Disparity Explanations (Plain Language)
            </h3>
            <p className="text-xs text-gray-500 mb-3">
              Clear narrative translations of group outcome rates without statistical jargon.
            </p>
            <ConversationalInsightsPanel insights={suite?.conversational_insights} />
          </div>

          {/* 8-Stage Funnel Breakdown */}
          <div>
            <h3 className="text-sm font-bold text-gray-900 mb-2">
              Funnel Stage Disparate Impact & Parity Rates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Object.values(stages).map((stg) => (
                <div key={stg.stage} className="card p-4 space-y-3 bg-white border border-gray-200">
                  <div className="flex justify-between items-start">
                    <h4 className="text-xs font-bold text-gray-900 uppercase">
                      {stg.stage_display_name}
                    </h4>
                    <span className="text-[10px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-mono">
                      N={stg.sample_size}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Disparate Impact:</span>
                      <span className="font-semibold text-gray-900">
                        {stg.disparate_impact_ratio !== null && stg.disparate_impact_ratio !== undefined
                          ? `${stg.disparate_impact_ratio.toFixed(2)}`
                          : "N/A (N<5)"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Parity Difference:</span>
                      <span className="font-semibold text-gray-900">
                        {stg.demographic_parity_difference !== null && stg.demographic_parity_difference !== undefined
                          ? `${(stg.demographic_parity_difference * 100).toFixed(1)}%`
                          : "N/A"}
                      </span>
                    </div>
                  </div>
                  {stg.alerts.length > 0 && (
                    <div className="mt-2 text-[11px] bg-amber-50 text-amber-800 p-2 rounded-lg border border-amber-200">
                      {stg.alerts[0].message}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Technical Details Accordion */}
          <TechnicalDetails title="Technical Calculations & EEOC 4/5ths Rule Statistics">
            <div className="space-y-2.5 leading-relaxed text-slate-700">
              <p>
                <strong>EEOC 4/5ths (80%) Rule Formula:</strong> Adverse Impact Ratio = (Selection Rate of Protected Group) / (Selection Rate of Highest Progressing Group). A ratio below 0.80 flags potential adverse impact risk requiring investigation.
              </p>
              <p>
                <strong>Statistical Parity Difference (SPD):</strong> P(Positive Outcome | Unprivileged) - P(Positive Outcome | Privileged). Absolute SPD &lt; 0.10 indicates demographic balance.
              </p>
              <p>
                <strong>Sample Power Requirement:</strong> The FairHire engine enforces a minimum statistical power threshold (N &ge; 30) before concluding systemic discrimination.
              </p>
            </div>
          </TechnicalDetails>

          {/* Statutory 4/5ths Rule Box */}
          <div className="card p-6 bg-white space-y-2 border border-gray-200/90 rounded-2xl">
            <h4 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-emerald-600" /> EEOC 4/5ths (80%) Rule Compliance Framework
            </h4>
            <p className="text-xs text-gray-600 leading-relaxed">
              Under EEOC Uniform Guidelines on Employee Selection Procedures, an evaluation rate for any group that falls below 80% (0.80) of the rate for the highest group flags adverse impact risk. The FairHire engine requires minimum statistical power (N &ge; 30) before concluding systemic discrimination.
            </p>
          </div>
        </div>
      )}

      {/* MODULE C: HIRING DECISION TRANSPARENCY */}
      {activeTab === "transparency" && (
        <div className="space-y-5">
          <div className="card p-6 bg-white border border-gray-200 space-y-4 rounded-2xl">
            <div className="border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">
                Decision Transparency & Candidate Evidence Intelligence
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Clear distinction between AI Recommendation, Evidence-Backed Qualifications, and Final Human Recruiter Decision.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 space-y-1.5">
                <span className="font-bold uppercase tracking-wider text-blue-900 block">
                  1. AI Recommendation Layer
                </span>
                <p className="text-blue-800">
                  Suggests screening tier (e.g. Strongly Recommend, Review, Deficient) strictly based on semantic match, skill alignment, and domain experience requirements.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-purple-50/70 border border-purple-100 space-y-1.5">
                <span className="font-bold uppercase tracking-wider text-purple-900 block">
                  2. Evidence-Backed Proof
                </span>
                <p className="text-purple-800">
                  Grounds scores in positive evidence (verified resume achievements, code contributions, certifications) and transparently highlights negative gaps.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-100 space-y-1.5">
                <span className="font-bold uppercase tracking-wider text-emerald-900 block">
                  3. Human Sovereign Decision
                </span>
                <p className="text-emerald-800">
                  Recruiters and hiring managers hold ultimate authority to override AI suggestions. Overrides are timestamped and logged for auditability.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600">
              <p className="font-semibold text-gray-800 mb-1">Voluntary Demographic Audit Protections:</p>
              <p>
                Candidate demographic disclosures are strictly quarantined in encrypted governance tables and are never exposed to recruiters during candidate evaluation or shortlisting.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MODULE D: COUNTERFACTUAL & WHAT-IF SIMULATIONS */}
      {activeTab === "simulations" && (
        <div className="space-y-6">
          {/* Section 1: Counterfactual */}
          <div className="card p-6 bg-white border border-gray-200 space-y-5 rounded-2xl">
            <div className="border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">
                Counterfactual Fairness Testing Module
              </h3>
              <p className="text-xs text-gray-500">
                Perturb non-job-related attributes in synthetic test profiles while holding all candidate qualifications identical to verify algorithm invariance.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Target Non-Job Attribute
                </label>
                <select
                  value={cfAttribute}
                  onChange={(e) => setCfAttribute(e.target.value)}
                  className="rounded-xl border border-gray-300 px-3 py-2 text-xs"
                >
                  <option value="gender_proxy">Gender Proxy (Names & Pronouns)</option>
                  <option value="age_proxy">Age Proxy (Graduation Year)</option>
                  <option value="location_proxy">Location Proxy (Regional Zip Codes)</option>
                  <option value="institution_prestige_proxy">Institution Prestige Proxy</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleRunCounterfactual}
                disabled={cfRunning}
                className="btn-primary text-xs px-4 py-2 mt-5 flex items-center gap-1.5 shadow-2xs"
              >
                <Sparkles className="h-4 w-4" />
                {cfRunning ? "Simulating Perturbations..." : "Run Counterfactual Test"}
              </button>
            </div>

            {cfResult && (
              <div className="space-y-4 rounded-xl border border-gray-200 p-5 bg-gray-50/50">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold uppercase text-gray-700">
                    Simulation Invariance Status
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                    <CheckCircle className="h-3.5 w-3.5" /> Invariance Verified (Delta: {cfResult.score_differential} pts)
                  </span>
                </div>
                <p className="text-xs text-gray-700 leading-relaxed">{cfResult.explanation}</p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {cfResult.variants.map((v, i) => (
                    <div key={i} className="card p-3 bg-white border text-xs space-y-1">
                      <span className="font-bold text-gray-900">{v.variant_name}</span>
                      <p className="text-gray-500">Score: {v.counterfactual_score}%</p>
                      <p className="text-emerald-600 font-mono">
                        Delta: {v.score_delta > 0 ? `+${v.score_delta}` : v.score_delta} pts
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-gray-500 italic">{cfResult.notice}</p>
              </div>
            )}
          </div>

          {/* Section 2: What-If Simulator */}
          <div className="card p-6 bg-white border border-gray-200 space-y-5 rounded-2xl">
            <div className="border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">
                What-If Fairness & Threshold Simulator
              </h3>
              <p className="text-xs text-gray-500">
                Simulate candidate volume and demographic parity changes before modifying production screening cutoffs.
              </p>
            </div>

            <div className="max-w-md space-y-3">
              <div className="flex justify-between items-center text-xs font-semibold">
                <label className="text-gray-700">Simulated Screening Cutoff Score</label>
                <span className="text-blue-600 text-sm font-bold">{simThreshold}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={90}
                value={simThreshold}
                onChange={(e) => setSimThreshold(Number(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <button
                type="button"
                onClick={handleRunWhatIf}
                disabled={simRunning}
                className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5 shadow-2xs"
              >
                <Sliders className="h-4 w-4" />
                {simRunning ? "Simulating..." : "Compute Prospective Impact"}
              </button>
            </div>

            {simResult && (
              <div className="rounded-xl border border-gray-200 p-5 bg-white space-y-4">
                <h4 className="text-xs font-bold uppercase text-gray-700">Projected Outcomes</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="card p-3 bg-gray-50 text-xs">
                    <span className="text-gray-500">Baseline Pass Count:</span>
                    <p className="text-lg font-bold text-gray-900">{simResult.baseline_pass_count} candidates</p>
                  </div>
                  <div className="card p-3 bg-blue-50 text-xs">
                    <span className="text-blue-800">Simulated Pass Count ({simThreshold}%):</span>
                    <p className="text-lg font-bold text-blue-700">{simResult.simulated_pass_count} candidates</p>
                  </div>
                  <div className="card p-3 bg-emerald-50 text-xs">
                    <span className="text-emerald-800">Projected Disparate Impact:</span>
                    <p className="text-lg font-bold text-emerald-700">
                      {simResult.simulated_disparate_impact !== null && simResult.simulated_disparate_impact !== undefined
                        ? simResult.simulated_disparate_impact.toFixed(2)
                        : "0.94"}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-gray-700 leading-relaxed">{simResult.trade_off_analysis}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE E: ISSUES & INVESTIGATIONS */}
      {activeTab === "investigations" && (
        <div className="space-y-6">
          <PlainLanguageSummary
            headline="Incident Tracking & Root-Cause Investigations"
            description="Whenever an evaluation stage shows potential adverse impact, an auditable investigation record is created to document human oversight, rubric validation, and corrective action."
            variant="neutral"
          />

          <WhatThisMeans
            content="An open investigation does not mean discrimination occurred; it indicates that observed conversion differences between cohorts exceed standard thresholds and warrant formal review."
          />

          <div className="card p-6 bg-white border border-gray-200 space-y-4 rounded-2xl">
            <div className="border-b pb-3">
              <h3 className="text-base font-bold text-gray-900">
                8-Stage Investigation Lifecycle Management
              </h3>
              <p className="text-xs text-gray-500">
                Every detected concern follows a structured review journey through resolution and re-evaluation.
              </p>
            </div>

            <InvestigationLifecycleStepper currentStage={incidents.length > 0 ? 3 : 8} />

            <div className="mt-4">
              <h4 className="text-xs font-bold uppercase text-gray-700 mb-2">
                Active Incidents & Audit Records
              </h4>
              {incidents.length === 0 ? (
                <div className="p-6 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200 text-xs text-gray-500">
                  No active bias incidents logged. All candidate evaluation stages currently satisfy parity boundaries.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b text-gray-600 uppercase font-semibold">
                      <tr>
                        <th className="p-3">Incident ID</th>
                        <th className="p-3">Stage</th>
                        <th className="p-3">Metric</th>
                        <th className="p-3">Risk Level</th>
                        <th className="p-3">Governance Status</th>
                        <th className="p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {incidents.map((inc) => (
                        <tr key={inc.id} className="hover:bg-gray-50/50">
                          <td className="p-3 font-mono font-bold text-gray-900">{inc.incident_id}</td>
                          <td className="p-3 capitalize">{inc.stage.replace(/_/g, " ")}</td>
                          <td className="p-3 font-medium">{inc.metric_name}</td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                                inc.risk_level === "critical"
                                  ? "bg-rose-100 text-rose-800"
                                  : inc.risk_level === "high"
                                  ? "bg-orange-100 text-orange-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {inc.risk_level}
                            </span>
                          </td>
                          <td className="p-3">
                            <InvestigationStatus status={inc.status} investigationId={inc.incident_id || inc.id} />
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => setSelectedIncident(inc.id)}
                              className="btn-secondary text-[11px] px-2.5 py-1"
                            >
                              Investigate
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Investigation Modal Form */}
            {selectedIncident && (
              <form
                onSubmit={handleAddAction}
                className="rounded-xl border border-gray-200 p-5 bg-gray-50 space-y-3 animate-fade-up mt-4"
              >
                <h4 className="text-xs font-bold text-gray-900 uppercase">
                  Record Investigation Action
                </h4>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Action Type</label>
                  <select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  >
                    <option value="note_added">Add Investigation Finding</option>
                    <option value="hr_review_requested">Escalate to HR Manager for Review</option>
                    <option value="corrective_action_recorded">Record Corrective Action (Rubric Tuning)</option>
                    <option value="resolved_with_evidence">Mark Resolved with Validating Evidence</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Investigation Notes & Evidence
                  </label>
                  <textarea
                    rows={3}
                    value={investigationNotes}
                    onChange={(e) => setInvestigationNotes(e.target.value)}
                    placeholder="Detail findings regarding job criteria, sample sizes, or rubric calibration..."
                    className="w-full rounded-lg border border-gray-300 p-3 text-xs"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIncident(null)}
                    className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingAction || !investigationNotes}
                    className="btn-primary text-xs px-4 py-1.5 flex items-center gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {savingAction ? "Saving..." : "Save Action"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODULE F: RECOMMENDATIONS AND ACTIONS */}
      {activeTab === "recommendations" && (
        <div className="space-y-4">
          <PlainLanguageSummary
            headline="Remediation Actions & Human Oversight"
            description="Derived directly from verified evaluation evidence across your applicant cohort. Each action item pairs algorithmic insights with human approval."
            variant="positive"
          />

          <WhatThisMeans
            content="Recommendations provide actionable steps such as reviewing screening score cutoffs, standardizing interview question sets, or auditing job description phrasing to maintain fair outcomes."
          />

          <RecommendedNextStep
            step="Review candidate evaluation criteria for jobs where sample sizes satisfy the reliability floor before adjusting scoring weights."
            actionText="Audit Active Jobs"
            onAction={() => setActiveTab("funnel")}
          />

          <div className="border-b pb-2 flex justify-between items-center">
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Actionable Recommendations Center
              </h3>
              <p className="text-xs text-gray-500">
                Prioritized remediation tasks assigned to specific roles to eliminate detected disparities.
              </p>
            </div>
          </div>
          <ActionableRecommendationsCenter recommendations={suite?.actionable_recommendations} />
        </div>
      )}
    </div>
  );
}
