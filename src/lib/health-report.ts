/**
 * Self-health monitor — pure helpers (client + server safe).
 * App reports its OWN errors/tool failures so the owner (and Muse) can
 * review and fix them. The app never changes its own code.
 * Privacy: no personal data. Messages are sanitized (emails, phone-like
 * numbers, URLs with query strings, long tokens, UUIDs are stripped),
 * size-capped, and no user id / IP is ever stored.
 */
export const HEALTH_KINDS = ["error", "tool_failure", "unhandled_rejection"] as const;
export type HealthKind = (typeof HEALTH_KINDS)[number];

export interface HealthReportInput {
  kind: HealthKind;
  tool: string;
  message: string;
  route: string;
  appVersion: string;
}

const MAX_MESSAGE = 300;
const MAX_TOOL = 60;
const MAX_ROUTE = 120;

export function sanitizeHealthText(raw: unknown, max = MAX_MESSAGE): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/https?:\/\/[^\s"')]+/gi, (u) => {
      try {
        const url = new URL(u);
        return `${url.origin}${url.pathname}`;
      } catch {
        return "[url]";
      }
    })
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]")
    .replace(/\b(?:\+?\d[\d\s-]{7,}\d)\b/g, "[number]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[token]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Route without query/hash (query strings can carry personal data). */
export function sanitizeRoute(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  const path = raw.split(/[?#]/)[0] ?? "/";
  return (path.startsWith("/") ? path : `/${path}`).slice(0, MAX_ROUTE) || "/";
}

/** Benign browser noise that is not an app bug (never stored/reported). */
export function isBenignHealthMessage(message: unknown): boolean {
  return typeof message === "string" && /ResizeObserver loop/i.test(message);
}

/**
 * Bare "Script error." with no filename/stack = browser-masked
 * cross-origin error (CDN/ad script): no cause, file or line can ever
 * be recovered from it, so reporting it only fills health with an
 * unactionable row (background-remover x1, 2026-12-30). Our own CDN
 * scripts load with crossOrigin="anonymous" so their real errors
 * arrive with a message and still report normally.
 */
export function isMaskedCrossOriginError(message: unknown, filename?: unknown): boolean {
  return (
    typeof message === "string" &&
    /^script error\.?$/i.test(message.trim()) &&
    !(typeof filename === "string" && filename.trim())
  );
}

/**
 * First stack frame as "file.tsx:line:col" only — no URL query, email,
 * token or personal data ever leaves this function. Gives the owner the
 * wajah wali line (e.g. for "Unexpected token '{'") without a migration:
 * it is appended to the stored message.
 */
export function sanitizeStackLine(raw: unknown): string {
  if (typeof raw !== "string") return "";
  for (const line of raw.split("\n").slice(0, 8)) {
    const m = line.match(/([A-Za-z0-9._/-]+\.(?:tsx?|jsx?|mjs|cjs))(?:\?[^\s:)]*)?:(\d+)(?::(\d+))?/);
    if (!m) continue;
    const file = (m[1] ?? "").replace(/^\.?\//, "").split("/").slice(-2).join("/");
    return `${file}:${m[2]}${m[3] ? `:${m[3]}` : ""}`.slice(0, 80);
  }
  return "";
}

export function parseHealthReport(body: unknown): HealthReportInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const kind = HEALTH_KINDS.includes(b["kind"] as HealthKind) ? (b["kind"] as HealthKind) : "error";
  const rawMessage = sanitizeHealthText(b["message"]);
  if (!rawMessage || isBenignHealthMessage(rawMessage)) return null;
  const frame = sanitizeStackLine(b["stack"]);
  const message =
    frame && !rawMessage.includes(frame) ? `${rawMessage.slice(0, 240)} @ ${frame}` : rawMessage;
  const tool =
    sanitizeHealthText(b["tool"], MAX_TOOL).replace(/[^a-zA-Z0-9 _/-]/g, "").trim() || "app";
  return {
    kind,
    tool,
    message,
    route: sanitizeRoute(b["route"]),
    appVersion: sanitizeHealthText(b["appVersion"], 30),
  };
}

/** Stable fingerprint so repeats collapse into one row with a count. */
export function healthFingerprint(r: Pick<HealthReportInput, "kind" | "tool" | "message" | "route">): string {
  const seed = `${r.kind}|${r.tool}|${r.route}|${r.message.replace(/\d+/g, "#")}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/** In-memory sliding-window rate limiter (per server instance). */
export class HealthRateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private limit = 20,
    private windowMs = 60 * 60 * 1000,
  ) {}
  allow(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) if (!v.some((t) => now - t < this.windowMs)) this.hits.delete(k);
    }
    return true;
  }
}

export interface HealthDedupeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/**
 * Ek browser se ek hi ghalti 24 ghantay mein ek dafa report ho.
 * Pehle dedupe sirf in-memory tha: har page load/reload dobara report
 * bhejta tha, is liye ek hi purane tab ki ghalti count mein ×75 ban gayi
 * (2026-12-30). Count ab takreeban alag browsers/din ginay ga, loads nahi.
 * Storage blocked ho to true (report jaye, in-memory dedupe phir bhi hai).
 */
export function claimHealthReport(
  storage: HealthDedupeStorage,
  fingerprint: string,
  now = Date.now(),
  windowMs = 24 * 60 * 60 * 1000,
): boolean {
  const key = `nqai_health_${fingerprint}`;
  try {
    const last = Number(storage.getItem(key));
    if (Number.isFinite(last) && last > 0 && now - last < windowMs) return false;
    storage.setItem(key, String(now));
    return true;
  } catch {
    return true;
  }
}
