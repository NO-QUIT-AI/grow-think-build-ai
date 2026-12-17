import assert from "node:assert/strict";
import test from "node:test";

import {
  PASSPORT_PRESETS,
  mmToPx,
  personPlacement,
  presetPixels,
  printSheetLayout,
} from "./passport-photo";

test("preset sizes at 300 DPI", () => {
  const byId = Object.fromEntries(PASSPORT_PRESETS.map((p) => [p.id, presetPixels(p)]));
  assert.deepEqual(byId["pakistan"], { width: 413, height: 531 });
  assert.deepEqual(byId["uae-visa"], { width: 413, height: 531 });
  assert.deepEqual(byId["uae-passport"], { width: 472, height: 709 });
  assert.deepEqual(byId["two-by-two"], { width: 600, height: 600 });
  assert.equal(mmToPx(25.4), 300);
});

test("print sheet fits multiple copies inside 4x6", () => {
  const layout = printSheetLayout(413, 531);
  assert.ok(layout.copies >= 6, `copies ${layout.copies}`);
  assert.equal(layout.positions.length, layout.copies);
  for (const pos of layout.positions) {
    assert.ok(pos.x >= 0 && pos.y >= 0);
    assert.ok(pos.x + 413 <= layout.sheetWidth);
    assert.ok(pos.y + 531 <= layout.sheetHeight);
  }
  const square = printSheetLayout(600, 600);
  assert.ok(square.copies >= 4);
});

test("person placement centres and anchors to bottom", () => {
  const frame = { width: 413, height: 531 };
  const p = personPlacement(frame, 0.7, 1, { x: 0, y: 0 });
  assert.ok(Math.abs(p.x + p.width / 2 - frame.width / 2) < 0.001);
  assert.ok(Math.abs(p.y + p.height - frame.height) < 0.001);
  const zoomed = personPlacement(frame, 0.7, 1.2, { x: 0.1, y: -0.05 });
  assert.ok(zoomed.height > p.height);
  assert.ok(zoomed.x > p.x - (zoomed.width - p.width) / 2);
});

import { autoFitCrop, straightenAngle } from "./passport-photo";

test("auto-fit centres detected face, head ~68% of frame", () => {
  const frame = { width: 413, height: 531 };
  // Full-body photo 1000x2000, face small near top-left.
  const crop = autoFitCrop(
    { width: 1000, height: 2000 },
    frame,
    { x: 200, y: 100, width: 400, height: 1800 },
    { x: 350, y: 150, width: 100, height: 130 },
  );
  assert.ok(Math.abs(crop.width / crop.height - frame.width / frame.height) < 0.01);
  const headFraction = (130 * 1.35) / crop.height;
  assert.ok(headFraction > 0.63 && headFraction < 0.73, `head ${headFraction}`);
  assert.ok(Math.abs(crop.x + crop.width / 2 - 400) < 2);
  assert.ok(crop.y >= 0 && crop.y + crop.height <= 2000);
});

test("auto-fit fallback from person bounds (half body, off-centre)", () => {
  const crop = autoFitCrop(
    { width: 1200, height: 900 },
    { width: 413, height: 531 },
    { x: 700, y: 80, width: 420, height: 700 },
    null,
  );
  assert.ok(crop.x >= 0 && crop.x + crop.width <= 1200.01);
  assert.ok(crop.y >= 0 && crop.y + crop.height <= 900.01);
  assert.ok(crop.height < 700, "crops tighter than half-body bounds");
});

test("straighten only gentle eye tilt", () => {
  assert.equal(straightenAngle(null, null), 0);
  assert.equal(straightenAngle({ x: 0, y: 0 }, { x: 100, y: 2 }), 0);
  const a = straightenAngle({ x: 0, y: 0 }, { x: 100, y: 12 });
  assert.ok(a < -5 && a > -9);
  assert.equal(straightenAngle({ x: 0, y: 0 }, { x: 100, y: 80 }), 0);
});

test("auto-fit headshot: shoulders at bottom, no empty space below", () => {
  // Source is already a headshot: person bottom is just below chin/shoulders.
  const person = { x: 100, y: 50, width: 300, height: 340 };
  const crop = autoFitCrop(
    { width: 500, height: 600 },
    { width: 413, height: 531 },
    person,
    { x: 175, y: 90, width: 150, height: 190 },
  );
  // Crop bottom must not extend below the person (no floating head).
  assert.ok(crop.y + crop.height <= person.y + person.height + 0.01,
    `bottom ${crop.y + crop.height} vs person ${person.y + person.height}`);
  const headFraction = (190 * 1.35) / crop.height;
  assert.ok(headFraction > 0.6 && headFraction < 0.75, `head ${headFraction}`);
});

test("auto-fit fills frame height for all presets (headshot + full body)", () => {
  for (const preset of PASSPORT_PRESETS) {
    const frame = presetPixels(preset);
    // Headshot like Imran screenshot: shoulders end mid-source.
    const person = { x: 150, y: 80, width: 500, height: 520 };
    const crop = autoFitCrop({ width: 800, height: 1000 }, frame, person,
      { x: 300, y: 130, width: 200, height: 260 });
    assert.ok(Math.abs(crop.width / crop.height - frame.width / frame.height) < 0.01, preset.id);
    // Shoulders/person bottom at frame bottom, no empty bottom.
    assert.ok(Math.abs(crop.y + crop.height - (person.y + person.height)) < 1,
      `${preset.id} bottom ${crop.y + crop.height}`);
    // Head top near top (small margin), person fills >=88% height.
    const headTopFrac = (person.y - crop.y) / crop.height;
    assert.ok(headTopFrac >= -0.01 && headTopFrac < 0.15, `${preset.id} headTop ${headTopFrac}`);
    assert.ok((person.y + person.height - Math.max(crop.y, person.y)) / crop.height >= 0.85, preset.id);
    // Full body: crop bottom is chest, above person bottom, head ~68%.
    const full = autoFitCrop({ width: 1000, height: 2000 }, frame,
      { x: 200, y: 100, width: 400, height: 1800 },
      { x: 350, y: 150, width: 100, height: 130 });
    assert.ok(full.y + full.height < 1900, preset.id);
    const hf = (130 * 1.35) / full.height;
    assert.ok(hf > 0.6 && hf < 0.76, `${preset.id} head ${hf}`);
  }
});
