import type { ConfidenceScore, FeatureImportanceItem, FactorItem } from "../../types/screening";

// ─── Score Ring ─────────────────────────────────────────────────────

export function ScoreRing({ score, size = 80 }: { score: number; size?: number }) {
  const r = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  const color =
    score >= 80 ? "#22c55e" : score >= 60 ? "#3b82f6" : score >= 40 ? "#eab308" : "#ef4444";
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="drop-shadow-sm"
      role="img"
      aria-label={`Score ${score}`}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth="6" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="6"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x={size / 2}
        y={size / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className="font-bold"
        fill={color}
        fontSize={size * 0.25}
      >
        {score}
      </text>
    </svg>
  );
}

// ─── Confidence Indicator ───────────────────────────────────────────

export function ConfidenceIndicator({ confidence }: { confidence: ConfidenceScore }) {
  const colorMap: Record<string, string> = {
    very_high: "bg-emerald-50 text-emerald-800 ring-emerald-300",
    high: "bg-teal-50 text-teal-800 ring-teal-300",
    medium: "bg-blue-50 text-blue-800 ring-blue-300",
    low: "bg-amber-50 text-amber-800 ring-amber-300",
  };
  const labelMap: Record<string, string> = {
    very_high: "Very High",
    high: "High",
    medium: "Moderate",
    low: "Standard",
  };
  const levelKey = confidence.level || "high";

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold ring-1 ring-inset shadow-xs ${colorMap[levelKey] || colorMap.high}`}
      title={confidence.description || "Confidence based on parsed resume and profile evidence"}
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-current"></span>
      </span>
      <span>Data Confidence: {labelMap[levelKey]} ({confidence.score}%)</span>
    </div>
  );
}

// ─── Feature Importance Bar ─────────────────────────────────────────

export function FeatureImportanceBar({ feature }: { feature: FeatureImportanceItem }) {
  const isPositive = feature.impact === "positive" || feature.score >= 70;
  const isNegative = feature.impact === "negative" || feature.score < 50;

  const barColor = isPositive
    ? "from-emerald-500 to-teal-500"
    : isNegative
      ? "from-amber-400 to-rose-500"
      : "from-blue-500 to-indigo-500";

  const textColor = isPositive
    ? "text-emerald-700 font-bold"
    : isNegative
      ? "text-rose-700 font-bold"
      : "text-blue-700 font-bold";

  const weightPct = Math.round((feature.weight || 0.1) * 100);
  const contributionPts = Math.round((feature.score * (feature.weight || 0.1)) * 10) / 10;

  return (
    <div className="group rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 transition-all hover:border-slate-200 hover:bg-white hover:shadow-xs">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-800">{feature.label}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
            Weight: {weightPct}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-slate-500">
            Contribution: <span className="font-semibold text-slate-700">+{contributionPts} pts</span> ({feature.contribution_pct}%)
          </span>
          <span className={`text-xs ${textColor}`}>{feature.score}%</span>
        </div>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
        <div
          className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-out ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(8, feature.score))}%` }}
        />
      </div>
      {feature.impact_description && (
        <p className="mt-1 text-[11px] text-slate-500 leading-snug">{feature.impact_description}</p>
      )}
    </div>
  );
}

// ─── Factor List ────────────────────────────────────────────────────

export function FactorList({
  factors,
  type,
}: {
  factors: FactorItem[];
  type: "positive" | "negative";
}) {
  if (factors.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200/60 bg-slate-50/50 p-4 text-center">
        <p className="text-xs text-slate-500">
          {type === "positive"
            ? "Complete profile screening to surface verified candidate strengths."
            : "Strong baseline across all evaluated dimensions. Focus on advanced project portfolio depth to further elevate your profile."}
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-2.5">
      {factors.map((f, i) => (
        <li
          key={i}
          className={`flex items-start gap-3 rounded-xl p-3 text-sm ring-1 ring-inset transition-all ${
            type === "positive"
              ? "bg-emerald-50/50 ring-emerald-200/60 hover:bg-emerald-50/80"
              : "bg-amber-50/50 ring-amber-200/60 hover:bg-amber-50/80"
          }`}
        >
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs ${
              type === "positive" ? "bg-emerald-600" : "bg-amber-500"
            }`}
          >
            {type === "positive" ? "✓" : "!"}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 truncate">{f.category}</span>
              {f.score > 0 && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    type === "positive" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {f.score}%
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">{f.reason}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// ─── Stat Box ───────────────────────────────────────────────────────

export function StatBox({
  label,
  value,
  color,
  subtitle,
  icon,
}: {
  label: string;
  value: string | number;
  color: string;
  subtitle?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="card card-hover p-4 border border-slate-200/80 bg-white shadow-xs">
      <div className="flex items-center justify-between">
        <p className="section-label truncate text-slate-500 font-medium">{label}</p>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <p className={`mt-1 font-display text-2xl font-bold tracking-tight ${color}`}>{value}</p>
      {subtitle && <p className="mt-0.5 text-[11px] text-slate-400 font-medium truncate">{subtitle}</p>}
    </div>
  );
}

// ─── Badge ──────────────────────────────────────────────────────────

export function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${color}`}>
      {label}
    </span>
  );
}

// ─── Score Color Helpers ────────────────────────────────────────────

export function scoreColor(score: number): string {
  if (score >= 80) return "text-emerald-600";
  if (score >= 60) return "text-sky-600";
  if (score >= 40) return "text-amber-600";
  return "text-red-600";
}

export function scoreBgColor(score: number): string {
  if (score >= 80) return "bg-emerald-50 text-emerald-700 ring-emerald-200/70";
  if (score >= 60) return "bg-sky-50 text-sky-700 ring-sky-200/70";
  if (score >= 40) return "bg-amber-50 text-amber-700 ring-amber-200/70";
  return "bg-red-50 text-red-700 ring-red-200/70";
}

export function strengthColor(level: string): string {
  switch (level) {
    case "excellent": return "bg-emerald-50 text-emerald-700 ring-emerald-200/70";
    case "good": return "bg-sky-50 text-sky-700 ring-sky-200/70";
    case "average": return "bg-amber-50 text-amber-700 ring-amber-200/70";
    default: return "bg-red-50 text-red-700 ring-red-200/70";
  }
}

export function recommendationColor(rec: string): string {
  switch (rec) {
    case "strongly_recommend": return "bg-emerald-50 text-emerald-700 ring-emerald-200/70";
    case "recommend": return "bg-sky-50 text-sky-700 ring-sky-200/70";
    case "consider": return "bg-amber-50 text-amber-700 ring-amber-200/70";
    default: return "bg-red-50 text-red-700 ring-red-200/70";
  }
}
