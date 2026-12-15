import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveHeavyReadSource } from "./heavy-read";
import { drainHeavyMirrorBatches } from "./heavy-mirror.server";

const on = { owner: true, switchOn: true, mirrorOn: true, pendingSaves: 0 };

test("the owner reads from Supabase only with the switch on", () => {
  assert.deepEqual(resolveHeavyReadSource(on), { source: "external", reason: "active" });
});

test("the switch is off by default and off returns to Lovable Cloud", () => {
  assert.deepEqual(resolveHeavyReadSource({ ...on, switchOn: false }), { source: "cloud", reason: "switch-off" });
});

test("a non-owner always reads Lovable Cloud, even with a switch row turned on", () => {
  assert.deepEqual(resolveHeavyReadSource({ ...on, owner: false }), { source: "cloud", reason: "not-owner" });
});

test("paused mirroring or unsent saves keep reads on Lovable Cloud", () => {
  assert.equal(resolveHeavyReadSource({ ...on, mirrorOn: false }).source, "cloud");
  assert.deepEqual(resolveHeavyReadSource({ ...on, pendingSaves: 1 }), { source: "cloud", reason: "pending-saves" });
});

test("a large delete drains in full batches of 25, at most 100 per run", async () => {
  const sizes = [25, 25, 25, 25, 25];
  const calls: number[] = [];
  const total = await drainHeavyMirrorBatches(4, 25, async (limit) => {
    calls.push(limit);
    const scanned = sizes.shift() ?? 0;
    return { scanned, mirrored: scanned, queued: 0 };
  });
  assert.deepEqual(calls, [25, 25, 25, 25]);
  assert.deepEqual(total, { scanned: 100, mirrored: 100, queued: 0 });
});

test("draining stops when the queue is empty or a save fails", async () => {
  const short = await drainHeavyMirrorBatches(4, 25, async () => ({ scanned: 3, mirrored: 3, queued: 0 }));
  assert.deepEqual(short, { scanned: 3, mirrored: 3, queued: 0 });
  let runs = 0;
  const failing = await drainHeavyMirrorBatches(4, 25, async () => { runs += 1; return { scanned: 25, mirrored: 24, queued: 1 }; });
  assert.equal(runs, 1);
  assert.equal(failing.queued, 1);
});
