// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { splitScript, scenesForMinutes } from "./byok-video";

describe("byok video", () => {
  it("splits long scripts into scenes of at most 22 words", () => {
    const script = Array.from({ length: 100 }, (_, i) => `word${i}`).join(" ") + ". Short end.";
    const scenes = splitScript(script);
    expect(scenes.every(s => s.split(" ").length <= 22)).toBe(true);
    expect(scenes.join(" ").split(" ").length).toBe(102);
  });
  it("1 hour at 5s clips needs 720 scenes", () => {
    expect(scenesForMinutes(60)).toBe(720);
  });
});

import { MAX_BYOK_SCENES, pendingSceneCount, sceneCapError, redactKey, isFalUrl, jobId, loadKeys, saveKeys, BYOK_STORAGE } from "./byok-video";

describe("byok safety (item 4)", () => {
  it("caps scenes and counts only unpaid pending scenes", () => {
    expect(sceneCapError(MAX_BYOK_SCENES)).toBeNull();
    expect(sceneCapError(MAX_BYOK_SCENES + 1)).toContain(String(MAX_BYOK_SCENES));
    expect(pendingSceneCount([{ status: "done" }, { status: "pending" }, { status: "error" }])).toBe(2);
  });
  it("redacts the key from provider errors", () => {
    expect(redactKey("bad key SECRET123 here", "SECRET123")).toBe("bad key [key hidden] here");
  });
  it("only sends the key to Fal https hosts", () => {
    expect(isFalUrl("https://queue.fal.run/fal-ai/ltx-video/requests/1/status")).toBe(true);
    expect(isFalUrl("https://evil.example.com/steal")).toBe(false);
    expect(isFalUrl("http://queue.fal.run/x")).toBe(false);
    expect(isFalUrl("not a url")).toBe(false);
  });
  it("job id is stable per model+scene (resume, not re-charge)", () => {
    expect(jobId("fal-ai/ltx-video", "scene one")).toBe(jobId("fal-ai/ltx-video", "scene one"));
    expect(jobId("fal-ai/ltx-video", "scene one")).not.toBe(jobId("fal-ai/ltx-video", "scene two"));
  });
  it("keys are session-only and legacy localStorage copy is wiped", () => {
    const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), _m: m }; };
    globalThis.localStorage = store(); globalThis.sessionStorage = store();
    localStorage.setItem(BYOK_STORAGE, JSON.stringify({ fal: "legacy" }));
    expect(loadKeys()).toEqual({ fal: "legacy" });
    expect(localStorage.getItem(BYOK_STORAGE)).toBeNull();
    saveKeys({ fal: "new" });
    expect(localStorage.getItem(BYOK_STORAGE)).toBeNull();
    expect(loadKeys()).toEqual({ fal: "new" });
  });
});
