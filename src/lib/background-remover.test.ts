import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyMaskToRgba,
  capDimensions,
  compositeOver,
  normalizeMask,
  parseHexColor,
  resizeMask,
  rgbaToModelInput,
} from "./background-remover";

test("capDimensions caps the long side and never upscales", () => {
  assert.deepEqual(capDimensions(4000, 3000), { width: 2048, height: 1536 });
  assert.deepEqual(capDimensions(800, 600), { width: 800, height: 600 });
  assert.deepEqual(capDimensions(100, 5000, 1000), { width: 20, height: 1000 });
});

test("rgbaToModelInput: CHW layout, divide-by-max, ImageNet mean/std", () => {
  // 2x1 image: white pixel, black pixel. Max channel = 255.
  const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  const input = rgbaToModelInput(rgba, 2, 1);
  assert.equal(input.length, 6);
  // R channel plane first: white -> (1-0.485)/0.229, black -> (0-0.485)/0.229
  assert.ok(Math.abs((input[0] ?? NaN) - 0.515 / 0.229) < 1e-6);
  assert.ok(Math.abs((input[1] ?? NaN) - -0.485 / 0.229) < 1e-6);
  // G plane, then B plane
  assert.ok(Math.abs((input[2] ?? NaN) - (1 - 0.456) / 0.224) < 1e-6);
  assert.ok(Math.abs((input[5] ?? NaN) - -0.406 / 0.225) < 1e-6);
  // Dim image divides by its own max, not 255: grey 128 -> 1.0 like white.
  const dim = rgbaToModelInput(new Uint8ClampedArray([128, 128, 128, 255]), 1, 1);
  assert.ok(Math.abs((dim[0] ?? NaN) - 0.515 / 0.229) < 1e-6);
});

test("normalizeMask min-max scales to 0..1 and survives flat masks", () => {
  const out = normalizeMask(new Float32Array([-1, 0, 3]));
  assert.deepEqual([...out], [0, 0.25, 1]);
  assert.deepEqual([...normalizeMask(new Float32Array([2, 2]))], [0, 0]);
});

test("resizeMask bilinearly interpolates and keeps corners", () => {
  const mask = new Float32Array([0, 1, 1, 0]); // 2x2
  const up = resizeMask(mask, 2, 2, 4, 4);
  assert.equal(up.length, 16);
  assert.equal(up[0], 0);
  assert.equal(up[3], 1);
  assert.equal(up[12], 1);
  assert.equal(up[15], 0);
  for (const v of up) assert.ok(v >= 0 && v <= 1);
  const same = resizeMask(mask, 2, 2, 2, 2);
  assert.deepEqual([...same], [0, 1, 1, 0]);
});

test("applyMaskToRgba writes alpha with haze trim, keeps RGB", () => {
  const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255]);
  const out = applyMaskToRgba(rgba, new Float32Array([1, 0, 0.5]));
  assert.equal(out[3], 255);
  assert.equal(out[7], 0);
  assert.ok((out[11] ?? -1) > 110 && (out[11] ?? -1) < 145);
  assert.deepEqual([out[0], out[1], out[2]], [10, 20, 30]);
  // Original untouched.
  assert.equal(rgba[7], 255);
});

test("compositeOver: transparent passthrough, colour and gradient blend", () => {
  const cutout = new Uint8ClampedArray([
    255,
    0,
    0,
    255, // opaque red
    255,
    0,
    0,
    0, // fully transparent
    255,
    0,
    0,
    128, // half
    0,
    0,
    255,
    0,
  ]);
  const transparent = compositeOver(cutout, 2, 2, { kind: "transparent" });
  assert.deepEqual([...transparent], [...cutout]);

  const white = compositeOver(cutout, 2, 2, { kind: "color", hex: "#ffffff" });
  assert.deepEqual([...white.slice(0, 4)], [255, 0, 0, 255]);
  assert.deepEqual([...white.slice(4, 8)], [255, 255, 255, 255]);
  assert.equal(white[9] ?? -1, 127); // half red over white
  assert.equal(white[11] ?? -1, 255);

  const gradient = compositeOver(cutout, 2, 2, {
    kind: "gradient",
    from: "#000000",
    to: "#ffffff",
  });
  // Bottom-right pixel is transparent over the gradient's white end.
  assert.deepEqual([...gradient.slice(12, 16)], [255, 255, 255, 255]);
  // Top row transparent pixel shows the black start.
  assert.deepEqual([...gradient.slice(4, 8)], [0, 0, 0, 255]);
});

test("parseHexColor parses and falls back to white", () => {
  assert.deepEqual(parseHexColor("#0ea5e9"), [14, 165, 233]);
  assert.deepEqual(parseHexColor("ffffff"), [255, 255, 255]);
  assert.deepEqual(parseHexColor("junk"), [255, 255, 255]);
});
