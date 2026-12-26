/**
 * Brand lightning logo — a blue rounded-square with a white lightning bolt.
 * Always rendered alongside the "AI Hiring Copilot" wordmark in the sidebar.
 */
export function LightningLogo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-400 via-blue-500 to-indigo-600 shadow-lg shadow-blue-500/30 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size * 0.55}
        height={size * 0.55}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-white"
      >
        <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" />
      </svg>
    </div>
  );
}

export function BrandWordmark({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LightningLogo size={36} />
      <span className="font-display text-lg font-bold tracking-tight text-white">
        AI Hiring <span className="text-blue-300">Copilot</span>
      </span>
    </div>
  );
}