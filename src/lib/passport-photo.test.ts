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
