// Procedural scene backgrounds for the Background Remover.
//
// License: every scene below is drawn from original code (gradients and
// shapes) written for NO QUIT AI. No stock photos, no external assets, no
// hotlinked URLs — so there is nothing to attribute and nothing that can
// expire or break offline. The user's own uploaded background picture is
// handled in the page component and never leaves the device.

export type SceneId = "mountain" | "city" | "beach" | "forest" | "sunset";

export const SCENE_IDS: SceneId[] = ["mountain", "city", "beach", "forest", "sunset"];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Rectangle that cover-fills the frame with a source image (centre crop). */
export function coverRect(srcW: number, srcH: number, frameW: number, frameH: number): Rect {
  const scale = Math.max(frameW / Math.max(1, srcW), frameH / Math.max(1, srcH));
  const width = srcW * scale;
  const height = srcH * scale;
  return { x: (frameW - width) / 2, y: (frameH - height) / 2, width, height };
}

/**
 * Where the cut-out sits on a scene/custom background.
 * scale 1 = cut-out fills the frame exactly; offsetX/offsetY are fractions
 * of the frame size (-1..1), so dragging feels the same at any resolution.
 */
export function placedRect(
  frameW: number,
  frameH: number,
  imgW: number,
  imgH: number,
  scale: number,
  offsetX: number,
  offsetY: number,
): Rect {
  const fit = Math.min(frameW / Math.max(1, imgW), frameH / Math.max(1, imgH));
  const width = imgW * fit * scale;
  const height = imgH * fit * scale;
  return {
    x: (frameW - width) / 2 + offsetX * frameW,
    y: (frameH - height) / 2 + offsetY * frameH,
    width,
    height,
  };
}

