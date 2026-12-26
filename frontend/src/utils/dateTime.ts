/**
 * Date and Time utilities for Skill2Job / AI Hiring Copilot.
 * 
 * Handles timezone parsing safely:
 * - SQLite and backend APIs often return UTC datetimes without the trailing 'Z'
 *   (e.g., '2026-10-30T13:00:00' or '2026-10-30 13:00:00.123456').
 * - Browsers parse date strings without a timezone as LOCAL time, causing an
 *   unintended offset (e.g., 5.5 hours behind in IST / UTC+05:30).
 * - `parseUTCDate` normalizes any naive UTC string into an unambiguous UTC ISO string
 *   before parsing, ensuring accurate local time representation everywhere.
 */

export function parseUTCDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  let str = String(value).trim();
  if (!str) return null;

  // Normalise SQLite format: '2026-10-30 13:00:00' -> '2026-10-30T13:00:00'
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)) {
    str = str.replace(" ", "T");
  }

  // If ISO string without timezone indicator (Z or +HH:mm / -HH:mm), append Z so browser treats as UTC
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(str)) {
    str += "Z";
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format a datetime in the user's local timezone.
 * Example: 'Oct 30, 2026, 6:45 PM'
 */
export function formatDateTime(
  value: string | number | Date | null | undefined,
  fallback: string = "—",
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseUTCDate(value);
  if (!d) return fallback;

  const defaultOptions: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };

  try {
    return d.toLocaleString(undefined, options || defaultOptions);
  } catch {
    return fallback;
  }
}

/**
 * Format a date only in the user's local timezone.
 * Example: 'Oct 30, 2026'
 */
export function formatDate(
  value: string | number | Date | null | undefined,
  fallback: string = "—",
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseUTCDate(value);
  if (!d) return fallback;

  const defaultOptions: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
  };

  try {
    return d.toLocaleDateString(undefined, options || defaultOptions);
  } catch {
    return fallback;
  }
}

/**
 * Format a time only in the user's local timezone (12-hour AM/PM).
 * Example: '6:45 PM'
 */
export function formatTime(
  value: string | number | Date | null | undefined,
  fallback: string = "—",
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseUTCDate(value);
  if (!d) return fallback;

  const defaultOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };

  try {
    return d.toLocaleTimeString(undefined, options || defaultOptions);
  } catch {
    return fallback;
  }
}

/**
 * Format relative time (e.g., 'Just now', '5m ago', '2h ago', 'Yesterday').
 */
export function formatTimeAgo(value: string | number | Date | null | undefined, fallback: string = "—"): string {
  const d = parseUTCDate(value);
  if (!d) return fallback;

  const diffMs = Date.now() - d.getTime();
  if (diffMs < 0 && diffMs > -60000) {
    return "Just now";
  }

  const diffSec = Math.floor(Math.abs(diffMs) / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMs < 0) {
    // In future
    if (diffMin < 60) return `in ${Math.max(1, diffMin)}m`;
    if (diffHours < 24) return `in ${diffHours}h`;
    return `in ${diffDays}d`;
  }

  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatDate(d, fallback);
}

/** Canonical business timezone for HireCraft AI deadlines. */
export const BUSINESS_TIMEZONE = "Asia/Kolkata";

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata (IST).
 * Safe to use as HTML `<input type="date" min={todayISTISO()} />`.
 */
export function todayISTISO(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: BUSINESS_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Returns true if a YYYY-MM-DD date string is strictly before today in IST. */
export function isPastDateIST(dateStr: string | null | undefined): boolean {
  if (!dateStr) return false;
  const normalized = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
  return normalized < todayISTISO();
}

/** Format a datetime in Asia/Kolkata (IST), e.g. '26 Dec 2026, 11:59 PM IST'. */
export function formatISTDateTime(
  value: string | number | Date | null | undefined,
  fallback: string = "—",
): string {
  const d = parseUTCDate(value);
  if (!d) return fallback;
  try {
    const formatted = d.toLocaleString("en-IN", {
      timeZone: BUSINESS_TIMEZONE,
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return `${formatted} IST`;
  } catch {
    return formatDateTime(d, fallback);
  }
}

/** Format a date-only or datetime value as a calendar date in Asia/Kolkata (IST). */
export function formatISTDate(
  value: string | number | Date | null | undefined,
  fallback: string = "—",
): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [y, m, d] = value.trim().split("-").map(Number);
    const local = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    try {
      return local.toLocaleDateString("en-IN", {
        timeZone: BUSINESS_TIMEZONE,
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return value;
    }
  }
  const parsed = parseUTCDate(value);
  if (!parsed) return fallback;
  try {
    return parsed.toLocaleDateString("en-IN", {
      timeZone: BUSINESS_TIMEZONE,
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return formatDate(parsed, fallback);
  }
}

export interface DeadlineBadgeStyle {
  label: string;
  className: string;
}

/** Standard display metadata for deadline status badges. */
export function getDeadlineBadge(status: string | null | undefined): DeadlineBadgeStyle {
  switch ((status || "").toLowerCase()) {
    case "open":
      return { label: "Open", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" };
    case "closing_soon":
      return { label: "Closing Soon", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" };
    case "due_soon":
      return { label: "Due Soon", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" };
    case "expiring_soon":
      return { label: "Expiring Soon", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" };
    case "closed":
      return { label: "Closed", className: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300" };
    case "expired":
      return { label: "Expired", className: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300" };
    case "overdue":
      return { label: "Overdue", className: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300" };
    case "upcoming":
      return { label: "Upcoming", className: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300" };
    case "scheduled":
      return { label: "Scheduled", className: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300" };
    case "in_progress":
      return { label: "In Progress", className: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300" };
    case "completed":
    case "submitted":
    case "accepted":
    case "verified":
      return {
        label: status!.charAt(0).toUpperCase() + status!.slice(1).toLowerCase(),
        className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
      };
    case "declined":
    case "cancelled":
    case "rejected":
    case "withdrawn":
      return {
        label: status!.charAt(0).toUpperCase() + status!.slice(1).toLowerCase(),
        className: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
    case "paused":
      return { label: "Paused", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" };
    case "pending":
      return { label: "Pending", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" };
    case "draft":
      return { label: "Draft", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" };
    default:
      return { label: status ? status.replace(/_/g, " ") : "—", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" };
  }
}
