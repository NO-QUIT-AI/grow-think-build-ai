/**
 * Studio Live Preview source/key logic (round-2 live retest 2026-12-27):
 * preview was blank white on entry until the editor was clicked, and
 * blank again on edit until Save. Causes: the iframe first mounted with
 * an empty srcDoc (code state not yet filled from the loaded build) and
 * later srcDoc-only updates on the already-mounted iframe did not
 * reliably reload it. Fix: never mount the iframe with empty code, the
 * preview source is keyed to the active build (switching builds renders
 * that build immediately, not the previous build's debounced code), and
 * the iframe key changes whenever the debounced preview content changes
 * so every preview update is a real remount/reload.
 */

export type DebouncedPreview = { buildId: string; code: string };

/** Code the preview iframe should show right now. */
export function studioPreviewSource(
  activeBuildId: string | null,
  currentCode: string,
  debounced: DebouncedPreview,
): string {
  if (!currentCode) return "";
  // Debounced code only wins for the SAME build (typing debounce);
  // on entry/build-switch the current build renders immediately.
  if (activeBuildId && debounced.buildId === activeBuildId && debounced.code) {
    return debounced.code;
  }
  return currentCode;
}

/** Cheap content hash so the iframe remounts exactly when preview changes. */
export function studioPreviewKey(
  activeBuildId: string | null,
  reloadKey: number,
  previewSource: string,
): string {
  let hash = 0;
  for (let i = 0; i < previewSource.length; i++) {
    hash = (Math.imul(hash, 31) + previewSource.charCodeAt(i)) | 0;
  }
  return `${activeBuildId ?? "none"}-${reloadKey}-${previewSource.length}-${hash}`;
}
