import { test } from "node:test";
import assert from "node:assert/strict";
import { PHOTO_COOLDOWN_SECONDS, photoWaitMessage, photoWaitSeconds } from "./photo-cooldown";
import { claimPhotoSlot } from "./photo-cooldown.server";

const NOW = Date.parse("2026-12-16T17:00:00Z");

test("first photo is allowed, next within 45 seconds waits", () => {
  assert.equal(PHOTO_COOLDOWN_SECONDS, 45);
  assert.equal(photoWaitSeconds(null, NOW), 0);
  assert.equal(photoWaitSeconds(NOW, NOW), 45);
  assert.equal(photoWaitSeconds(NOW - 10_000, NOW), 35);
  assert.equal(photoWaitSeconds(NOW - 44_500, NOW), 1);
  assert.equal(photoWaitSeconds(NOW - 45_000, NOW), 0);
  assert.equal(photoWaitSeconds(NOW - 90_000, NOW), 0);
  assert.match(photoWaitMessage(35), /35 second/);
});

function fakeClient(lastCreatedAt: string | null, inserts: Array<Record<string, unknown>>) {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            order: () => ({
              limit: async () => ({
                data: lastCreatedAt ? [{ created_at: lastCreatedAt }] : [],
                error: null,
              }),
            }),
          }),
        }),
      }),
      insert: async (row: Record<string, unknown>) => {
        inserts.push(row);
        return { error: null };
      },
    }),
  } as never;
}

test("claimPhotoSlot records a free usage row when allowed", async () => {
  const inserts: Array<Record<string, unknown>> = [];
  const slot = await claimPhotoSlot("user-1", "free_photo", NOW, fakeClient(null, inserts));
  assert.deepEqual(slot, { ok: true });
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0]?.['tool'], "free_photo");
  assert.equal(inserts[0]?.['usd'], 0);
});

test("claimPhotoSlot blocks a second photo inside 45 seconds without recording", async () => {
  const inserts: Array<Record<string, unknown>> = [];
  const last = new Date(NOW - 10_000).toISOString();
  const slot = await claimPhotoSlot("user-1", "free_photo", NOW, fakeClient(last, inserts));
  assert.equal(slot.ok, false);
  if (!slot.ok) {
    assert.equal(slot.waitSeconds, 35);
    assert.match(slot.message, /45 second/);
  }
  assert.equal(inserts.length, 0);
});

test("claimPhotoSlot allows again after 45 seconds", async () => {
  const inserts: Array<Record<string, unknown>> = [];
  const last = new Date(NOW - 46_000).toISOString();
  const slot = await claimPhotoSlot("user-1", "free_photo_server", NOW, fakeClient(last, inserts));
  assert.deepEqual(slot, { ok: true });
  assert.equal(inserts[0]?.['tool'], "free_photo_server");
});
