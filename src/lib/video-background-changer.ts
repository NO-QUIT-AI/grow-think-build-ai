// Video Background Changer — pure helpers + procedural backgrounds.
// Segmentation (MediaPipe Selfie Segmenter) runs on-device in the route;
// backgrounds below are original code-drawn scenes, no stock assets.

export const MAX_DURATION_S = 30;
export const MAX_HEIGHT = 720;
export const MAX_WIDTH = 1280;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

export type BgChoice = "office" | "desk" | "blur" | "white" | "black" | "green" | "custom";
export const BG_CHOICES: BgChoice[] = ["office", "desk", "blur", "white", "black", "green", "custom"];

export function validateVideo(file: { type: string; size: number }): "ok" | "not-video" | "too-big" {
  if (!file.size) return "not-video";
  if (file.size > MAX_VIDEO_BYTES) return "too-big";
  if (file.type && !file.type.startsWith("video/")) return "not-video";
  return "ok";
}

export const EXPORT_VIDEO_BITRATE = 12_000_000;
export const EXPORT_AUDIO_BITRATE = 192_000;

/** Export size scaled to fill the 720p box (1280x720), aspect kept, even dimensions. */
export function exportSize720(videoW: number, videoH: number): { width: number; height: number } {
  const w = Math.max(2, Math.round(videoW) || 720);
  const h = Math.max(2, Math.round(videoH) || 1280);
  const scale = Math.min(MAX_WIDTH / w, MAX_HEIGHT / h);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { width: even(w * scale), height: even(h * scale) };
}

export function clampExportEnd(durationS: number): number {
  if (!(durationS > 0)) return 0;
  return Math.min(durationS, MAX_DURATION_S); // Infinity (some WebM) -> 30
}

export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
export function validatePhoto(file: { type: string; size: number }): "ok" | "not-image" | "too-big" {
  if (!file.size || (file.type && !file.type.startsWith("image/"))) return "not-image";
  if (file.size > MAX_PHOTO_BYTES) return "too-big";
  return "ok";
}

/** Soft alpha from a confidence value: feathered edge around threshold. */
export function maskAlpha(confidence: number, threshold = 0.56, feather = 0.16): number {
  const lo = threshold - feather / 2;
  const hi = threshold + feather / 2;
  if (confidence <= lo) return 0;
  if (confidence >= hi) return 255;
  return Math.round(((confidence - lo) / feather) * 255);
}

/** Build RGBA mask pixels (white, alpha=person) from category mask (1=person)
 *  or confidence mask (0..1). Pure so it is unit-testable. */
export function maskToRgba(
  mask: ArrayLike<number>,
  kind: "category" | "confidence",
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(mask.length * 4);
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i] ?? 0;
    const a = kind === "category" ? (v === 1 ? 255 : 0) : maskAlpha(v);
    out[i * 4] = 255;
    out[i * 4 + 1] = 255;
    out[i * 4 + 2] = 255;
    out[i * 4 + 3] = a;
  }
  return out;
}

export function coverRect(srcW: number, srcH: number, frameW: number, frameH: number) {
  const scale = Math.max(frameW / Math.max(1, srcW), frameH / Math.max(1, srcH));
  const width = srcW * scale;
  const height = srcH * scale;
  return { x: (frameW - width) / 2, y: (frameH - height) / 2, width, height };
}

// --- Procedural office / desk backgrounds (original code) ------------------
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  // roundRect is missing on older Safari/WebViews — plain rect fallback.
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

