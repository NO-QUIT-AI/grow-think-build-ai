// Photo-merge helpers for the Background Remover (pure, unit-tested).
//
// cleanCutoutEdges removes the pale "white line" fringe U2Netp leaves
// around a person: the alpha matte is eroded by ~1px, firmed with a
// contrast curve, and semi-transparent edge pixels are decontaminated
// (their colour is un-mixed from the original background colour sampled
// from nearby fully-transparent pixels), so no light halo survives when
// the cut-out is merged over a new background photo.

const at = (arr: ArrayLike<number>, i: number): number => arr[i] ?? 0;

const clamp255 = (v: number): number => Math.min(255, Math.max(0, Math.round(v)));

/**
 * Clean the alpha edges of a cut-out in place on a copy.
 * Input RGBA keeps the original photo colours; alpha is the mask.
 */
export function cleanCutoutEdges(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba);
  const pixels = width * height;
  if (pixels === 0) return out;

  // 1) Erode alpha by 1px: each pixel takes the minimum alpha of itself
  //    and its 4 neighbours, shaving the outermost fringe ring.
  const eroded = new Float32Array(pixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let a = at(rgba, i * 4 + 3) / 255;
      // Fully-opaque interior pixels are never eroded (only the
      // semi-transparent fringe ring next to background is shaved).
      if (a >= 0.92) {
        eroded[i] = 1;
        continue;
      }
      if (x > 0) a = Math.min(a, at(rgba, (i - 1) * 4 + 3) / 255);
      if (x < width - 1) a = Math.min(a, at(rgba, (i + 1) * 4 + 3) / 255);
      if (y > 0) a = Math.min(a, at(rgba, (i - width) * 4 + 3) / 255);
      if (y < height - 1) a = Math.min(a, at(rgba, (i + width) * 4 + 3) / 255);
      // 2) Firm the matte: drop faint haze, push near-opaque to opaque,
      //    smoothstep in between so edges stay anti-aliased, not jagged.
      const t = Math.min(1, Math.max(0, (a - 0.08) / 0.84));
      eroded[i] = t * t * (3 - 2 * t);
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const a = at(eroded, i);
      out[i * 4 + 3] = Math.round(a * 255);
      if (a <= 0 || a >= 1) continue;
      // 3) Decontaminate: estimate the original background colour from
      //    nearby fully-transparent pixels (their RGB is untouched
      //    background), then un-mix: fg = (observed - (1-a)*bg) / a.
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (at(rgba, j * 4 + 3) > 8) continue; // originally transparent = true background colour
          r += at(rgba, j * 4);
          g += at(rgba, j * 4 + 1);
          b += at(rgba, j * 4 + 2);
          n++;
        }
      }
      if (n === 0) continue;
      const bg = [r / n, g / n, b / n];
      for (let c = 0; c < 3; c++) {
        out[i * 4 + c] = clamp255((at(rgba, i * 4 + c) - (1 - a) * at(bg, c)) / a);
      }
    }
  }
  return out;
}

export interface AlphaBounds {
  /** Fractions of the cut-out size (0..1); null when fully transparent. */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Bounding box of the visible (alpha > threshold) part of a cut-out. */
export function alphaBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 24,
): AlphaBounds | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (at(rgba, (y * width + x) * 4 + 3) <= threshold) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  return {
    left: left / width,
    top: top / height,
    right: (right + 1) / width,
    bottom: (bottom + 1) / height,
  };
}

export interface ShadowEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** Bounds of a horizontally flipped cut-out: left/right mirror, so an
 *  off-centre person keeps their shadow / auto-fit centre under them. */
export function mirroredBounds(bounds: AlphaBounds | null): AlphaBounds | null {
  if (!bounds) return null;
  return { left: 1 - bounds.right, right: 1 - bounds.left, top: bounds.top, bottom: bounds.bottom };
}

/**
 * Soft ground shadow under the person's feet for a placed cut-out rect.
 * Follows drag/scale automatically because it derives from the placed
 * rect and the cut-out's visible bounds. Pass mirroredBounds(bounds)
 * when the cut-out is flipped.
 */
export function shadowEllipse(
  placed: { x: number; y: number; width: number; height: number },
  bounds: AlphaBounds | null,
): ShadowEllipse {
  const left = bounds?.left ?? 0.15;
  const right = bounds?.right ?? 0.85;
  const bottom = bounds?.bottom ?? 1;
  const visibleW = Math.max(0.05, right - left) * placed.width;
  const rx = visibleW * 0.46;
  return {
    cx: placed.x + ((left + right) / 2) * placed.width,
    cy: placed.y + bottom * placed.height - rx * 0.06,
    rx,
    ry: Math.max(4, rx * 0.2),
  };
}

/** Paint the soft shadow (radial-gradient ellipse) onto a canvas. */
export function drawSoftShadow(ctx: CanvasRenderingContext2D, shadow: ShadowEllipse): void {
  ctx.save();
  ctx.translate(shadow.cx, shadow.cy);
  ctx.scale(1, shadow.ry / Math.max(1, shadow.rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, shadow.rx);
  g.addColorStop(0, "rgba(0,0,0,0.38)");
  g.addColorStop(0.55, "rgba(0,0,0,0.22)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, shadow.rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export type LightFilter = "din" | "sunset" | "raat";

/**
 * Canvas filter string for a light preset + brightness slider (0.6–1.4).
 * Din = natural daylight, Sunset = warm golden, Raat = cool night.
 * Applied to the whole composite so preview and PNG download match.
 */
export function lightFilterCss(filter: LightFilter, brightness: number): string {
  const b = Math.min(1.4, Math.max(0.6, brightness));
  if (filter === "sunset")
    return `brightness(${(b * 1.02).toFixed(3)}) sepia(0.38) saturate(1.25) hue-rotate(-12deg) contrast(1.03)`;
  if (filter === "raat")
    return `brightness(${(b * 0.72).toFixed(3)}) saturate(0.82) hue-rotate(14deg) contrast(1.06)`;
  return `brightness(${b.toFixed(3)}) saturate(1.04) contrast(1.01)`;
}

export interface FitTransform {
  scale: number;
  offset: { x: number; y: number };
}

/**
 * Auto Fit: size the person so their visible height is ~86% of the
 * frame, centred horizontally, feet near the bottom (96%). Assumes
 * placedRect centring: x=(W-w)/2+offset.x*W, y=(H-h)/2+offset.y*H,
 * with the cut-out the same size as the frame.
 */
export function autoFitTransform(bounds: AlphaBounds | null): FitTransform {
  const left = bounds?.left ?? 0.15;
  const right = bounds?.right ?? 0.85;
  const top = bounds?.top ?? 0.02;
  const bottom = bounds?.bottom ?? 1;
  const visibleH = Math.max(0.1, bottom - top);
  const scale = Math.min(1.6, Math.max(0.3, 0.86 / visibleH));
  // Feet: (1-scale)/2 + offset.y + bottom*scale = 0.96
  const offsetY = 0.96 - (1 - scale) / 2 - bottom * scale;
  // Centre: (1-scale)/2 + offset.x + ((left+right)/2)*scale = 0.5
  const offsetX = 0.5 - (1 - scale) / 2 - ((left + right) / 2) * scale;
  const clamp = (v: number) => Math.min(0.75, Math.max(-0.75, v));
  return { scale, offset: { x: clamp(offsetX), y: clamp(offsetY) } };
}
