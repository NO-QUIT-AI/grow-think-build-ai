// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { generateProjectImages, PROJECT_IMAGE_CONCURRENCY } from "./project-images.server";

const slots = [0, 1, 2, 3].map((i) => ({ label: `Image ${i + 1}`, prompt: `p${i}` }));

describe("generateProjectImages (parallel batch, round-2 retest 185s fix)", () => {
  test("cooldown claimed once for the batch, slots run concurrently, order kept", async () => {
    let claims = 0;
    let active = 0;
    let maxActive = 0;
    const progress = [];
    const gen = generateProjectImages("user1", slots, {
      claimCooldown: async () => { claims += 1; return { ok: true }; },
      sleepMs: async () => {},
      generateOne: async (slot, i) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 30 - i * 5));
        active -= 1;
        return { url: `https://img.example/${i}.jpg`, provider: "test" };
      },
    });
    let results;
    for (;;) {
      const step = await gen.next();
      if (step.done) { results = step.value; break; }
      progress.push(step.value);
    }
    expect(claims).toBe(1); // not one 45s cooldown wait per image
    expect(maxActive).toBe(PROJECT_IMAGE_CONCURRENCY);
    expect(results.map((r) => r.url)).toEqual([
      "https://img.example/0.jpg",
      "https://img.example/1.jpg",
      "https://img.example/2.jpg",
      "https://img.example/3.jpg",
    ]);
    expect(progress.map((p) => p.done)).toEqual([1, 2, 3, 4]);
    expect(progress.every((p) => p.total === 4)).toBe(true);
  });

  test("cooldown wait yields progress once, then batch proceeds; slot failure is null not fatal", async () => {
    let claims = 0;
    const progress = [];
    const gen = generateProjectImages("user1", slots.slice(0, 2), {
      claimCooldown: async () => (++claims === 1 ? { ok: false, waitSeconds: 30 } : { ok: true }),
      sleepMs: async () => {},
      generateOne: async (slot, i) => {
        if (i === 1) throw new Error("provider down");
        return { url: "https://img.example/0.jpg", provider: "test" };
      },
    });
    let results;
    for (;;) {
      const step = await gen.next();
      if (step.done) { results = step.value; break; }
      progress.push(step.value);
    }
    expect(progress[0].waitSeconds).toBe(30);
    expect(results[0].url).toContain("0.jpg");
    expect(results[1]).toBeNull();
  });
});
