import { useState, useMemo } from "react";
import {
  Sparkles,
  Target,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  RefreshCw,
  Compass,
  ArrowUpRight,
  BookOpen,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "../../contexts/ToastContext";

import type { CandidateSkill } from "../../types/candidate";

interface RoleBenchmark {
  title: string;
  department: string;
  requiredSkills: string[];
  preferredSkills: string[];
  transferableMap: Record<string, string[]>;
  requiredExperienceYears: number;
  roadmap: {
    stage: string;
    title: string;
    skills: string[];
    objectives: string;
    project: string;
  }[];
}

const BENCHMARK_ROLES: RoleBenchmark[] = [
  {
    title: "Full Stack Engineer",
    department: "Engineering",
    requiredSkills: ["JavaScript", "React", "TypeScript", "Node.js", "SQL", "Git"],
    preferredSkills: ["GraphQL", "Docker", "Tailwind CSS", "Next.js", "Redis"],
    transferableMap: {
      FastAPI: ["Node.js"],
      Python: ["JavaScript"],
      PostgreSQL: ["SQL"],
    },
    requiredExperienceYears: 3,
    roadmap: [
      {
        stage: "Stage 1",
        title: "Frontend Foundations & Modern State",
        skills: ["React", "TypeScript", "Tailwind CSS"],
        objectives: "Master component architecture, type-safe props, hooks, and responsive UX.",
        project: "Production-ready dashboard with accessible UI and theme switcher.",
      },
      {
        stage: "Stage 2",
        title: "Backend API Engineering & Microservices",
        skills: ["Node.js", "REST APIs", "SQL", "PostgreSQL"],
        objectives: "Design high-throughput REST APIs, relational schemas, indexing, and connection pools.",
        project: "RESTful e-commerce API with authentication and transaction isolation.",
      },
      {
        stage: "Stage 3",
        title: "Containerization & Cloud Deployment",
        skills: ["Docker", "Git", "Redis", "CI/CD"],
        objectives: "Containerize multi-service applications and deploy via automated pipelines.",
        project: "Full-stack application deployed on cloud container runtime with caching.",
      },
    ],
  },
  {
    title: "Java Backend Developer",
    department: "Backend Engineering",
    requiredSkills: ["Java", "Spring Boot", "REST API development", "SQL", "Microservices"],
    preferredSkills: ["Docker", "Kafka", "Kubernetes", "Hibernate", "JUnit"],
    transferableMap: {
      "C#": ["Java"],
      Python: ["Java"],
      Express: ["Spring Boot"],
    },
    requiredExperienceYears: 3,
    roadmap: [
      {
        stage: "Stage 1",
        title: "Advanced Java & OOP Design Patterns",
        skills: ["Java", "Concurrency", "Generics"],
        objectives: "Master JVM memory model, multi-threading, stream API, and clean architecture.",
        project: "High-performance concurrent message dispatcher in Core Java.",
      },
      {
        stage: "Stage 2",
        title: "Spring Boot & RESTful Microservices",
        skills: ["Spring Boot", "REST API development", "Hibernate"],
        objectives: "Build production-grade microservices with Spring Data JPA and dependency injection.",
        project: "Distributed banking transaction service with idempotency keys.",
      },
      {
        stage: "Stage 3",
        title: "Event-Driven Architecture & Cloud",
        skills: ["Microservices", "Docker", "Kafka"],
        objectives: "Decouple services with Apache Kafka event streams and dockerized clusters.",
        project: "Real-time pub/sub event pipeline with fault-tolerant consumer groups.",
      },
    ],
  },
  {
    title: "Cloud & DevOps Architect",
    department: "Infrastructure",
    requiredSkills: ["Linux", "Docker", "Kubernetes", "AWS", "Terraform", "CI/CD"],
    preferredSkills: ["Prometheus", "Helm", "Python", "GCP", "Security Compliance"],
    transferableMap: {
      Azure: ["AWS"],
      Bash: ["Linux"],
      Ansible: ["Terraform"],
    },
    requiredExperienceYears: 4,
    roadmap: [
      {
        stage: "Stage 1",
        title: "Linux Systems & Cloud Core",
        skills: ["Linux", "AWS", "Networking"],
        objectives: "Deep dive into kernel networking, VPCs, subnets, routing, and IAM security.",
        project: "Multi-tier high-availability AWS VPC configured via CLI.",
      },
      {
        stage: "Stage 2",
        title: "Infrastructure as Code & Containers",
        skills: ["Terraform", "Docker", "CI/CD"],
        objectives: "Automate zero-drift infrastructure provisioning and containerized builds.",
        project: "Immutable GitHub Actions pipeline deploying Terraform modules.",
      },
      {
        stage: "Stage 3",
        title: "Kubernetes Orchestration & Observability",
        skills: ["Kubernetes", "Helm", "Prometheus"],
        objectives: "Manage auto-scaling production clusters with monitoring and alerting.",
        project: "Production-grade Kubernetes cluster with HPA and Grafana dashboards.",
      },
    ],
  },
  {
    title: "AI & Data Engineer",
    department: "Data & Machine Learning",
    requiredSkills: ["Python", "SQL", "Pandas", "Machine Learning", "Apache Spark"],
    preferredSkills: ["PyTorch", "Airflow", "BigQuery", "FastAPI", "Vector Databases"],
    transferableMap: {
      R: ["Python"],
      PostgreSQL: ["SQL"],
      scikit_learn: ["Machine Learning"],
    },
    requiredExperienceYears: 2,
    roadmap: [
      {
        stage: "Stage 1",
        title: "Advanced Data Analytics & SQL",
        skills: ["Python", "SQL", "Pandas"],
        objectives: "Manipulate large datasets, compute statistics, and write complex analytic queries.",
        project: "Exploratory data analysis dashboard with automated profiling.",
      },
      {
        stage: "Stage 2",
        title: "Distributed Big Data & ETL Pipelines",
        skills: ["Apache Spark", "Airflow", "BigQuery"],
        objectives: "Build resilient ETL DAGs processing millions of records efficiently.",
        project: "Airflow pipeline orchestrating PySpark transformations in data warehouse.",
      },
      {
        stage: "Stage 3",
        title: "Machine Learning & Model Serving",
        skills: ["Machine Learning", "FastAPI", "Vector Databases"],
        objectives: "Train, evaluate, and expose semantic inference endpoints with sub-100ms latency.",
        project: "Semantic search engine using embedding models and vector indexing.",
      },
    ],
  },
];

interface CareerIntelligenceSectionProps {
  candidateSkills?: CandidateSkill[];
  experienceYears?: number;
}

export function CareerIntelligenceSection({
  candidateSkills = [],
  experienceYears = 2,
}: CareerIntelligenceSectionProps) {
  const { addToast } = useToast();
  const [selectedRoleTitle, setSelectedRoleTitle] = useState<string>("Full Stack Engineer");
  const [completedTasks, setCompletedTasks] = useState<Set<string>>(new Set());
  const [isRecalculating, setIsRecalculating] = useState(false);

  // Normalize candidate's current skills
  const normalizedCandidateSkills = useMemo(() => {
    return new Set(
      candidateSkills
        .map((s) => (s.skill?.name || "").trim().toLowerCase())
        .filter(Boolean)
    );
  }, [candidateSkills]);

  // Current selected role benchmark
  const role = useMemo(() => {
    return (
      BENCHMARK_ROLES.find((r) => r.title === selectedRoleTitle) ||
      BENCHMARK_ROLES[0]
    );
  }, [selectedRoleTitle]);

  // Skill Gap Analysis
  const skillAnalysis = useMemo(() => {
    const possessed: string[] = [];
    const missingMandatory: string[] = [];
    const missingPreferred: string[] = [];
    const transferable: { needed: string; candidateHas: string }[] = [];

    // Check required
    for (const req of role.requiredSkills) {
      const lower = req.toLowerCase();
      if (normalizedCandidateSkills.has(lower) || completedTasks.has(req)) {
        possessed.push(req);
      } else {
        // Check transferable
        let foundTransfer = false;
        for (const [candSkill, mapsTo] of Object.entries(role.transferableMap)) {
          if (
            normalizedCandidateSkills.has(candSkill.toLowerCase()) &&
            mapsTo.some((m) => m.toLowerCase() === lower)
          ) {
            transferable.push({ needed: req, candidateHas: candSkill });
            foundTransfer = true;
            break;
          }
        }
        if (!foundTransfer) {
          missingMandatory.push(req);
        }
      }
    }

    // Check preferred
    for (const pref of role.preferredSkills) {
      const lower = pref.toLowerCase();
      if (normalizedCandidateSkills.has(lower) || completedTasks.has(pref)) {
        possessed.push(pref);
      } else {
        missingPreferred.push(pref);
      }
    }

    return { possessed, missingMandatory, missingPreferred, transferable };
  }, [role, normalizedCandidateSkills, completedTasks]);

  // Career Readiness Scores Calculation
  const readiness = useMemo(() => {
    const totalReq = role.requiredSkills.length;
    const reqPossessed =
      skillAnalysis.possessed.filter((s) => role.requiredSkills.includes(s)).length +
      skillAnalysis.transferable.length * 0.5;

    const technicalScore = Math.min(100, Math.round((reqPossessed / Math.max(1, totalReq)) * 100));

    const expScore = Math.min(
      100,
      Math.round((experienceYears / Math.max(1, role.requiredExperienceYears)) * 100)
    );

    const educationScore = 90; // Standard recognized qualification baseline

    const overall = Math.round(technicalScore * 0.5 + expScore * 0.3 + educationScore * 0.2);

    return {
      overall,
      technicalScore,
      expScore,
      educationScore,
      completionPercent: Math.round((skillAnalysis.possessed.length / (role.requiredSkills.length + role.preferredSkills.length)) * 100),
    };
  }, [role, skillAnalysis, experienceYears]);

  // Alternative recommendations
  const alternativeRoles = useMemo(() => {
    return BENCHMARK_ROLES.filter((r) => r.title !== role.title).map((r) => {
      const matched = r.requiredSkills.filter(
        (s) => normalizedCandidateSkills.has(s.toLowerCase()) || completedTasks.has(s)
      );
      const compat = Math.round((matched.length / r.requiredSkills.length) * 100);
      return {
        title: r.title,
        department: r.department,
        compatibility: Math.max(35, compat),
        matchedSkills: matched,
        missingCount: r.requiredSkills.length - matched.length,
      };
    });
  }, [role.title, normalizedCandidateSkills, completedTasks]);

  const toggleTaskCompletion = (skillName: string) => {
    setCompletedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(skillName)) {
        next.delete(skillName);
      } else {
        next.add(skillName);
      }
      return next;
    });
  };

  const handleRecalculate = () => {
    setIsRecalculating(true);
    setTimeout(() => {
      setIsRecalculating(false);
      addToast("Career readiness recalculated with latest skills and roadmap progress!", "success");
    }, 600);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-6 shadow-xs">
      {/* ── Top Header & Target Role Selector ── */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-slate-100 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="h-6 w-6 text-blue-500" />
              Career Intelligence & Skill Development
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 dark:bg-blue-500/20 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-500/20 dark:border-blue-500/30">
              <Sparkles className="h-3 w-3" /> Phase 2
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#A9B9D0]">
            Identify exact skill gaps, explore alternative careers, and follow personalized learning roadmaps.
          </p>
        </div>

        {/* Target Role Selector */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
            <Target className="h-4 w-4 text-blue-500" />
            Target Role:
          </label>
          <select
            value={selectedRoleTitle}
            onChange={(e) => setSelectedRoleTitle(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#122441] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] shadow-xs focus:border-[#1677FF] focus:outline-none focus:ring-1 focus:ring-[#1677FF]"
          >
            {BENCHMARK_ROLES.map((r) => (
              <option key={r.title} value={r.title}>
                {r.title} ({r.department})
              </option>
            ))}
          </select>

          <button
            onClick={handleRecalculate}
            disabled={isRecalculating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#122441] hover:bg-slate-200 dark:hover:bg-[#1a2f55] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] border border-slate-200 dark:border-[#203858] transition-colors"
            title="Recalculate career readiness with acquired roadmap skills"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRecalculating ? "animate-spin" : ""}`} />
            Recalculate
          </button>
        </div>
      </div>

      {/* ── Career Readiness Overview Cards (Image 2 Style) ── */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Overall Readiness */}
        <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#0B1730] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <span className="text-emerald-500">📊</span> Overall Readiness
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 dark:bg-[#122441] text-slate-600 dark:text-slate-300 border border-transparent dark:border-[#203858]">
              <ChevronRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-blue-600 dark:text-blue-400">{readiness.overall}%</span>
            <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">Prepared</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-500"
              style={{ width: `${readiness.overall}%` }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-[#A9B9D0]">
            Objective qualification readiness.
          </p>
        </div>

        {/* Technical Skill Readiness */}
        <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#0B1730] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <span className="text-sky-400 font-mono text-xs">&lt;/&gt;</span> Technical Readiness
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 dark:bg-[#122441] text-slate-600 dark:text-slate-300 border border-transparent dark:border-[#203858]">
              <ChevronRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">{readiness.technicalScore}%</span>
            <span className="text-xs text-slate-500 dark:text-[#A9B9D0]">of required skills</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-500"
              style={{ width: `${readiness.technicalScore}%` }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-[#A9B9D0]">Based on verified core stack proficiency.</p>
        </div>

        {/* Experience Readiness */}
        <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#0B1730] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <span className="text-cyan-400">💼</span> Experience Readiness
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 dark:bg-[#122441] text-slate-600 dark:text-slate-300 border border-transparent dark:border-[#203858]">
              <ChevronRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">{readiness.expScore}%</span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {experienceYears} of {role.requiredExperienceYears} yrs
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${readiness.expScore}%` }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-[#A9B9D0]">Tenure alignment with market seniority.</p>
        </div>

        {/* Required Skills Completion */}
        <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#0B1730] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <span className="text-purple-400">⭐</span> Skills Acquired
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 dark:bg-[#122441] text-slate-600 dark:text-slate-300 border border-transparent dark:border-[#203858]">
              <ChevronRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
              {skillAnalysis.possessed.length} / {role.requiredSkills.length + role.preferredSkills.length}
            </span>
            <span className="text-xs text-purple-600 dark:text-purple-400 font-semibold" title="Click to view details">ⓘ</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-purple-500 transition-all duration-500"
              style={{ width: `${readiness.completionPercent}%` }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-[#A9B9D0]">Includes verified & completed roadmap skills.</p>
        </div>
      </div>

      {/* ── Skill Gap Breakdown (Image 2 Style) ── */}
      <div className="mt-6 rounded-2xl border border-slate-200 dark:border-[#203858] bg-slate-50/70 dark:bg-[#0B1730] p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Target className="h-4 w-4 text-cyan-400" />
          Skill Gap Analysis for &apos;{role.title}&apos;
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {/* Possessed Skills */}
          <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-3.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Skills Possessed ({skillAnalysis.possessed.length})
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skillAnalysis.possessed.length > 0 ? (
                skillAnalysis.possessed.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                  >
                    {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">None detected yet</span>
              )}
            </div>
          </div>

          {/* Missing Mandatory Skills */}
          <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-3.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 text-amber-500" />
                Missing Mandatory ({skillAnalysis.missingMandatory.length})
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skillAnalysis.missingMandatory.length > 0 ? (
                skillAnalysis.missingMandatory.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center rounded-md bg-white dark:bg-white text-slate-900 font-semibold px-2.5 py-1 text-xs shadow-xs border border-slate-200 dark:border-white"
                  >
                    {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">All mandatory skills cleared!</span>
              )}
            </div>
          </div>

          {/* Missing Preferred Skills */}
          <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-3.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-sky-500" />
                Missing Preferred ({skillAnalysis.missingPreferred.length})
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skillAnalysis.missingPreferred.length > 0 ? (
                skillAnalysis.missingPreferred.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center rounded-md bg-sky-100 dark:bg-sky-200 text-sky-950 font-semibold px-2.5 py-1 text-xs shadow-xs border border-sky-300 dark:border-sky-300"
                  >
                    {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-sky-600 dark:text-sky-400 font-medium">All preferred skills possessed!</span>
              )}
            </div>
          </div>

          {/* Transferable Skills */}
          <div className="rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-3.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-700 dark:text-purple-400 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-purple-500" />
                Transferable Match ({skillAnalysis.transferable.length})
              </span>
            </div>
            <div className="mt-3 flex flex-col gap-1.5">
              {skillAnalysis.transferable.length > 0 ? (
                skillAnalysis.transferable.map((t) => (
                  <div
                    key={t.needed}
                    className="flex items-center justify-between text-[11px] rounded bg-purple-500/10 px-2 py-1 text-purple-700 dark:text-purple-300 border border-purple-500/20"
                  >
                    <span className="font-semibold">{t.needed}</span>
                    <span className="text-purple-500">via {t.candidateHas}</span>
                  </div>
                ))
              ) : (
                <span className="text-xs text-slate-400">Direct matches applied</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Personalized Learning Roadmap ── */}
      <div className="mt-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-blue-500" />
              Personalized Learning Roadmap for &apos;{role.title}&apos;
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive sequential roadmap. Check off completed milestones to update your skill profile and recalculate readiness.
            </p>
          </div>
          <Link
            to="/skill2job/training"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
          >
            Full Training Center <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {role.roadmap.map((stage) => {
            const allSkillsCompleted = stage.skills.every((s) =>
              normalizedCandidateSkills.has(s.toLowerCase()) || completedTasks.has(s)
            );

            return (
              <div
                key={stage.stage}
                className={`rounded-xl border p-4.5 transition-all ${
                  allSkillsCompleted
                    ? "border-emerald-500/30 bg-emerald-500/10"
                    : "border-slate-200 dark:border-[#222f4c] bg-white dark:bg-[#131c33] hover:border-blue-500/30"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-blue-500/10 dark:bg-blue-500/20 px-2.5 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                    {stage.stage}
                  </span>
                  {allSkillsCompleted && (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Stage Cleared
                    </span>
                  )}
                </div>

                <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">{stage.title}</h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{stage.objectives}</p>

                <div className="mt-3">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Target Skills (Click to check off):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {stage.skills.map((skill) => {
                      const isDone =
                        normalizedCandidateSkills.has(skill.toLowerCase()) ||
                        completedTasks.has(skill);

                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleTaskCompletion(skill)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-all ${
                            isDone
                              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold"
                              : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 border border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          <CheckCircle2
                            className={`h-3 w-3 ${isDone ? "text-emerald-500" : "text-slate-400"}`}
                          />
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Hands-on Project: </span>
                  <span className="text-xs text-slate-700 dark:text-slate-300">{stage.project}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Alternative Career Recommendations ── */}
      <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Compass className="h-4 w-4 text-blue-500" />
          Alternative Career Recommendations (Based on your skills)
        </h3>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {alternativeRoles.map((alt) => (
            <div
              key={alt.title}
              className="rounded-xl border border-slate-200 dark:border-[#222f4c] bg-white dark:bg-[#131c33] p-3.5 hover:border-blue-400 dark:hover:border-blue-500/50 hover:shadow-xs transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{alt.title}</span>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    {alt.compatibility}% Match
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{alt.department}</p>

                <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">{alt.matchedSkills.length}</span> matching skills,{" "}
                  <span className="font-semibold text-amber-600 dark:text-amber-400">{alt.missingCount}</span> to acquire.
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedRoleTitle(alt.title)}
                className="mt-3 w-full rounded-lg bg-slate-50 dark:bg-slate-800/80 py-1.5 text-center text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-slate-200 dark:border-slate-700 transition-colors flex items-center justify-center gap-1"
              >
                Switch to this Target <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default CareerIntelligenceSection;
