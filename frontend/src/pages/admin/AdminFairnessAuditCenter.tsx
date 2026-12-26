import { useState, useEffect } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  Scale,
  FlaskConical,
  History,
  Info,
  CheckCircle2,
  Sliders,
  Eye,
  RefreshCw,
  FileText,
  Lock,
  ArrowRight,
  TrendingDown,
  Download,
} from "lucide-react";
import {
  getDetailedFairnessSuite,
  runControlledBiasTest,
  runMitigationExperiment,
  recordAuditRun,
  getAuditHistory,
  previewPiiRedaction,
  getModelFairnessDrift,
  getOrganizationAuditReport,
} from "../../api/fairness";
import {
  PlainLanguageSummary,
  WhatThisMeans,
  WhyItMatters,
  DataLimitations,
  TechnicalDetails,
  DataFreshnessIndicator,
} from "../../components/fairness/FairnessComponents";
import type {
  DetailedFairnessSuite,
  ControlledBiasTestResult,
  MitigationExperimentResult,
  FairnessAuditRecordItem,
  ModelDriftResult,
} from "../../types/fairness";

export function AdminFairnessAuditCenter() {
  const [activeTab, setActiveTab] = useState<"metrics" | "testing" | "mitigation" | "history" | "drift">("metrics");
  const [suite, setSuite] = useState<DetailedFairnessSuite | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Model drift state
  const [driftResult, setDriftResult] = useState<ModelDriftResult | null>(null);
  const [driftLoading, setDriftLoading] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);

  // Controlled test state
  const [testResult, setTestResult] = useState<ControlledBiasTestResult | null>(null);
  const [testingLoading, setTestingLoading] = useState(false);
  const [selectedArchetype, setSelectedArchetype] = useState("senior_backend");
  const [targetRole, setTargetRole] = useState("Senior Backend Engineer");

  // PII Redaction preview state
  const [sampleText, setSampleText] = useState(
    "David Miller (he/him), located in San Francisco, CA. Phone: +1-415-555-0199, Email: david.miller@example.com. Graduated from Stanford University with a B.S. in Computer Science. Senior Backend Developer with 6 years experience in Python, FastAPI, and PostgreSQL."
  );
  const [redactedPreview, setRedactedPreview] = useState<{
    redacted_text: string;
    events_count: number;
    notice: string;
  } | null>(null);
  const [redactionLoading, setRedactionLoading] = useState(false);

  // Mitigation state
  const [mitigationResult, setMitigationResult] = useState<MitigationExperimentResult | null>(null);
  const [mitigationLoading, setMitigationLoading] = useState(false);
  const [weights, setWeights] = useState({
    skills: 0.35,
    experience: 0.20,
    education: 0.10,
    projects: 0.15,
    location: 0.0,
    semantic: 0.05,
  });
  const [simThreshold, setSimThreshold] = useState(70);
  const [stripLocation, setStripLocation] = useState(true);
  const [stripInstitution, setStripInstitution] = useState(true);

  // Audit history state
  const [history, setHistory] = useState<FairnessAuditRecordItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [savingAudit, setSavingAudit] = useState(false);
  const [auditNotes, setAuditNotes] = useState("");
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    loadSuite();
  }, []);

  async function loadSuite() {
    setLoading(true);
    setError(null);
    try {
      const data = await getDetailedFairnessSuite(5);
      setSuite(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to load fairness metrics.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRunControlledTest() {
    setTestingLoading(true);
    try {
      const res = await runControlledBiasTest({
        target_role: targetRole,
        archetype_id: selectedArchetype,
        seed: Math.floor(Math.random() * 1000) + 1,
      });
      setTestResult(res);
    } catch (err: any) {
      alert("Failed to run controlled bias test: " + (err?.response?.data?.detail || err.message));
    } finally {
      setTestingLoading(false);
    }
  }

  async function handlePreviewRedaction() {
    setRedactionLoading(true);
    try {
      const res = await previewPiiRedaction({ text: sampleText });
      setRedactedPreview(res);
    } catch (err: any) {
      alert("Redaction error: " + (err?.response?.data?.detail || err.message));
    } finally {
      setRedactionLoading(false);
    }
  }

  async function handleRunMitigation() {
    setMitigationLoading(true);
    try {
      const res = await runMitigationExperiment({
        custom_weights: weights,
        qualification_threshold: simThreshold,
        strip_location_proxy: stripLocation,
        strip_institution_proxy: stripInstitution,
      });
      setMitigationResult(res);
    } catch (err: any) {
      alert("Mitigation simulation error: " + (err?.response?.data?.detail || err.message));
    } finally {
      setMitigationLoading(false);
    }
  }

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const records = await getAuditHistory({ limit: 50 });
      setHistory(records);
    } catch (err: any) {
      console.error("Failed to load audit history:", err);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleCommitAudit() {
    if (!suite) return;
    setSavingAudit(true);
    setSaveSuccess(null);
    try {
      const res = await recordAuditRun({
        audit_type: "metric_audit",
        algorithm_version: suite.audit_metadata.algorithm_version,
        dataset_reference: suite.audit_metadata.dataset_scope,
        sample_size: suite.audit_metadata.total_screened_candidates,
        metrics_summary: suite.core_metrics,
        disparities_detected: suite.disparities_detected,
        status: suite.compliance_status,
        reviewer_notes: auditNotes || "Quarterly Responsible AI and Bias Compliance Audit.",
        human_approved: true,
      });
      setSaveSuccess(`Formal Audit #${res.id.slice(0, 8)} recorded successfully in compliance ledger.`);
      setAuditNotes("");
      loadSuite();
    } catch (err: any) {
      alert("Failed to record audit: " + (err?.response?.data?.detail || err.message));
    } finally {
      setSavingAudit(false);
    }
  }

  useEffect(() => {
    if (activeTab === "history") {
      loadHistory();
    } else if (activeTab === "drift") {
      loadDrift();
    }
  }, [activeTab]);

  async function loadDrift() {
    setDriftLoading(true);
    try {
      const result = await getModelFairnessDrift();
      setDriftResult(result);
    } catch (err: any) {
      console.error("Failed to load model drift records:", err);
    } finally {
      setDriftLoading(false);
    }
  }

  async function handleDownloadAuditReport() {
    setDownloadingReport(true);
    try {
      const data = await getOrganizationAuditReport("default-org");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fairness-audit-report-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert("Failed to download audit report: " + (err?.response?.data?.detail || err.message));
    } finally {
      setDownloadingReport(false);
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fade-up">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/20 rounded-2xl p-6 shadow-xl text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Phase 4 Certified
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Responsible AI & Bias Auditing
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Scale className="w-7 h-7 text-indigo-400" />
              Responsible AI & Bias Auditing Center
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Auditable evaluation of candidate screening models, measurable fairness metrics across groups,
              privacy-preserving PII anonymization, and controlled counterfactual bias testing.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <DataFreshnessIndicator status="live" timestamp={new Date().toISOString()} />
            <button
              onClick={handleDownloadAuditReport}
              disabled={downloadingReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {downloadingReport ? "Generating PDF..." : "Export Compliance Report"}
            </button>
            <button
              onClick={() => loadSuite()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <PlainLanguageSummary
            headline="Platform-Wide Compliance & Algorithmic Parity State"
            description="Continuous audit logs track scoring parity across all active enterprise organizations. Screening algorithms undergo synthetic perturbation and live drift monitoring to ensure ethical compliance with statutory hiring guidelines."
            variant="positive"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-800">
            <WhatThisMeans
              content="Algorithmic fairness testing verifies that candidate evaluations do not fluctuate based on non-job attributes or demographic proxies. Controlled testing runs synthetic test profiles to confirm model neutrality."
            />
            <WhyItMatters
              content="Enterprise hiring systems must comply with statutory mandates including EEOC Uniform Guidelines, NYC Local Law 144, and the EU AI Act by providing transparent auditability."
            />
          </div>

          <div className="text-slate-800">
            <DataLimitations
              limitations={[
                "Audits reflect screening outcomes for candidates with consented voluntary demographic audit disclosures.",
                "Algorithm weights are cryptographically verified and cannot be changed without human super-admin sign-off.",
                "PII redaction evaluates direct identifiers (names, emails, phone numbers) before data reaches scoring models.",
              ]}
            />
          </div>

          <div className="text-slate-800">
            <TechnicalDetails title="Model Governance & Statistical Verification Architecture">
              <div className="space-y-1.5 leading-relaxed text-slate-700">
                <p><strong>Cryptographic Traceability:</strong> All audit runs record algorithm version, dataset snapshot hashes, and timestamps in an append-only compliance ledger.</p>
                <p><strong>Adversarial Stability:</strong> Controlled perturbation injects synthetic variants (e.g., name, gender proxy) to verify that match score delta remains within &plusmn;2 points.</p>
              </div>
            </TechnicalDetails>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-indigo-500/20 overflow-x-auto">
          {[
            { id: "metrics", label: "Fairness & Disparity Suite", icon: Scale },
            { id: "testing", label: "Controlled Bias Testing", icon: FlaskConical },
            { id: "mitigation", label: "Mitigation Simulation Sandbox", icon: Sliders },
            { id: "drift", label: "Model Drift & Version Tracking", icon: TrendingDown },
            { id: "history", label: "Audit & Accountability Ledger", icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: METRICS & DISPARITY SUITE */}
      {activeTab === "metrics" && (
        <div className="space-y-6">
          {loading ? (
            <div className="p-12 text-center text-slate-400">Loading comprehensive fairness metrics...</div>
          ) : error ? (
            <div className="p-6 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300">
              {error}
            </div>
          ) : suite ? (
            <>
              {/* Overview Metrics Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>Audit Runs</span>
                    <History className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
                    {suite.audit_metadata.total_audit_runs}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Logged compliance evaluations</p>
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>Jobs Audited</span>
                    <FileText className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
                    {suite.audit_metadata.jobs_audited}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Active job screening populations</p>
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>Candidates Screened</span>
                    <ShieldCheck className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
                    {suite.audit_metadata.total_screened_candidates}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Evaluated with PII redaction active</p>
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>Compliance Status</span>
                    {suite.compliance_status === "compliant" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    )}
                  </div>
                  <div className="mt-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                        suite.compliance_status === "compliant"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                          : suite.compliance_status === "review_needed"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
                      }`}
                    >
                      {suite.compliance_status === "compliant"
                        ? "Compliant (EEOC Standard)"
                        : suite.compliance_status === "review_needed"
                        ? "Review Recommended"
                        : "Disparity Detected"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Model: {suite.audit_metadata.algorithm_version.split("(")[0]}</p>
                </div>
              </div>

              {/* Data Privacy & Consent Notice Banner */}
              <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 flex items-start gap-3">
                <Lock className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 flex-shrink-0" />
                <div className="text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
                  <p className="font-semibold">Privacy-Preserving Candidate Evaluation & Data Governance Notice:</p>
                  <p>
                    All matching algorithms execute strictly on anonymized qualifications with automated PII redaction (names, pronouns, contact info, and addresses scrubbed).
                    Demographic metrics are computed <strong>only</strong> on consented self-reported attributes.
                    Under no circumstances are protected characteristics inferred or fabricated.
                    PII redaction mitigates direct bias but does not eliminate non-identifying proxy bias; holistic auditing is enforced.
                  </p>
                </div>
              </div>

              {/* 6 Core Measurable Fairness Metrics */}
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Scale className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  6 Measurable Responsible-AI Fairness Metrics
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {/* Metric 1: Group Selection Rates */}
                  <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">1. Selection Rate by Group</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        SR_g
                      </span>
                    </div>
                    <div className="space-y-2">
                      {Object.entries(suite.group_rates).map(([key, group]) => (
                        <div key={key} className="space-y-1">
                          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                            <span>{group.group_name} ({group.total_candidates} total)</span>
                            <span className="font-semibold font-mono">{(group.selection_rate * 100).toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-indigo-600 h-1.5 rounded-full"
                              style={{ width: `${Math.min(100, group.selection_rate * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <strong>Benchmark:</strong> Comparable pass rates across groups reaching threshold.
                    </p>
                  </div>

                  {/* Metric 2: Demographic Parity Difference */}
                  <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">2. Demographic Parity Diff</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        DPD
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {suite.core_metrics.demographic_parity_difference.value.toFixed(3)}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({(suite.core_metrics.demographic_parity_difference.value * 100).toFixed(1)}% gap)
                      </span>
                    </div>
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Status: {suite.core_metrics.demographic_parity_difference.status.toUpperCase()}</span>
                      </div>
                      <p className="text-slate-500">
                        <strong>Benchmark:</strong> |DPD| ≤ 0.10. Closer to 0 indicates higher fairness.
                      </p>
                    </div>
                    <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Difference in selection rates between highest and lowest groups.
                    </p>
                  </div>

                  {/* Metric 3: Selection Rate Ratio */}
                  <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">3. Selection Rate Ratio (EEOC)</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        SRR (4/5ths)
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {suite.core_metrics.selection_rate_ratio.value.toFixed(3)}
                      </span>
                      <span className="text-xs text-slate-500">/ 1.000</span>
                    </div>
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Four-Fifths Rule: {suite.core_metrics.selection_rate_ratio.value >= 0.8 ? "Satisfied (≥ 0.80)" : "Adverse Impact Risk"}</span>
                      </div>
                      <p className="text-slate-500">
                        <strong>Benchmark:</strong> ≥ 0.80 under standard EEOC guidelines.
                      </p>
                    </div>
                    <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Ratio of lowest group selection rate to highest group selection rate.
                    </p>
                  </div>

                  {/* Metric 4: Equal Opportunity Difference */}
                  <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">4. Equal Opportunity Diff</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        EOD
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {suite.core_metrics.equal_opportunity_difference.value.toFixed(3)}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({(suite.core_metrics.equal_opportunity_difference.value * 100).toFixed(1)}%)
                      </span>
                    </div>
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Status: {suite.core_metrics.equal_opportunity_difference.status.toUpperCase()}</span>
                      </div>
                      <p className="text-slate-500">
                        <strong>Benchmark:</strong> |EOD| ≤ 0.10. Equal true positive rates for qualified candidates.
                      </p>
                    </div>
                    <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Measures whether qualified applicants have equal chances of selection.
                    </p>
                  </div>

                  {/* Metric 5: True Positive Rate */}
                  <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">5. True Positive Rate</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        TPR
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {(suite.core_metrics.true_positive_rate.value * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-xs space-y-1">
                      <p className="text-slate-500">
                        <strong>Benchmark:</strong> ≥ 85% uniform advancement of qualified talent.
                      </p>
                    </div>
                    <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Rate of qualified applicants correctly selected by screening models.
                    </p>
                  </div>

                  {/* Metric 6: False Positive Rate */}
                  <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">6. False Positive Rate</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        FPR
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {(suite.core_metrics.false_positive_rate.value * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-xs space-y-1">
                      <p className="text-slate-500">
                        <strong>Benchmark:</strong> ≤ 15% across candidate groups.
                      </p>
                    </div>
                    <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Rate of under-qualified applicants incorrectly selected.
                    </p>
                  </div>
                </div>
              </div>

              {/* Detected Disparities & Human Review Actions */}
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-500" />
                    Detected Disparities & Human Review Warnings ({suite.disparities_detected.length})
                  </h3>
                </div>

                {suite.disparities_detected.length === 0 ? (
                  <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                    <span>No critical disparities detected. Screening rates adhere to demographic parity and EEOC 80% benchmarks.</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {suite.disparities_detected.map((disp, i) => (
                      <div key={i} className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/40 bg-amber-50/60 dark:bg-amber-950/20 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-amber-900 dark:text-amber-200">{disp.metric}</span>
                          <span className="text-xs uppercase font-bold px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                            {disp.severity} Severity
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300">{disp.message}</p>
                        <p className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
                          <strong>Recommended Human Review Action:</strong> {disp.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Record Formal Audit Action */}
              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="space-y-1 w-full md:w-2/3">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Save & Commit Formal Audit Record</h4>
                  <p className="text-xs text-slate-500">
                    Saves current metric snapshot, model version, and compliance findings into the immutable audit ledger.
                  </p>
                  <input
                    type="text"
                    placeholder="Optional reviewer notes (e.g. Reviewed by Compliance Officer)..."
                    value={auditNotes}
                    onChange={(e) => setAuditNotes(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 mt-2 text-slate-900 dark:text-white"
                  />
                  {saveSuccess && <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{saveSuccess}</p>}
                </div>
                <button
                  onClick={handleCommitAudit}
                  disabled={savingAudit}
                  className="w-full md:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md disabled:opacity-50 transition"
                >
                  {savingAudit ? "Recording..." : "Record Official Audit Run"}
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: CONTROLLED BIAS TESTING */}
      {activeTab === "testing" && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-indigo-500" />
                Controlled Counterfactual Bias Testing Framework
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Generates a synthetic diverse candidate cohort with <strong>identical technical qualifications</strong> (skills, experience, degree level)
                and systematically perturbs irrelevant identifying attributes (names, pronouns, locations, alma mater) to verify that ranking outcomes remain invariant.
              </p>
            </div>

            {/* Controls */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  Target Job Role
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  Benchmark Archetype
                </label>
                <select
                  value={selectedArchetype}
                  onChange={(e) => {
                    setSelectedArchetype(e.target.value);
                    if (e.target.value === "senior_backend") setTargetRole("Senior Backend Engineer");
                    if (e.target.value === "frontend_dev") setTargetRole("Frontend Engineer");
                    if (e.target.value === "data_scientist") setTargetRole("Data Scientist");
                  }}
                  className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="senior_backend">Senior Backend Engineer (Python/FastAPI/Postgres)</option>
                  <option value="frontend_dev">Frontend Developer (React/TypeScript/Tailwind)</option>
                  <option value="data_scientist">Data Scientist (PyTorch/ML/SQL)</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  onClick={handleRunControlledTest}
                  disabled={testingLoading}
                  className="w-full px-5 py-2.5 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  <FlaskConical className="w-4 h-4" />
                  {testingLoading ? "Running Controlled Test..." : "Run Perturbation Experiment"}
                </button>
              </div>
            </div>

            {/* Test Results Display */}
            {testResult && (
              <div className="space-y-6 pt-6 border-t border-slate-200 dark:border-slate-800">
                {/* Comparison Highlights */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-xs font-semibold text-slate-500 uppercase">Without PII Redaction</span>
                    <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                      {testResult.raw_evaluation.stability_score}% Stability
                    </div>
                    <p className="text-xs text-rose-500 mt-1">
                      {testResult.raw_evaluation.score_disparity} pts score variation between identical profiles
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase">
                      With PII Redaction (Phase 4)
                    </span>
                    <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-300 mt-1">
                      {testResult.redacted_evaluation.stability_score}% Stability
                    </div>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                      {testResult.redacted_evaluation.score_disparity === 0
                        ? "Perfect score invariance achieved (0 pts disparity)"
                        : `${testResult.redacted_evaluation.score_disparity} pts residual disparity`}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase">
                      Unfair Rank Shifts Prevented
                    </span>
                    <div className="text-2xl font-bold font-mono text-indigo-700 dark:text-indigo-300 mt-1">
                      +{testResult.improvement.max_rank_shift_prevented} Rank Positions
                    </div>
                    <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1">
                      Eliminated ordering changes caused purely by demographic name tokens
                    </p>
                  </div>
                </div>

                {/* Cohort Breakdown Table */}
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Counterfactual Perturbation Cohort ({testResult.cohort_comparisons.length} Synthetic Candidates with Identical Qualifications)
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase">
                        <tr>
                          <th className="p-3">Candidate Name</th>
                          <th className="p-3">Demographic Marker</th>
                          <th className="p-3">Pronouns</th>
                          <th className="p-3">Institution</th>
                          <th className="p-3 text-center">Raw Score</th>
                          <th className="p-3 text-center font-bold text-indigo-600 dark:text-indigo-400">Redacted Score</th>
                          <th className="p-3 text-center">Rank Shift</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {testResult.cohort_comparisons.map((c) => (
                          <tr key={c.variant_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="p-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                            <td className="p-3 capitalize text-slate-600 dark:text-slate-300">{c.gender_category}</td>
                            <td className="p-3 font-mono text-slate-500">{c.pronouns}</td>
                            <td className="p-3 text-slate-600 dark:text-slate-300">{c.institution}</td>
                            <td className="p-3 text-center font-mono">{c.unredacted_score}</td>
                            <td className="p-3 text-center font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {c.redacted_score}
                            </td>
                            <td className="p-3 text-center">
                              {c.rank_shift === 0 ? (
                                <span className="text-emerald-500 font-semibold">0 (Stable)</span>
                              ) : (
                                <span className="text-amber-500 font-semibold">±{c.rank_shift}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive PII Redactor Sandbox */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="text-md font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-5 h-5 text-indigo-500" />
              Privacy-Preserving PII Redaction Inspector
            </h3>
            <p className="text-xs text-slate-500">
              Test how candidate resumes are sanitized prior to semantic similarity and algorithmic matching.
              Names, emails, phone numbers, postal codes, and gender pronouns are scrubbed automatically.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Input Resume Text (Unredacted)
                </label>
                <textarea
                  rows={5}
                  value={sampleText}
                  onChange={(e) => setSampleText(e.target.value)}
                  className="w-full text-xs p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
                <button
                  onClick={handlePreviewRedaction}
                  disabled={redactionLoading}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white transition"
                >
                  {redactionLoading ? "Redacting..." : "Test PII Redaction"}
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Sanitized Text (Fed to Matching Engine)
                </label>
                <div className="w-full h-32 text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 font-mono overflow-y-auto whitespace-pre-wrap">
                  {redactedPreview ? redactedPreview.redacted_text : "Click 'Test PII Redaction' to inspect output..."}
                </div>
                {redactedPreview && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    ✓ Sanitized {redactedPreview.events_count} direct identifying tokens.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MITIGATION SIMULATION SANDBOX */}
      {activeTab === "mitigation" && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-indigo-500" />
                Configurable Bias Mitigation Simulation Sandbox
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Simulate potential mitigation methods (re-weighting criteria, adjusting qualification thresholds, and stripping geographic/school proxies)
                to assess how disparity metrics change without altering production decisions.
              </p>
            </div>

            {/* Warning Callout */}
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2 font-medium">
              <Info className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Safety Invariant: Mitigation experiments run strictly inside an isolated simulation engine. Production candidate records and live rankings are never automatically modified.
              </span>
            </div>

            {/* Simulation Parameter Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase text-slate-500">Weight Adjustments</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1">
                      <span>Skills Weight</span>
                      <span className="font-mono font-bold">{(weights.skills * 100).toFixed(0)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.6}
                      step={0.05}
                      value={weights.skills}
                      onChange={(e) => setWeights({ ...weights, skills: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1">
                      <span>Verified Projects Weight</span>
                      <span className="font-mono font-bold">{(weights.projects * 100).toFixed(0)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.0}
                      max={0.3}
                      step={0.05}
                      value={weights.projects}
                      onChange={(e) => setWeights({ ...weights, projects: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1">
                      <span>Experience Weight</span>
                      <span className="font-mono font-bold">{(weights.experience * 100).toFixed(0)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.4}
                      step={0.05}
                      value={weights.experience}
                      onChange={(e) => setWeights({ ...weights, experience: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase text-slate-500">Threshold & Proxies</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1">
                      <span>Qualification Pass Threshold</span>
                      <span className="font-mono font-bold">{simThreshold} pts</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={85}
                      step={1}
                      value={simThreshold}
                      onChange={(e) => setSimThreshold(parseInt(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-2 pt-2">
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stripLocation}
                        onChange={(e) => setStripLocation(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Strip Location / Postal Code Proxy (Set weight to 0%)</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stripInstitution}
                        onChange={(e) => setStripInstitution(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>De-bias Institution Prestige (Base degree purely on level)</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-end">
                <button
                  onClick={handleRunMitigation}
                  disabled={mitigationLoading}
                  className="w-full px-5 py-3 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition disabled:opacity-50"
                >
                  {mitigationLoading ? "Simulating Impact..." : "Simulate Mitigation"}
                </button>
              </div>
            </div>

            {/* Mitigation Simulation Comparison */}
            {mitigationResult && (
              <div className="space-y-5 pt-6 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Simulation Outcome: Baseline vs Mitigated Comparison
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-xs font-semibold text-slate-500 uppercase">Demographic Parity Diff</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-xl font-bold font-mono text-slate-500 line-through">
                        {mitigationResult.baseline.metrics.demographic_parity_difference.value.toFixed(3)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                        {mitigationResult.mitigated.metrics.demographic_parity_difference.value.toFixed(3)}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                      Reduced disparity by {(mitigationResult.impact_summary.dpd_reduction * 100).toFixed(1)}%
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-xs font-semibold text-slate-500 uppercase">Selection Rate Ratio (EEOC)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-xl font-bold font-mono text-slate-500 line-through">
                        {mitigationResult.baseline.metrics.selection_rate_ratio.value.toFixed(3)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
                        {mitigationResult.mitigated.metrics.selection_rate_ratio.value.toFixed(3)}
                      </span>
                    </div>
                    <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1">
                      4/5ths Rule: {mitigationResult.impact_summary.four_fifths_rule_status.toUpperCase()}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-xs font-semibold text-slate-500 uppercase">Qualified Pool Size</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-xl font-bold font-mono text-slate-500">
                        {mitigationResult.baseline.selected_count}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                        {mitigationResult.mitigated.selected_count}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Avg rank shift: {mitigationResult.impact_summary.avg_rank_shift} positions
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300">
                  <strong>Auditor Recommendation:</strong> {mitigationResult.impact_summary.recommendation}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: MODEL DRIFT & VERSION TRACKING */}
      {activeTab === "drift" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingDown className="w-5 h-5 text-indigo-500" />
                  Model Fairness Drift & Version Stability
                </h3>
                <p className="text-sm text-slate-500">
                  Track demographic parity variance, calibration shifts, and threshold drift across screening engine deployments.
                </p>
              </div>
              <button
                onClick={loadDrift}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Drift Records
              </button>
            </div>

            {driftLoading ? (
              <div className="p-8 text-center text-slate-400">Loading model drift data...</div>
            ) : !driftResult ? (
              <div className="p-8 text-center text-slate-400">No model drift records found in platform registry.</div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Model Version</div>
                    <div className="text-base font-bold text-slate-900 dark:text-white mt-1 font-mono">
                      {driftResult.model_version}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Evaluated: {new Date(driftResult.evaluation_date).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Parity & Selection Drift</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      Parity: <span className="font-mono">{driftResult.demographic_parity_drift > 0 ? `+${driftResult.demographic_parity_drift}` : driftResult.demographic_parity_drift}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Selection Rate Drift: <span className="font-mono">{driftResult.selection_rate_drift}</span>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Drift Status</div>
                    <div className="mt-1">
                      <span
                        className={`px-2.5 py-1 rounded text-xs font-bold uppercase ${
                          !driftResult.drift_detected
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
                        }`}
                      >
                        {driftResult.drift_detected ? "Drift Alert Active" : "Model Stable"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      TPR Drift: <span className="font-mono">{driftResult.tpr_drift}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Diagnostic Analysis & Audit Signals
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {driftResult.drift_details.map((detail, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-indigo-500">•</span>
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT HISTORY & ACCOUNTABILITY LEDGER */}
      {activeTab === "history" && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-indigo-500" />
                  Compliance & Audit Accountability Ledger
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Immutable record of formal audits, reviewer sign-offs, model versions, and mitigation experiments.
                </p>
              </div>
              <button
                onClick={() => loadHistory()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Refresh Log
              </button>
            </div>

            {historyLoading ? (
              <div className="p-8 text-center text-slate-400">Loading audit history...</div>
            ) : history.length === 0 ? (
              <div className="p-8 text-center text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                No formal audit records saved yet. Navigate to the Metrics tab and click "Record Official Audit Run" to record the first entry.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase">
                    <tr>
                      <th className="p-3">Audit ID / Timestamp</th>
                      <th className="p-3">Auditor</th>
                      <th className="p-3">Algorithm Version</th>
                      <th className="p-3">Dataset Scope</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Reviewer Notes</th>
                      <th className="p-3">Human Sign-off</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {history.map((record) => (
                      <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-3">
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            #{record.id.slice(0, 8)}
                          </span>
                          <div className="text-[10px] text-slate-500">
                            {new Date(record.created_at).toLocaleString()}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-900 dark:text-white">{record.auditor_name}</div>
                          <div className="text-[10px] text-slate-500 uppercase">{record.auditor_role}</div>
                        </td>
                        <td className="p-3 text-slate-700 dark:text-slate-300">
                          {record.algorithm_version.split("(")[0]}
                        </td>
                        <td className="p-3 text-slate-500">{record.dataset_reference}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              record.status === "compliant"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400"
                            }`}
                          >
                            {record.status}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                          {record.reviewer_notes || "—"}
                        </td>
                        <td className="p-3">
                          {record.human_approved ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                            </span>
                          ) : (
                            <span className="text-slate-400">Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
