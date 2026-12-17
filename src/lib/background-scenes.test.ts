import { test } from "node:test";
import assert from "node:assert/strict";
import { coverRect, placedRect, SCENE_IDS } from "./background-scenes";

test("coverRect fills the frame and centre-crops the overflow", () => {
  // Wide source into square frame: height matches, width overflows equally.
  assert.deepEqual(coverRect(200, 100, 100, 100), { x: -50, y: 0, width: 200, height: 100 });
  // Tall source into wide frame.
  assert.deepEqual(coverRect(100, 200, 200, 100), { x: 0, y: -150, width: 200, height: 400 });
  // Same aspect: exact fit.
  assert.deepEqual(coverRect(640, 480, 320, 240), { x: 0, y: 0, width: 320, height: 240 });
});

test("placedRect centres at scale 1 and honours scale + offset", () => {
  assert.deepEqual(placedRect(100, 100, 100, 100, 1, 0, 0), {
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  });
  // Half size, pushed right by 10% of frame and down by 20%.
  assert.deepEqual(placedRect(100, 100, 100, 100, 0.5, 0.1, 0.2), {
    x: 35,
    y: 45,
    width: 50,
    height: 50,
  });
  // Portrait cut-out in a landscape frame fits by height.
  const r = placedRect(200, 100, 50, 100, 1, 0, 0);
  assert.equal(r.height, 100);
  assert.equal(r.width, 50);
  assert.equal(r.x, 75);
});

test("scene list is stable", () => {
  assert.deepEqual(SCENE_IDS, ["mountain", "city", "beach", "forest", "sunset"]);
});