/** Deterministic pseudo-random generator so scenes render identically. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function sky(ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, string][]): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function sun(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 3.2);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ridge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  color: string,
  seed: number,
  snow: boolean,
): void {
  const rand = seeded(seed);
  const peaks = 6;
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= peaks; i++) {
    const x = (w / peaks) * i;
    const y = baseY - (i % 2 === 0 ? amp * (0.55 + rand() * 0.45) : amp * rand() * 0.25);
    points.push({ x, y });
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  if (snow) {
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    for (let i = 0; i < points.length; i += 2) {
      const p = points[i];
      if (!p) continue;
      const cap = amp * 0.16;
      ctx.beginPath();
      ctx.moveTo(p.x - cap, p.y + cap * 1.15);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(p.x + cap, p.y + cap * 1.15);
      ctx.lineTo(p.x + cap * 0.35, p.y + cap * 0.8);
      ctx.lineTo(p.x, p.y + cap * 1.05);
      ctx.lineTo(p.x - cap * 0.35, p.y + cap * 0.8);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawMountain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  sky(ctx, w, h, [
    [0, "#7dd3fc"],
    [0.55, "#e0f2fe"],
    [1, "#f0f9ff"],
  ]);
  sun(ctx, w * 0.8, h * 0.18, Math.min(w, h) * 0.055, "#fef08a");
  ridge(ctx, w, h, h * 0.72, h * 0.42, "#94a3b8", 11, true);
  ridge(ctx, w, h, h * 0.88, h * 0.34, "#475569", 23, true);
  ctx.fillStyle = "#166534";
  ctx.fillRect(0, h * 0.9, w, h * 0.1);
}

function drawCity(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  sky(ctx, w, h, [
    [0, "#1e3a8a"],
    [0.6, "#7c3aed"],
    [1, "#f97316"],
  ]);
  sun(ctx, w * 0.5, h * 0.62, Math.min(w, h) * 0.09, "#fdba74");
  const rand = seeded(41);
  const layers: { color: string; base: number; maxH: number; seed: number }[] = [
    { color: "#312e81", base: h * 0.86, maxH: h * 0.5, seed: 7 },
    { color: "#111827", base: h, maxH: h * 0.42, seed: 19 },
  ];
  for (const layer of layers) {
    const r = seeded(layer.seed);
    let x = -w * 0.02;
    while (x < w) {
      const bw = w * (0.06 + r() * 0.09);
      const bh = layer.maxH * (0.35 + r() * 0.65);
      ctx.fillStyle = layer.color;
      ctx.fillRect(x, layer.base - bh, bw, bh);
      // Lit windows.
      ctx.fillStyle = "rgba(253,224,71,0.9)";
      const cols = Math.max(2, Math.floor(bw / (w * 0.018)));
      const rows = Math.max(3, Math.floor(bh / (h * 0.045)));
      for (let c = 0; c < cols; c++) {
        for (let row = 0; row < rows; row++) {
          if (rand() > 0.45) continue;
          ctx.fillRect(
            x + (bw / cols) * (c + 0.3),
            layer.base - bh + (bh / rows) * (row + 0.3),
            Math.max(1.5, bw / cols / 2.4),
            Math.max(1.5, bh / rows / 2.4),
          );
        }
      }
      x += bw + w * 0.008;
    }
  }
}

function drawBeach(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  sky(ctx, w, h, [
    [0, "#38bdf8"],
    [0.45, "#bae6fd"],
    [0.46, "#0ea5e9"],
    [0.72, "#0284c7"],
    [0.73, "#fde68a"],
    [1, "#fcd34d"],
  ]);
  sun(ctx, w * 0.16, h * 0.16, Math.min(w, h) * 0.06, "#fef9c3");
  // Foam lines where sea meets sand.
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = Math.max(2, h * 0.006);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    const y = h * (0.7 + i * 0.035);
    for (let x = 0; x <= w; x += w / 24) {
      const yy = y + Math.sin((x / w) * Math.PI * 4 + i) * h * 0.006;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Simple palm silhouette on the right.
  const px = w * 0.88;
  const py = h * 0.98;
  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = Math.max(3, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.quadraticCurveTo(px - w * 0.02, h * 0.72, px - w * 0.07, h * 0.58);
  ctx.stroke();
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = Math.max(2, w * 0.008);
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI * (0.05 + i * 0.17);
    ctx.beginPath();
    ctx.moveTo(px - w * 0.07, h * 0.58);
    ctx.quadraticCurveTo(
      px - w * 0.07 + Math.cos(angle) * w * 0.11,
      h * 0.58 - Math.sin(angle) * h * 0.1,
      px - w * 0.07 + Math.cos(angle) * w * 0.17,
      h * 0.58 - Math.sin(angle) * h * 0.06 + h * 0.05,
    );
    ctx.stroke();
  }
}

function drawForest(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  sky(ctx, w, h, [
    [0, "#bbf7d0"],
    [0.6, "#dcfce7"],
    [1, "#14532d"],
  ]);
  sun(ctx, w * 0.5, h * 0.2, Math.min(w, h) * 0.05, "#fef08a");
  const layers = [
    { color: "#4ade80", base: h * 0.78, treeH: h * 0.34, seed: 5 },
    { color: "#16a34a", base: h * 0.92, treeH: h * 0.42, seed: 13 },
    { color: "#14532d", base: h * 1.02, treeH: h * 0.5, seed: 29 },
  ];
  for (const layer of layers) {
    const rand = seeded(layer.seed);
    const count = 9;
    for (let i = 0; i < count; i++) {
      const cx = (w / (count - 1)) * i + (rand() - 0.5) * w * 0.04;
      const th = layer.treeH * (0.75 + rand() * 0.45);
      const tw = th * 0.42;
      ctx.fillStyle = "#78350f";
      ctx.fillRect(cx - tw * 0.05, layer.base - th * 0.14, tw * 0.1, th * 0.14);
      ctx.fillStyle = layer.color;
      for (let tier = 0; tier < 3; tier++) {
        const ty = layer.base - th * (0.12 + tier * 0.26);
        const tWidth = tw * (1 - tier * 0.24);
        ctx.beginPath();
        ctx.moveTo(cx - tWidth / 2, ty);
        ctx.lineTo(cx, ty - th * 0.42);
        ctx.lineTo(cx + tWidth / 2, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawSunset(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  sky(ctx, w, h, [
    [0, "#7c2d12"],
    [0.45, "#ea580c"],
    [0.75, "#fbbf24"],
    [1, "#fef3c7"],
  ]);
  sun(ctx, w * 0.5, h * 0.68, Math.min(w, h) * 0.13, "#fff7ed");
  ridge(ctx, w, h, h * 0.94, h * 0.2, "#9a3412", 31, false);
  ridge(ctx, w, h, h * 1.04, h * 0.16, "#431407", 37, false);
  // Birds.
  ctx.strokeStyle = "rgba(67,20,7,0.85)";
  ctx.lineWidth = Math.max(1.5, w * 0.003);
  const rand = seeded(43);
  for (let i = 0; i < 5; i++) {
    const bx = w * (0.15 + rand() * 0.7);
    const by = h * (0.14 + rand() * 0.22);
    const s = w * 0.018;
    ctx.beginPath();
    ctx.arc(bx - s, by, s, Math.PI * 1.15, Math.PI * 1.85);
    ctx.arc(bx + s, by, s, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
}

/** Paint a scene so it fills the whole canvas. */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: SceneId,
): void {
  switch (scene) {
    case "mountain":
      drawMountain(ctx, width, height);
      break;
    case "city":
      drawCity(ctx, width, height);
      break;
    case "beach":
      drawBeach(ctx, width, height);
      break;
    case "forest":
      drawForest(ctx, width, height);
      break;
    case "sunset":
      drawSunset(ctx, width, height);
      break;
  }
}
