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

import {
  autoFitCrop,
  clampOffsetForZoom,
  isPlausibleFace,
  isSpeckBounds,
  rotateBox,
  straightenAngle,
} from "./passport-photo";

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
  const crop = autoFitCrop({ width: 500, height: 600 }, { width: 413, height: 531 }, person, {
    x: 175,
    y: 90,
    width: 150,
    height: 190,
  });
  // Crop bottom must not extend below the person (no floating head).
  assert.ok(
    crop.y + crop.height <= person.y + person.height + 0.01,
    `bottom ${crop.y + crop.height} vs person ${person.y + person.height}`,
  );
  const headFraction = (190 * 1.35) / crop.height;
  assert.ok(headFraction > 0.6 && headFraction < 0.75, `head ${headFraction}`);
});

test("auto-fit fills frame height for all presets (headshot + full body)", () => {
  for (const preset of PASSPORT_PRESETS) {
    const frame = presetPixels(preset);
    // Headshot like Imran screenshot: shoulders end mid-source.
    const person = { x: 150, y: 80, width: 500, height: 520 };
    const crop = autoFitCrop({ width: 800, height: 1000 }, frame, person, {
      x: 300,
      y: 130,
      width: 200,
      height: 260,
    });
    assert.ok(Math.abs(crop.width / crop.height - frame.width / frame.height) < 0.01, preset.id);
    // Shoulders/person bottom at frame bottom, no empty bottom.
    assert.ok(
      Math.abs(crop.y + crop.height - (person.y + person.height)) < 1,
      `${preset.id} bottom ${crop.y + crop.height}`,
    );
    // Head top near top (small margin), person fills >=88% height.
    const headTopFrac = (person.y - crop.y) / crop.height;
    assert.ok(headTopFrac >= -0.01 && headTopFrac < 0.15, `${preset.id} headTop ${headTopFrac}`);
    assert.ok(
      (person.y + person.height - Math.max(crop.y, person.y)) / crop.height >= 0.85,
      preset.id,
    );
    // Full body: crop bottom is chest, above person bottom, head ~68%.
    const full = autoFitCrop(
      { width: 1000, height: 2000 },
      frame,
      { x: 200, y: 100, width: 400, height: 1800 },
      { x: 350, y: 150, width: 100, height: 130 },
    );
    assert.ok(full.y + full.height < 1900, preset.id);
    const hf = (130 * 1.35) / full.height;
    assert.ok(hf > 0.6 && hf < 0.76, `${preset.id} head ${hf}`);
  }
});

test("auto-fit no-face headshot: whole person fills frame, not hair/forehead", () => {
  // Regression: bounds aspect 500/520 >= 0.72. The old shoulder-width
  // head estimate cropped to ~180px of hair/forehead only.
  const person = { x: 150, y: 80, width: 500, height: 520 };
  const crop = autoFitCrop({ width: 800, height: 1000 }, { width: 413, height: 531 }, person, null);
  assert.ok(Math.abs(crop.height - 520 / 0.94) < 1, `crop height ${crop.height}`);
  assert.ok(Math.abs(crop.y + crop.height - (person.y + person.height)) < 1, "shoulders at bottom");
  const headTopFrac = (person.y - crop.y) / crop.height;
  assert.ok(headTopFrac > 0.03 && headTopFrac < 0.1, `head top ${headTopFrac}`);
  assert.ok(Math.abs(crop.x + crop.width / 2 - (person.x + person.width / 2)) < 2, "centred");
});

test("auto-fit no-face selfie with shoulders truncated at edge", () => {
  // Aspect 700/1000 = 0.7 (< 0.72) but shoulders run off the left edge:
  // close selfie, so visible person fills the frame, shoulders bottom.
  const person = { x: 0, y: 100, width: 700, height: 1000 };
  const crop = autoFitCrop(
    { width: 1200, height: 1400 },
    { width: 413, height: 531 },
    person,
    null,
  );
  assert.ok(Math.abs(crop.height - 1000 / 0.94) < 1, `crop height ${crop.height}`);
  assert.ok(Math.abs(crop.y + crop.height - (person.y + person.height)) < 1, "shoulders at bottom");
  assert.ok(crop.x >= 0 && crop.x + crop.width <= 1200.01);
});

