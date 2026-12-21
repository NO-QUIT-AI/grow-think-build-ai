import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_DAILY_CAPS, capReached, utcDayStartIso } from "./ai-daily-cap";
import { claimDailyAiSlot } from "./ai-daily-cap.server";
const NOW = Date.parse("2026-12-21T15:00:00Z");
function fake(count: number, owner = false, fail = false) {
  const inserts: unknown[] = [];
  return { inserts, client: {
    rpc: async () => ({ data: owner }),
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ gte: async () => fail ? { count: null, error: { message: "db down" } } : { count, error: null } }) }) }),
      insert: async (r: unknown) => { inserts.push(r); return { error: null }; },
    }),
  } as never };
}
test("caps and day boundary", () => {
  assert.deepEqual({ ...AI_DAILY_CAPS }, { ai_scout: 10, ai_cv_polish: 20, ai_studio: 30, ai_website: 20, ai_chat: 200 });
  assert.equal(utcDayStartIso(NOW), "2026-12-21T00:00:00.000Z");
  assert.equal(capReached(9, "ai_scout"), false);
  assert.equal(capReached(10, "ai_scout"), true);
});
test("under limit records, at limit blocks without record", async () => {
  const a = fake(9); assert.equal((await claimDailyAiSlot("u", "ai_scout", NOW, a.client)).ok, true); assert.equal(a.inserts.length, 1);
  const b = fake(10); const r = await claimDailyAiSlot("u", "ai_scout", NOW, b.client);
  assert.equal(r.ok, false); if (!r.ok) assert.match(r.message, /free limit/); assert.equal(b.inserts.length, 0);
});
test("owner exempt and DB error fail-open", async () => {
  const o = fake(999, true); assert.equal((await claimDailyAiSlot("u", "ai_chat", NOW, o.client)).ok, true); assert.equal(o.inserts.length, 0);
  const f = fake(0, false, true); assert.equal((await claimDailyAiSlot("u", "ai_chat", NOW, f.client)).ok, true);
});
