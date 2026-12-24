/**
 * Permanent per-visitor storage for published generated sites (/s/<slug>).
 *
 * Why: /s/ pages are sandboxed (opaque origin) so real localStorage is
 * unavailable, and the old shim persisted only into the URL hash. Reopening
 * the plain link (no hash) lost everything — Rider Hisab daily data,
 * 2026-12-24. Now the server sets an HttpOnly visitor cookie per site,
 * saves that visitor's state (localStorage KV + app hash state such as
 * #data=...) in site_storage, and injects it back into the page on the
 * next plain-link visit, before any generated script runs.
 *
 * The save stays until the visitor deletes it: the injected shim shows a
 * small "Delete saved data" button whenever saved state exists, and
 * DELETE /api/public/site-storage removes the server row. Nothing expires
 * on its own. A copied hash link still works and wins over the server
 * copy (it then becomes the new saved state).
 */

export interface SiteStorageState {
  kv: Record<string, string>;
  /** App hash state without the leading '#', excluding nqstore=. */
  hash: string;
}

export interface SiteStorageConfig {
  subdomain: string;
  /** Visitor token; also in the HttpOnly cookie. Own-site data only. */
  token: string;
  saved: SiteStorageState | null;
}

export const SITE_STORAGE_MAX_BYTES = 120_000;
export const SITE_STORAGE_MAX_KEYS = 200;
const SUBDOMAIN_RE = /^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$|^[a-z0-9]$/;
const TOKEN_RE = /^[a-f0-9]{64}$/;

export function isValidSubdomain(sub: unknown): sub is string {
  return typeof sub === "string" && SUBDOMAIN_RE.test(sub);
}

export function isValidVisitorToken(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

/** Stable per-site cookie name (not a secret; the token value is). */
export function visitorCookieName(subdomain: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < subdomain.length; i++) {
    const c = subdomain.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x811c9dc5) >>> 0;
  }
  return `nq_v_${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      const value = part.slice(eq + 1).trim();
      return value || null;
    }
  }
  return null;
}

/** Validate a save payload from the shim. Returns null when unsafe/oversize. */
export function parseSiteStorageSave(body: unknown): { subdomain: string; state: SiteStorageState } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (!isValidSubdomain(b["subdomain"])) return null;
  const rawState = b["state"];
  if (!rawState || typeof rawState !== "object") return null;
  const s = rawState as Record<string, unknown>;
  const rawKv = s["kv"];
  if (!rawKv || typeof rawKv !== "object" || Array.isArray(rawKv)) return null;
  const entries = Object.entries(rawKv as Record<string, unknown>);
  if (entries.length > SITE_STORAGE_MAX_KEYS) return null;
  const kv: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (typeof v !== "string" || k.length > 512) return null;
    kv[k] = v;
  }
  const hash = s["hash"];
  if (typeof hash !== "string" || hash.startsWith("#")) return null;
  const state: SiteStorageState = { kv, hash };
  if (JSON.stringify(state).length > SITE_STORAGE_MAX_BYTES) return null;
  return { subdomain: b["subdomain"], state };
}

export function isEmptyState(state: SiteStorageState | null | undefined): boolean {
  return !state || (Object.keys(state.kv).length === 0 && state.hash === "");
}

const CONFIG_PLACEHOLDER = "__NQ_STORAGE_CONFIG__";

/**
 * Inject the visitor config into the storage shim placeholder. Saved data
 * is visitor-controlled, so '<' is escaped: it can never close the script.
 */
export function injectSiteStorageConfig(html: string, config: SiteStorageConfig): string {
  if (!html.includes(CONFIG_PLACEHOLDER)) return html;
  const json = JSON.stringify(config).replace(/</g, "\\u003c");
  return html.split(CONFIG_PLACEHOLDER).join(json);
}
