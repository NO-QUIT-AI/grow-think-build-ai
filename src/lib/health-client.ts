import { claimHealthReport, healthFingerprint, isBenignHealthMessage, type HealthKind } from "@/lib/health-report";

/**
 * Fire-and-forget self-health reporting from the browser.
 * Deduped per session, capped, never blocks or breaks the app,
 * and sends no personal data (server sanitizes again).
 */
const seen = new Set<string>();
let sent = 0;
const MAX_PER_SESSION = 5;

export function reportHealth(kind: HealthKind, tool: string, message: string, stack?: string): void {
  try {
    if (typeof window === "undefined" || sent >= MAX_PER_SESSION || isBenignHealthMessage(message)) return;
    const key = `${kind}|${tool}|${message.slice(0, 120)}`;
    if (seen.has(key)) return;
    seen.add(key);
    // Reload/page-load par dobara report count phulata tha (×75 wala scene):
    // ek browser, ek ghalti, 24 ghantay mein sirf ek report.
    const route = window.location.pathname;
    const fingerprint = healthFingerprint({ kind, tool, message, route });
    if (!claimHealthReport(window.localStorage, fingerprint)) return;
    sent += 1;
    void fetch("/api/public/health-report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ kind, tool, message, stack: stack?.slice(0, 2000), route }),
    }).catch(() => {});
  } catch {
    /* health reporting must never break the app */
  }
}
