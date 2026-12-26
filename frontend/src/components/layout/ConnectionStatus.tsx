import { useCallback, useEffect, useRef, useState } from "react";
import { Wifi, WifiOff, RefreshCw, AlertTriangle } from "lucide-react";

type ConnectionState = "connected" | "reconnecting" | "disconnected" | "unavailable";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const HEALTH_LIVE_URL = `${API_BASE_URL}/api/v1/health/live`;

const HEALTHY_INTERVAL_MS = 30_000;
const RETRY_BACKOFF_MS = [2_000, 5_000, 10_000, 20_000, 30_000];
const MAX_AUTO_RETRIES = 5;

export function ConnectionStatus() {
  const [state, setState] = useState<ConnectionState>(
    typeof navigator !== "undefined" && !navigator.onLine ? "disconnected" : "connected",
  );
  const retriesRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const probe = useCallback(async () => {
    if (!mountedRef.current) return;
    if (typeof document !== "undefined" && document.hidden) {
      timerRef.current = setTimeout(probe, HEALTHY_INTERVAL_MS);
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setState("disconnected");
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    try {
      const res = await fetch(HEALTH_LIVE_URL, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      if (!mountedRef.current) return;
      if (res.ok) {
        retriesRef.current = 0;
        setState("connected");
        timerRef.current = setTimeout(probe, HEALTHY_INTERVAL_MS);
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      if (!mountedRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setState("disconnected");
        return;
      }
      const attempt = retriesRef.current;
      if (attempt >= MAX_AUTO_RETRIES) {
        setState("unavailable");
        // Stop aggressive retrying; wait cleanly until user clicks Retry or comes back online
        return;
      }
      setState("reconnecting");
      const delay = RETRY_BACKOFF_MS[Math.min(attempt, RETRY_BACKOFF_MS.length - 1)];
      retriesRef.current = attempt + 1;
      timerRef.current = setTimeout(probe, delay);
    } finally {
      clearTimeout(timeout);
    }
  }, []);

  const handleManualRetry = () => {
    clearTimer();
    retriesRef.current = 0;
    setState("reconnecting");
    void probe();
  };

  useEffect(() => {
    mountedRef.current = true;
    void probe();

    const onOnline = () => {
      clearTimer();
      retriesRef.current = 0;
      setState("reconnecting");
      void probe();
    };
    const onOffline = () => {
      clearTimer();
      setState("disconnected");
    };
    const onVisibility = () => {
      if (!document.hidden && retriesRef.current < MAX_AUTO_RETRIES) {
        clearTimer();
        void probe();
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      mountedRef.current = false;
      clearTimer();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [probe]);

  if (state === "connected") {
    return (
      <span
        className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60"
        title="Connected to central HireCraft AI backend"
        data-testid="connection-status"
      >
        <Wifi className="h-3 w-3" />
        Connected
      </span>
    );
  }

  if (state === "reconnecting") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60"
        title="Attempting to reach the backend server"
        data-testid="connection-status"
      >
        <RefreshCw className="h-3 w-3 animate-spin" />
        Reconnecting
      </span>
    );
  }

  if (state === "disconnected") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
        title="Your device appears to be offline"
        data-testid="connection-status"
      >
        <WifiOff className="h-3 w-3" />
        Disconnected
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleManualRetry}
      className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 hover:bg-rose-100 cursor-pointer"
      title="Backend server is unreachable. Click to retry."
      data-testid="connection-status"
    >
      <AlertTriangle className="h-3 w-3" />
      Server unavailable
    </button>
  );
}