export function drawOffice(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#dbeafe");
  g.addColorStop(0.62, "#eff6ff");
  g.addColorStop(0.63, "#cbd5e1");
  g.addColorStop(1, "#94a3b8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Windows with city light
  for (let i = 0; i < 3; i++) {
    const x = w * (0.06 + i * 0.32);
    const y = h * 0.08;
    const ww = w * 0.26;
    const wh = h * 0.46;
    ctx.fillStyle = "#ffffff";
    rr(ctx, x - 4, y - 4, ww + 8, wh + 8, 10);
    ctx.fill();
    const wg = ctx.createLinearGradient(0, y, 0, y + wh);
    wg.addColorStop(0, "#7dd3fc");
    wg.addColorStop(1, "#e0f2fe");
    ctx.fillStyle = wg;
    rr(ctx, x, y, ww, wh, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(100,116,139,0.55)";
    for (let b = 0; b < 4; b++) {
      const bw = ww * 0.18;
      const bh = wh * (0.25 + ((b * 37) % 40) / 100);
      ctx.fillRect(x + ww * 0.06 + b * ww * 0.23, y + wh - bh, bw, bh);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.beginPath();
    ctx.moveTo(x + ww / 2, y);
    ctx.lineTo(x + ww / 2, y + wh);
    ctx.stroke();
  }
  // Desk line + plant + shelf
  ctx.fillStyle = "#78716c";
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  ctx.fillStyle = "#a8a29e";
  ctx.fillRect(0, h * 0.86, w, h * 0.018);
  ctx.fillStyle = "#166534";
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(w * 0.9 + Math.cos(i) * w * 0.035, h * 0.72 - Math.abs(Math.sin(i * 2)) * h * 0.05, w * 0.018, h * 0.07, i * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#b45309";
  ctx.fillRect(w * 0.875, h * 0.78, w * 0.05, h * 0.08);
}

export function drawDesk(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#fef3c7");
  g.addColorStop(0.55, "#fde68a");
  g.addColorStop(0.56, "#92400e");
  g.addColorStop(1, "#78350f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Wall frame + clock
  ctx.fillStyle = "#fffbeb";
  rr(ctx, w * 0.08, h * 0.1, w * 0.3, h * 0.34, 12);
  ctx.fill();
  ctx.fillStyle = "#38bdf8";
  rr(ctx, w * 0.1, h * 0.12, w * 0.26, h * 0.3, 8);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(w * 0.29, h * 0.2, Math.min(w, h) * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#16a34a";
  ctx.beginPath();
  ctx.moveTo(w * 0.1, h * 0.42);
  ctx.lineTo(w * 0.22, h * 0.26);
  ctx.lineTo(w * 0.3, h * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.22, Math.min(w, h) * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = Math.max(2, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(w * 0.82, h * 0.22);
  ctx.lineTo(w * 0.82, h * 0.16);
  ctx.moveTo(w * 0.82, h * 0.22);
  ctx.lineTo(w * 0.86, h * 0.24);
  ctx.stroke();
  // Table surface + laptop silhouette + mug
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(0, h * 0.56, w, h * 0.02);
  ctx.fillStyle = "#1f2937";
  rr(ctx, w * 0.68, h * 0.62, w * 0.22, h * 0.18, 8);
  ctx.fill();
  ctx.fillStyle = "#60a5fa";
  rr(ctx, w * 0.695, h * 0.635, w * 0.19, h * 0.15, 5);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.fillRect(w * 0.66, h * 0.8, w * 0.26, h * 0.025);
  ctx.fillStyle = "#dc2626";
  rr(ctx, w * 0.12, h * 0.74, w * 0.07, h * 0.1, 8);
  ctx.fill();
}

export function drawSolid(ctx: CanvasRenderingContext2D, w: number, h: number, choice: BgChoice) {
  ctx.fillStyle = choice === "white" ? "#ffffff" : choice === "black" ? "#000000" : "#00b140";
  ctx.fillRect(0, 0, w, h);
}

// --- Realism: stop the person looking pasted / stuck on a mirror ---------
/** Colour grade matching the person to the background light. */
export function personGrade(choice: BgChoice): string {
  switch (choice) {
    case "office": return "brightness(1.04) contrast(1.03) saturate(0.94) sepia(0.06) hue-rotate(-4deg)";
    case "desk": return "brightness(1.03) contrast(1.02) saturate(1.02) sepia(0.14)";
    case "custom": return "brightness(1.02) contrast(1.02) saturate(0.97)";
    default: return "brightness(1.01) contrast(1.01)";
  }
}
/** Slight depth blur for photo backgrounds so the sharp person sits in front. */
export function bgBlurPx(choice: BgChoice, w: number): number {
  return choice === "office" || choice === "desk" || choice === "custom"
    ? Math.max(1.5, Math.min(4, w * 0.003)) : 0;
}
export type PersonBounds = { x0: number; y0: number; x1: number; y1: number };
/** Bounds (0..1) of confident person pixels, for the contact shadow. */
export function personBounds(mask: ArrayLike<number>, mw: number, mh: number, kind: "category" | "confidence"): PersonBounds | null {
  let x0 = mw, y0 = mh, x1 = -1, y1 = -1;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const v = mask[y * mw + x] ?? 0;
    if (kind === "category" ? v === 1 : v > 0.6) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  return { x0: x0 / mw, y0: y0 / mh, x1: (x1 + 1) / mw, y1: (y1 + 1) / mh };
}
/** Contact-shadow ellipse under the person (frame px). */
/** One pass over the mask: RGBA pixels + person bounds (was two full scans
 *  per frame). Pass a previous buffer to avoid per-frame allocation. */
export function maskToRgbaWithBounds(
  mask: ArrayLike<number>, mw: number, mh: number,
  kind: "category" | "confidence", reuse?: Uint8ClampedArray<ArrayBuffer>,
): { rgba: Uint8ClampedArray<ArrayBuffer>; bounds: PersonBounds | null } {
  const rgba = reuse && reuse.length === mask.length * 4 ? reuse : new Uint8ClampedArray(mask.length * 4);
  let x0 = mw, y0 = mh, x1 = -1, y1 = -1;
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i] ?? 0;
    rgba[i * 4] = 255; rgba[i * 4 + 1] = 255; rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = kind === "category" ? (v === 1 ? 255 : 0) : maskAlpha(v);
    if (kind === "category" ? v === 1 : v > 0.6) {
      const x = i % mw, y = (i / mw) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { rgba, bounds: x1 < 0 ? null : { x0: x0 / mw, y0: y0 / mh, x1: (x1 + 1) / mw, y1: (y1 + 1) / mh } };
}
export function contactShadow(b: PersonBounds, w: number, h: number) {
  const cx = ((b.x0 + b.x1) / 2) * w;
  const width = Math.max(w * 0.18, (b.x1 - b.x0) * w * 0.92);
  const cy = Math.min(h * 0.985, b.y1 * h + h * 0.012);
  return { cx, cy, rx: width / 2, ry: Math.max(6, h * 0.028) };
}

// --- Export robustness / edge quality ---------------------------------------
/** Consecutive segmentation failures (~3s at 30fps) before aborting export
 *  instead of silently recording a person-less background. */
export const SEGMENT_FAILURE_LIMIT = 90;
export function shouldAbortSegmentation(consecutiveFailures: number): boolean {
  return consecutiveFailures >= SEGMENT_FAILURE_LIMIT;
}
/** Mask feather blur. Kept small: blurring the destination-in mask dilates
 *  alpha outward, which showed as a halo of the original room. */
export function maskBlurPx(w: number, h: number): number {
  return Math.max(0.4, Math.min(1.1, Math.min(w, h) * 0.0012));
}
/** Light-wrap strength/grow — subtle, was a visible glassy rim. */
export const LIGHT_WRAP_ALPHA = 0.07;
export function lightWrapGrowPx(w: number): number {
  return Math.max(1, Math.min(3, w * 0.002));
}
