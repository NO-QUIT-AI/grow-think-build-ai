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

export function isStaleBuildError(message: unknown): boolean {
  return typeof message === "string" && (CHUNK_ERROR.test(message) || HYDRATION_ERROR.test(message));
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
