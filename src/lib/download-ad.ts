// Download-only ad trigger helpers (pure, tested).
export type DownloadAnchorLike = {
  download?: string | null;
  href?: string | null;
};

/** Sirf asal download anchor: download attribute + safe file URL. */
export function isDownloadAnchor(anchor: DownloadAnchorLike | null | undefined): boolean {
  if (!anchor || anchor.download == null) return false;
  const href = (anchor.href ?? "").trim().toLowerCase();
  return (
    href.startsWith("blob:") ||
    href.startsWith("data:") ||
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("/")
  );
}

/**
 * Programmatic a.click() document tak bubble bhi kar sakta hai — wohi ek
 * download do dafa count na ho. Alag download (doosra anchor, ya waqt ke
 * baad dobara click) hamesha count hota hai.
 */
export function isSameDownloadEvent(
  lastAnchor: object | null,
  lastAt: number,
  anchor: object,
  now: number,
): boolean {
  return lastAnchor === anchor && now - lastAt < 100;
}