test("auto-fit no-face half body: head from shoulders/2.8", () => {
  const person = { x: 700, y: 80, width: 420, height: 700 };
  const crop = autoFitCrop({ width: 1200, height: 900 }, { width: 413, height: 531 }, person, null);
  const head = 420 / 2.8; // within [700/7.5, 700/1.35]
  assert.ok(Math.abs(crop.height - head / 0.68) < 1, `crop height ${crop.height}`);
  assert.ok(
    crop.y + crop.height < person.y + person.height,
    "crop bottom is chest, body continues",
  );
  assert.ok(Math.abs(crop.x + crop.width / 2 - (person.x + person.width / 2)) < 2, "centred");
});

test("auto-fit no-face full body: head clamped to height/7.5", () => {
  const person = { x: 200, y: 100, width: 400, height: 1800 };
  const crop = autoFitCrop(
    { width: 1000, height: 2000 },
    { width: 413, height: 531 },
    person,
    null,
  );
  // shoulders/2.8 = 143 is below the full-body floor 1800/7.5 = 240.
  assert.ok(Math.abs(crop.height - 240 / 0.68) < 1, `crop height ${crop.height}`);
  assert.ok(crop.y >= 0 && crop.y + crop.height < person.y + person.height);
});

test("implausible faces are ignored, falling back to person bounds", () => {
  const image = { width: 800, height: 1000 };
  const frame = { width: 413, height: 531 };
  const person = { x: 150, y: 80, width: 500, height: 520 };
  const fallback = autoFitCrop(image, frame, person, null);
  const implausible = [
    { x: 390, y: 120, width: 10, height: 12 }, // tiny speck
    { x: 20, y: 900, width: 120, height: 150 }, // outside the person
    { x: 100, y: 100, width: 620, height: 300 }, // wider than the person
    { x: 300, y: 130, width: 0, height: 200 }, // degenerate
  ];
  for (const face of implausible) {
    assert.equal(isPlausibleFace(face, person), false, JSON.stringify(face));
    assert.deepEqual(autoFitCrop(image, frame, person, face), fallback);
  }
  assert.equal(isPlausibleFace({ x: 300, y: 130, width: 200, height: 260 }, person), true);
});

test("rotateBox rotates corners around the centre", () => {
  const box = { x: 100, y: 100, width: 200, height: 100 };
  const centre = { x: 200, y: 150 };
  const same = rotateBox(box, 0, centre);
  assert.ok(Math.abs(same.x - 100) < 1e-9 && Math.abs(same.width - 200) < 1e-9);
  const quarter = rotateBox(box, 90, centre);
  assert.ok(Math.abs(quarter.width - 100) < 1e-6, `w ${quarter.width}`);
  assert.ok(Math.abs(quarter.height - 200) < 1e-6, `h ${quarter.height}`);
  assert.ok(Math.abs(quarter.x + quarter.width / 2 - centre.x) < 1e-6, "centre x preserved");
  assert.ok(Math.abs(quarter.y + quarter.height / 2 - centre.y) < 1e-6, "centre y preserved");
  const tilted = rotateBox(box, 10, centre);
  assert.ok(tilted.width > box.width && tilted.height > box.height, "bbox grows when tilted");
});

test("speck bounds and zoom-scaled offset clamp", () => {
  assert.equal(isSpeckBounds({ left: 0.4, top: 0.4, right: 0.45, bottom: 0.5 }), true); // 0.5%
  assert.equal(isSpeckBounds({ left: 0.2, top: 0.1, right: 0.8, bottom: 0.9 }), false);
  assert.deepEqual(clampOffsetForZoom({ x: 0.6, y: -0.6 }, 0.5), { x: 0.175, y: -0.175 });
  assert.deepEqual(clampOffsetForZoom({ x: 0.2, y: -0.2 }, 1), { x: 0.2, y: -0.2 });
  assert.deepEqual(clampOffsetForZoom({ x: 0.9, y: 0 }, 1.8), { x: 0.6, y: 0 });
});
