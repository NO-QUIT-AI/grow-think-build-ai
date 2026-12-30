/**
 * Stale-build recovery (pure helpers, client-safe).
 *
 * After a publish, a phone holding the OLD page can ask for JS chunks that
 * no longer exist ("Failed to fetch dynamically imported module") or hydrate
 * old HTML with new JS (React #418/#423 text mismatch). Both mean the same
 * thing: this tab is running a stale build. One automatic reload fetches
 * the fresh build; a session flag guarantees it can never loop — if the
 * error comes back after the reload, it is reported to health as usual.
 */
const CHUNK_ERROR =
  /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|chunkloaderror|loading chunk \d+ failed/i;
const HYDRATION_ERROR =
  /hydration failed|text content does not match|did not match.*server|react error #(418|423)\b|minified react error #(418|423)\b/i;
// Publish ke baad purana chunk maango to server JS ki jagah JSON/HTML error
// body de sakta hai; browser usay script samajh kar parse karta hai aur bare
// "Unexpected token '{'" (ya '<') SyntaxError aata hai — 2026-12-30 ko ye
// health mein ×1 se ×75 ho gaya tha, har purana tab/load ek report bhejta tha.
// Asli JSON.parse ghalti mein "is not valid JSON" hota hai, woh app bug hai,
// stale build nahi — usay reload se nahi chhupana.
const STALE_SYNTAX_ERROR = /^unexpected token ['"]?[<{]['"]?\s*$/i;

export function isStaleBuildError(message: unknown): boolean {
  if (typeof message !== "string") return false;
  if (/is not valid JSON/i.test(message)) return false;
  return CHUNK_ERROR.test(message) || HYDRATION_ERROR.test(message) || STALE_SYNTAX_ERROR.test(message.trim());
}

export const STALE_BUILD_RELOAD_KEY = "nqai_stale_build_reload";

export interface ReloadFlagStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/** True exactly once per session: caller reloads only when this returns true. */
export function claimStaleBuildReload(storage: ReloadFlagStorage): boolean {
  try {
    if (storage.getItem(STALE_BUILD_RELOAD_KEY)) return false;
    storage.setItem(STALE_BUILD_RELOAD_KEY, "1");
    return true;
  } catch {
    return false; // storage blocked — never risk a reload loop
  }
}
