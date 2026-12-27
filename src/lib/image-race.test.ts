// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import {
  IMAGE_RACE_FREE_FALLBACK_MS,
  IMAGE_RACE_MAX_MS,
  IMAGE_RACE_OUR_API_MS,
  mapConcurrent,
  staggeredImageRace,
} from "./image-race";

/** Manual clock: advance(ms) fires due timers in order. */
function fakeClock() {
  let now = 0;
  let seq = 0;
  const pending = new Map();
  const timers = {
    setTimeout: (fn, ms) => {
      const id = ++seq;
      pending.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout: (id) => pending.delete(id),
  };
  const advance = (ms) => {
    const target = now + ms;
    for (;;) {
      const due = [...pending.entries()]
        .filter(([, t]) => t.at <= target)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      pending.delete(due[0]);
      now = due[1].at;
      due[1].fn();
    }
    now = target;
  };
  return { timers, advance, now: () => now };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function attempts(clock, behaviour) {
  const started = [];
  const aborted = [];
  const make = (provider, delayMs) => ({
    provider,
    delayMs,
    run: (signal) => {
      started.push({ provider, at: clock.now() });
      signal.addEventListener("abort", () => aborted.push(provider));
      return behaviour[provider](signal);
    },
  });
  return {
    started,
    aborted,
    list: [
      make("pollinations-flux", 0),
      make("pollinations-turbo", IMAGE_RACE_OUR_API_MS),
      make("huggingface", IMAGE_RACE_FREE_FALLBACK_MS),
    ],
  };
}

const never = () => new Promise(() => {});
const fails = () => Promise.reject(new Error("provider down"));

describe("staggered image race 0s / 25s / 47s", () => {
  test("timing constants are 25s our API, 47s free fallback, 90s cap", () => {
    expect(IMAGE_RACE_OUR_API_MS).toBe(25_000);
    expect(IMAGE_RACE_FREE_FALLBACK_MS).toBe(47_000);
    expect(IMAGE_RACE_MAX_MS).toBe(90_000);
  });

  test("fast Pollinations wins before 25s; later providers never start", async () => {
    const clock = fakeClock();
    const a = attempts(clock, { "pollinations-flux": async () => "flux-img" });
    const result = await staggeredImageRace(a.list, { timers: clock.timers });
    expect(result).toEqual({ value: "flux-img", provider: "pollinations-flux" });
    clock.advance(120_000);
    expect(a.started.map((s) => s.provider)).toEqual(["pollinations-flux"]);
  });

  test("our API joins at exactly 25s, free fallback at exactly 47s", async () => {
    const clock = fakeClock();
    const a = attempts(clock, {
      "pollinations-flux": never,
      "pollinations-turbo": never,
      huggingface: async () => "hf-img",
    });
    const race = staggeredImageRace(a.list, { timers: clock.timers });
    clock.advance(24_999);
    expect(a.started.map((s) => s.provider)).toEqual(["pollinations-flux"]);
    clock.advance(1);
    expect(a.started).toContainEqual({ provider: "pollinations-turbo", at: 25_000 });
    clock.advance(21_999);
    expect(a.started.map((s) => s.provider)).not.toContain("huggingface");
    clock.advance(1);
    expect(a.started).toContainEqual({ provider: "huggingface", at: 47_000 });
    const result = await race;
    expect(result).toEqual({ value: "hf-img", provider: "huggingface" });
    // Losers still in flight are aborted once a winner lands.
    expect(a.aborted).toContain("pollinations-flux");
    expect(a.aborted).toContain("pollinations-turbo");
  });

  test("our API winning at 30s aborts Pollinations; fallback never starts", async () => {
    const clock = fakeClock();
    let resolveTurbo;
    const a = attempts(clock, {
      "pollinations-flux": never,
      "pollinations-turbo": () => new Promise((resolve) => { resolveTurbo = resolve; }),
      huggingface: never,
    });
    const race = staggeredImageRace(a.list, { timers: clock.timers });
    clock.advance(25_000);
    clock.advance(5_000);
    resolveTurbo("turbo-img");
    const result = await race;
    expect(result).toEqual({ value: "turbo-img", provider: "pollinations-turbo" });
    expect(a.aborted).toContain("pollinations-flux");
    clock.advance(120_000);
    expect(a.started.map((s) => s.provider)).not.toContain("huggingface");
  });

  test("early failure starts the next provider immediately, not at its slot", async () => {
    const clock = fakeClock();
    const a = attempts(clock, {
      "pollinations-flux": fails,
      "pollinations-turbo": async () => "turbo-img",
      huggingface: never,
    });
    const result = await staggeredImageRace(a.list, { timers: clock.timers });
    expect(result).toEqual({ value: "turbo-img", provider: "pollinations-turbo" });
    expect(a.started).toContainEqual({ provider: "pollinations-turbo", at: 0 });
  });

  test("all providers failing resolves null (gradient fallback), never rejects", async () => {
    const clock = fakeClock();
    const a = attempts(clock, {
      "pollinations-flux": fails,
      "pollinations-turbo": fails,
      huggingface: fails,
    });
    const result = await staggeredImageRace(a.list, { timers: clock.timers });
    expect(result).toBeNull();
  });

  test("hung providers hit the 90s hard cap and are aborted", async () => {
    const clock = fakeClock();
    const a = attempts(clock, {
      "pollinations-flux": never,
      "pollinations-turbo": never,
      huggingface: never,
    });
    const race = staggeredImageRace(a.list, { timers: clock.timers });
    clock.advance(89_999);
    await tick();
    let settled = false;
    race.then(() => { settled = true; });
    await tick();
    expect(settled).toBe(false);
    clock.advance(1);
    expect(await race).toBeNull();
    expect(a.aborted.sort()).toEqual(["huggingface", "pollinations-flux", "pollinations-turbo"]);
  });
});

describe("mapConcurrent (parallel image collection, round-2 retest)", () => {
  test("4 images run in parallel under the cap, order preserved", async () => {
    let active = 0;
    let maxActive = 0;
    const doneOrder = [];
    const started = Date.now();
    const results = await mapConcurrent([40, 10, 30, 20], 3, async (ms, i) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, ms));
      active -= 1;
      return `img${i}`;
    }, (i) => doneOrder.push(i));
    expect(results).toEqual(["img0", "img1", "img2", "img3"]);
    expect(maxActive).toBe(3); // parallel, but capped for free providers
    expect(doneOrder.length).toBe(4);
    // Sequential would take >=100ms; parallel batch finishes far sooner.
    expect(Date.now() - started).toBeLessThan(90);
  });
  test("limit 1 stays sequential; empty batch is empty", async () => {
    let active = 0;
    let maxActive = 0;
    await mapConcurrent([1, 2, 3], 1, async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
    });
    expect(maxActive).toBe(1);
    expect(await mapConcurrent([], 3, async () => 1)).toEqual([]);
  });
});
