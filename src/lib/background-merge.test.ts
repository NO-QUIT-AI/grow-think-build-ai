import { test } from "node:test";
import assert from "node:assert/strict";
import { alphaBounds, autoFitTransform, cleanCutoutEdges, lightFilterCss, mirroredBounds, shadowEllipse } from "./background-merge";

/** 5x5 image: white background, dark 3x3 person in the middle,
 *  semi-transparent pale fringe ring around the person. */
function fringeImage(): Uint8ClampedArray {
  const w = 5;
  const h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inPerson = x >= 1 && x <= 3 && y >= 1 && y <= 3;
      const core = x === 2 && y === 2;
      if (core) {
        rgba.set([40, 30, 20, 255], i);
      } else if (inPerson) {
        // Edge pixel: half person colour, half white background.
        rgba.set([148, 143, 138, 128], i);
      } else {
        rgba.set([255, 255, 255, 0], i);
      }
    }
  }
  return rgba;
}

test("cleanCutoutEdges removes the pale fringe ring", () => {
  const out = cleanCutoutEdges(fringeImage(), 5, 5);
  const alphaAt = (x: number, y: number) => out[(y * 5 + x) * 4 + 3] ?? -1;
  // Fringe ring next to transparent background is shaved away.
  assert.equal(alphaAt(1, 1), 0);
  assert.equal(alphaAt(2, 1), 0);
  assert.equal(alphaAt(1, 2), 0);
  // Core stays fully opaque with its colour untouched.
  assert.equal(alphaAt(2, 2), 255);
  assert.deepEqual([...out.slice((2 * 5 + 2) * 4, (2 * 5 + 2) * 4 + 3)], [40, 30, 20]);
  // Background stays transparent.
  assert.equal(alphaAt(0, 0), 0);
});

test("cleanCutoutEdges decontaminates semi-transparent edge colour", () => {
  // 3x3: centre semi-transparent mixed pixel, white transparent surround
  // on one side, opaque person pixels on the other so erosion keeps it.
  const w = 3;
  const h = 3;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) rgba.set([40, 30, 20, 255], i * 4);
  rgba.set([255, 255, 255, 0], 0); // top-left background
  rgba.set([148, 143, 138, 200], 4 * 4); // centre edge pixel
  const out = cleanCutoutEdges(rgba, w, h);
  const centre = [...out.slice(16, 20)];
  // Alpha firmed but still semi; colour pulled away from white fringe
  // toward the true person colour (darker than the mixed input).
  assert.ok((centre[3] ?? 0) > 0 && (centre[3] ?? 0) < 255);
  assert.ok((centre[0] ?? 255) < 148);
});

test("alphaBounds finds the visible box as fractions", () => {
  const rgba = new Uint8ClampedArray(4 * 4 * 4);
  rgba[(1 * 4 + 1) * 4 + 3] = 255;
  rgba[(2 * 4 + 2) * 4 + 3] = 255;
  assert.deepEqual(alphaBounds(rgba, 4, 4), { left: 0.25, top: 0.25, right: 0.75, bottom: 0.75 });
  assert.equal(alphaBounds(new Uint8ClampedArray(4 * 4 * 4), 4, 4), null);
});

test("shadowEllipse sits under the feet and follows the placed rect", () => {
  const bounds = { left: 0.25, top: 0.1, right: 0.75, bottom: 0.9 };
  const s = shadowEllipse({ x: 100, y: 50, width: 200, height: 400 }, bounds);
  assert.equal(s.cx, 200); // centre of visible width
  assert.ok(Math.abs(s.cy - (50 + 0.9 * 400 - s.rx * 0.06)) < 0.001);
  assert.ok(Math.abs(s.rx - 0.5 * 200 * 0.46) < 0.001);
  assert.ok(s.ry >= 4 && s.ry < s.rx);
  // No bounds: sensible default, never NaN.
  const d = shadowEllipse({ x: 0, y: 0, width: 100, height: 100 }, null);
  assert.ok(Number.isFinite(d.cx + d.cy + d.rx + d.ry));
});

test("flipped cut-out: shadow cx mirrors within the placed rect", () => {
  // Person off-centre to the left; after a horizontal flip they are on
  // the right, so the shadow must move to the right too.
  const bounds = { left: 0.05, top: 0.1, right: 0.45, bottom: 0.95 };
  const placed = { x: 100, y: 50, width: 200, height: 400 };
  const normal = shadowEllipse(placed, bounds);
  const flipped = shadowEllipse(placed, mirroredBounds(bounds));
  assert.ok(normal.cx < placed.x + placed.width / 2);
  assert.ok(Math.abs(flipped.cx - (2 * placed.x + placed.width - normal.cx)) < 1e-9);
  assert.ok(Math.abs(flipped.rx - normal.rx) < 1e-9);
  assert.ok(Math.abs(flipped.cy - normal.cy) < 1e-9);
  assert.equal(mirroredBounds(null), null);
  // Auto-fit centring mirrors the same way.
  const fitNormal = autoFitTransform(bounds);
  const fitFlipped = autoFitTransform(mirroredBounds(bounds));
  assert.ok(Math.abs(fitFlipped.offset.x + fitNormal.offset.x) < 1e-9);
});

test("lightFilterCss: din natural, sunset warm, raat darker, brightness clamped", () => {
  assert.ok(lightFilterCss("din", 1).includes("brightness(1.000)"));
  assert.ok(lightFilterCss("sunset", 1).includes("sepia"));
  assert.ok(lightFilterCss("raat", 1).includes("brightness(0.720)"));
  assert.ok(lightFilterCss("din", 5).includes("brightness(1.400)"));
  assert.ok(lightFilterCss("din", 0).includes("brightness(0.600)"));
});

test("autoFitTransform fits visible height, feet at 96%, centred", () => {
  const t = autoFitTransform({ left: 0.3, top: 0.1, right: 0.7, bottom: 0.95 });
  assert.ok(Math.abs(t.scale - 0.86 / 0.85) < 1e-9);
  assert.ok(Math.abs((1 - t.scale) / 2 + t.offset.y + 0.95 * t.scale - 0.96) < 1e-9);
  assert.ok(Math.abs((1 - t.scale) / 2 + t.offset.x + 0.5 * t.scale - 0.5) < 1e-9);
  assert.ok(autoFitTransform(null).scale <= 1.6);
});
