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

function hasDataArray(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0 || value.some(hasDataArray);
  if (value && typeof value === "object")
    return Object.values(value as Record<string, unknown>).some(hasDataArray);
  return false;
}

/**
 * True when a state carries no real entries: no kv, and its hash is empty
 * or a data= JSON blob whose arrays are all empty (a generated app's
 * fresh default, e.g. Hisab profiles {"Rider 1": []}). Such a state must
 * never overwrite a saved state that has entries — on a phone, one failed
 * restore (cookie blocked / DB hiccup) made the app boot empty and its
 * first auto-save wiped the good server copy (Rider Hisab, 2026-12-24).
 * Clearing data stays possible via the explicit Delete button.
 */
export function isEmptyishState(state: SiteStorageState | null | undefined): boolean {
  if (!state) return true;
  if (Object.keys(state.kv).length > 0) return false;
  if (!state.hash) return true;
  const dataPart = state.hash.split("&").find((x) => x.startsWith("data="));
  if (!dataPart) return false;
  try {
    return !hasDataArray(JSON.parse(decodeURIComponent(dataPart.slice(5))));
  } catch {
    return false;
  }
}

/** Keep the existing save when the incoming one is an empty default. */
export function shouldKeepExisting(
  existing: SiteStorageState | null | undefined,
  next: SiteStorageState,
): boolean {
  return !!existing && !isEmptyishState(existing) && isEmptyishState(next);
}

/** Visitor token carried in the page URL (?nqv=) as a cookie fallback. */
export function visitorTokenFromSearch(search: string | null | undefined): string | null {
  if (!search) return null;
  try {
    const token = new URLSearchParams(search).get("nqv");
    return isValidVisitorToken(token) ? token : null;
  } catch {
    return null;
  }
}

/**
 * Which visitor identity a page load belongs to.
 *
 * An explicit ?nqv= token in the link WINS over the cookie. WhatsApp's
 * in-app browser keeps its own cookie jar (separate from Chrome), so a
 * plain Hisab link tapped inside WhatsApp looked like a brand-new
 * visitor and the saved hisab "disappeared" (2026-12-24). The fix is a
 * personal saved link carrying ?nqv=<token>: it must restore the same
 * save in WhatsApp, Chrome, or any browser — even when that browser
 * already set a different visitor cookie. Cookie-first resolution
 * silently ignored the link token in exactly that case. isNew means
 * "set/refresh the cookie to this token".
 */
export function resolveVisitorToken(
  subdomain: string,
  cookieHeader: string | null,
  queryToken?: string | null,
): { token: string; cookieToken: string | null; isNew: boolean } | null {
  const cookieTokenRaw = parseCookie(cookieHeader, visitorCookieName(subdomain));
  const cookieToken = isValidVisitorToken(cookieTokenRaw) ? cookieTokenRaw : null;
  if (isValidVisitorToken(queryToken)) {
    return { token: queryToken, cookieToken, isNew: cookieToken !== queryToken };
  }
  if (cookieToken) return { token: cookieToken, cookieToken, isNew: false };
  return null; // caller mints a fresh token
}

/**
 * Preserve data across split identities: when the link identity has no
 * real entries but this browser's cookie identity does (entries were
 * added inside WhatsApp before the personal link was used), serve the
 * cookie save under the link identity so the next auto-save copies it
 * there. Neither row is deleted.
 */
export function pickSavedState(
  primary: SiteStorageState | null | undefined,
  fallback: SiteStorageState | null | undefined,
): SiteStorageState | null {
  if (!isEmptyishState(primary)) return primary ?? null;
  if (!isEmptyishState(fallback)) return fallback ?? null;
  return primary ?? fallback ?? null;
}

/**
 * Personal saved link: short, no hash JSON (braces/quotes/spaces break
 * WhatsApp link detection and truncate copied #data= links), identity
 * in ?nqv= so the same save opens in any browser. Private: anyone
 * holding this link can see/delete that visitor's saved data, exactly
 * like the old copied hash link — save it for yourself, don't post it.
 */
export function personalSavedLink(pageUrl: string, token: string): string | null {
  if (!isValidVisitorToken(token)) return null;
  try {
    const u = new URL(pageUrl);
    return `${u.origin}${u.pathname}?nqv=${token}`;
  } catch {
    return null;
  }
}

/**
 * Link-preview fetchers (WhatsApp/Facebook/etc. fetching a pasted link
 * to build its preview card) must never receive a visitor's saved
 * state or token in the HTML. They still get the plain page + title.
 * The WhatsApp in-app browser itself sends a normal Chrome/WebView UA,
 * not "WhatsApp/<version>", so real taps are unaffected.
 */
const PREVIEW_CRAWLER_RE =
  /^(WhatsApp\/|facebookexternalhit|Twitterbot|TelegramBot|Slackbot|Discordbot|LinkedInBot)/i;
export function isLinkPreviewCrawler(userAgent: string | null | undefined): boolean {
  return !!userAgent && PREVIEW_CRAWLER_RE.test(userAgent.trim());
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
