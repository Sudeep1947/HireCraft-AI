interface Props {
  label: string;
  value: number | string;
  unit?: string;
  changePct?: number;
  icon?: string;
  color?: string;
}

export function KPICard({ label, value, unit = "", changePct, color = "primary" }: Props) {
  const colorMap: Record<string, string> = {
    primary: "bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 ring-primary-200/70 dark:ring-primary-800/40",
    green: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 ring-emerald-200/70 dark:ring-emerald-800/40",
    yellow: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 ring-amber-200/70 dark:ring-amber-800/40",
    red: "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 ring-red-200/70 dark:ring-red-800/40",
    blue: "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 ring-sky-200/70 dark:ring-sky-800/40",
    purple: "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 ring-violet-200/70 dark:ring-violet-800/40",
  };
  const dotMap: Record<string, string> = {
    primary: "bg-primary-500",
    green: "bg-emerald-500",
    yellow: "bg-amber-500",
    red: "bg-red-500",
    blue: "bg-sky-500",
    purple: "bg-violet-500",
  };

  return (
    <div className="card card-hover relative overflow-hidden p-5 bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858]">
      <div
        aria-hidden="true"
        className={`absolute right-0 top-0 h-24 w-24 -translate-y-8 translate-x-8 rounded-full opacity-40 blur-2xl ${dotMap[color] || dotMap.primary}`}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A9B9D0] truncate">{label}</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              className={`font-display text-2xl font-bold tracking-tight ${colorMap[color] || colorMap.primary} rounded-lg px-2 py-0.5`}
            >
              {typeof value === "number" ? value.toLocaleString() : value}
            </span>
            {unit && <span className="text-sm text-slate-400 dark:text-[#A9B9D0]">{unit}</span>}
          </div>
          {changePct !== undefined && (
            <p
              className={`mt-1.5 text-xs font-medium ${changePct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
            >
              {changePct >= 0 ? "+" : ""}
              {changePct.toFixed(1)}% vs last period
            </p>
          )}
        </div>
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${dotMap[color] || dotMap.primary}`}
        />
      </div>
    </div>
  );
}
