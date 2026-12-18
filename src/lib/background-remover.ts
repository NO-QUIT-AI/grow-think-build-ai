// Background Remover core math (pure, unit-tested).
//
// Model: U2Netp (the small U-2-Net salient-object model, Apache-2.0,
// https://github.com/xuebinqin/U-2-Net), ONNX file served from
// public/models/u2netp.onnx and run in the browser via onnxruntime-web
// WASM (see background-remover-client.ts). The photo never leaves the
// device and there is no per-image cost.
//
// Pre/post-processing follows the reference U-2-Net / rembg pipeline:
// resize to 320x320, divide by max pixel, normalize with ImageNet
// mean/std, min-max normalize the predicted mask.

export const MODEL_INPUT_SIZE = 320;
export const MODEL_URL =
  "https://huggingface.co/BritishWerewolf/U-2-Netp/resolve/main/onnx/model.onnx";
export const MAX_WORKING_DIMENSION = 2048;
/** On-screen preview cap: full resolution is kept for download only,
 *  so drag/pinch re-renders stay cheap on phones. */
export const PREVIEW_MAX_DIMENSION = 720;
/** Reject absurd uploads before decoding them into memory. */
export const MAX_IMAGE_FILE_BYTES = 30 * 1024 * 1024;

export function isImageFileTooLarge(file: { size: number }): boolean {
  return file.size > MAX_IMAGE_FILE_BYTES;
}

const MEAN = [0.485, 0.456, 0.406] as const;
const STD = [0.229, 0.224, 0.225] as const;

/** Indexed read with the repo's noUncheckedIndexedAccess. */
const at = (arr: ArrayLike<number>, i: number): number => arr[i] ?? 0;

/** Cap width/height at `max` keeping aspect ratio (never upscale). */
export function capDimensions(
  width: number,
  height: number,
  max: number = MAX_WORKING_DIMENSION,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * RGBA pixels (320x320) -> Float32 CHW tensor data normalized the way
 * U-2-Net expects: divide by the max channel value, then (x-mean)/std.
 */
export function rgbaToModelInput(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const pixels = width * height;
  let max = 0;
  for (let i = 0; i < pixels; i++) {
    const r = at(rgba, i * 4);
    const g = at(rgba, i * 4 + 1);
    const b = at(rgba, i * 4 + 2);
    if (r > max) max = r;
    if (g > max) max = g;
    if (b > max) max = b;
  }
  const divisor = max > 0 ? max : 255;
  const out = new Float32Array(pixels * 3);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < pixels; i++) {
      out[c * pixels + i] = (at(rgba, i * 4 + c) / divisor - at(MEAN, c)) / at(STD, c);
    }
  }
  return out;
}

/** Min-max normalize a raw model mask into 0..1 (rembg's normPRED). */
export function normalizeMask(mask: Float32Array): Float32Array {
  let min = Infinity;
  let max = -Infinity;
  for (const v of mask) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const range = max - min;
  const out = new Float32Array(mask.length);
  if (!(range > 0)) return out;
  for (let i = 0; i < mask.length; i++) out[i] = (at(mask, i) - min) / range;
  return out;
}

/** Bilinear-resize a single-channel mask. */
export function resizeMask(
  mask: Float32Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Float32Array {
  const out = new Float32Array(dstW * dstH);
  const xRatio = srcW / dstW;
  const yRatio = srcH / dstH;
  for (let y = 0; y < dstH; y++) {
    const srcY = (y + 0.5) * yRatio - 0.5;
    const y0 = Math.max(0, Math.floor(srcY));
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = Math.min(1, Math.max(0, srcY - y0));
    for (let x = 0; x < dstW; x++) {
      const srcX = (x + 0.5) * xRatio - 0.5;
      const x0 = Math.max(0, Math.floor(srcX));
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = Math.min(1, Math.max(0, srcX - x0));
      const top = at(mask, y0 * srcW + x0) * (1 - fx) + at(mask, y0 * srcW + x1) * fx;
      const bottom = at(mask, y1 * srcW + x0) * (1 - fx) + at(mask, y1 * srcW + x1) * fx;
      out[y * dstW + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return out;
}

/**
 * Apply a 0..1 mask as the alpha channel. A slight contrast curve
 * (trim 2% at both ends) cleans faint background haze and firms edges.
 */
export function applyMaskToRgba(
  rgba: Uint8ClampedArray,
  mask: Float32Array,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba);
  const pixels = Math.min(mask.length, rgba.length / 4);
  for (let i = 0; i < pixels; i++) {
    const m = Math.min(1, Math.max(0, (at(mask, i) - 0.02) / 0.96));
    out[i * 4 + 3] = Math.round(m * 255);
  }
  return out;
}

export type BackgroundChoice =
  | { kind: "transparent" }
  | { kind: "color"; hex: string }
  | { kind: "gradient"; from: string; to: string };

export const BACKGROUND_PRESETS: { id: string; choice: BackgroundChoice }[] = [
  { id: "transparent", choice: { kind: "transparent" } },
  { id: "white", choice: { kind: "color", hex: "#ffffff" } },
  { id: "black", choice: { kind: "color", hex: "#000000" } },
  { id: "sky", choice: { kind: "color", hex: "#bae6fd" } },
  { id: "rose", choice: { kind: "color", hex: "#fecdd3" } },
  { id: "mint", choice: { kind: "color", hex: "#bbf7d0" } },
  { id: "sand", choice: { kind: "color", hex: "#fde68a" } },
  { id: "gradient-blue", choice: { kind: "gradient", from: "#38bdf8", to: "#1d4ed8" } },
  { id: "gradient-sunset", choice: { kind: "gradient", from: "#fbbf24", to: "#db2777" } },
  { id: "gradient-green", choice: { kind: "gradient", from: "#4ade80", to: "#065f46" } },
  { id: "gradient-night", choice: { kind: "gradient", from: "#334155", to: "#020617" } },
];

export function parseHexColor(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1] ?? "ffffff", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Composite a cut-out (RGBA with mask alpha) over the chosen background.
 * Transparent returns the cut-out unchanged.
 */
export function compositeOver(
  cutout: Uint8ClampedArray,
  width: number,
  height: number,
  choice: BackgroundChoice,
): Uint8ClampedArray<ArrayBuffer> {
  if (choice.kind === "transparent") return new Uint8ClampedArray(cutout);
  const out = new Uint8ClampedArray(cutout.length);
  const top = parseHexColor(choice.kind === "color" ? choice.hex : choice.from);
  const bottom = parseHexColor(choice.kind === "color" ? choice.hex : choice.to);
  for (let y = 0; y < height; y++) {
    const t = height <= 1 ? 0 : y / (height - 1);
    const bg: [number, number, number] = [
      top[0] + (bottom[0] - top[0]) * t,
      top[1] + (bottom[1] - top[1]) * t,
      top[2] + (bottom[2] - top[2]) * t,
    ];
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = at(cutout, i + 3) / 255;
      out[i] = Math.round(at(cutout, i) * a + bg[0] * (1 - a));
      out[i + 1] = Math.round(at(cutout, i + 1) * a + bg[1] * (1 - a));
      out[i + 2] = Math.round(at(cutout, i + 2) * a + bg[2] * (1 - a));
      out[i + 3] = 255;
    }
  }
  return out;
}
