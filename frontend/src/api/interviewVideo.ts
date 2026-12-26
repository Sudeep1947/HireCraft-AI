import { getAccessToken } from "./client";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL || "";

/**
 * Build the signaling WebSocket URL for one interview room.
 *
 * The access token rides in the query string because browsers cannot attach an
 * `Authorization` header to a WebSocket handshake; it is the *same* access
 * token the REST client sends, and the server re-runs the full room
 * authorization (tenant scoping, role, join window) before relaying anything,
 * so possessing this URL grants nothing the REST endpoints would not.
 *
 * Resolution order:
 * 1. Explicit `VITE_WS_BASE_URL` (e.g. `wss://192.168.31.35:8443`)
 * 2. `VITE_API_BASE_URL` with `http` swapped for `ws`
 * 3. Same-origin (`window.location.host`), which the Vite dev proxy forwards
 *    with `ws: true` so LAN laptops connect cleanly without CORS changes.
 */
export function videoSignalingUrl(interviewId: string): string {
  const token = getAccessToken() ?? "";
  const query = `?token=${encodeURIComponent(token)}`;
  const path = `/api/v1/interview/${interviewId}/video${query}`;

  if (WS_BASE_URL) {
    return `${WS_BASE_URL.replace(/\/$/, "")}${path}`;
  }
  if (API_BASE_URL) {
    return `${API_BASE_URL.replace(/\/$/, "").replace(/^http/, "ws")}${path}`;
  }
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}${path}`;
}
