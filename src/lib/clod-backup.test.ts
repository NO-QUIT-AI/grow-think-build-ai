// @ts-nocheck -- Bun test runner.
import { beforeEach, afterEach, expect, test } from "bun:test";
import { clodEnabled, clodTextModel, clodImage, clodVideoStart, _resetClodUsageForTests, CLOD_CAPS } from "./clod-backup.server";
import { aiCandidates, _resetAiUsageForTests } from "./ai-provider.server";
const keys = ["CLOD_ENABLED", "CLOD_API_KEY", "CLOD_TEXT_MODEL", "GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "DEEPSEEK_API_KEY"];
const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
beforeEach(() => { _resetClodUsageForTests(); _resetAiUsageForTests(); for (const k of keys) delete process.env[k]; });
afterEach(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

test("flag off by default: no CLōD candidate, image/video refuse", async () => {
  process.env.CLOD_API_KEY = "test-key"; process.env.GEMINI_API_KEY = "g";
  expect(clodEnabled()).toBe(false);
  expect(aiCandidates().map(c => c.name)).not.toContain("CLōD");
  await expect(clodImage("tea shop")).rejects.toThrow("off");
  process.env.CLOD_ENABLED = "off";
  expect(clodEnabled()).toBe(false);
});
test("enabled: free text backup after OpenRouter free, capped, text-only, freeOnly-safe", () => {
  process.env.CLOD_ENABLED = "true"; process.env.CLOD_API_KEY = "test-key";
  process.env.GEMINI_API_KEY = "g"; process.env.GROQ_API_KEY = "gr"; process.env.OPENROUTER_API_KEY = "or";
  const chat = aiCandidates();
  const clod = chat.find(c => c.name === "CLōD");
  expect(clod.model.modelId).toBe("clod/gemma-4-31b-it");
  expect([clod.free, clod.rpm, clod.rpd, clod.quotaKey]).toEqual([true, CLOD_CAPS.textRpm, CLOD_CAPS.textRpd, "CLōD:free-pool"]);
  expect(chat.map(c => c.name).indexOf("CLōD")).toBe(chat.map(c => c.model.modelId).indexOf("openrouter/free") + 1);
  expect(aiCandidates(true).map(c => c.name)).not.toContain("CLōD"); // vision excluded
  expect(aiCandidates(false, "coding", true).every(c => c.free)).toBe(true);
  process.env.CLOD_TEXT_MODEL = "paid/model"; // non-free model name refused
  expect(clodTextModel()).toBe("clod/gemma-4-31b-it");
  process.env.CLOD_TEXT_MODEL = "clod/qwen3p5-9b";
  expect(clodTextModel()).toBe("clod/qwen3p5-9b");
});
test("image/video daily caps below shared quota, synthetic mock fetch", async () => {
  process.env.CLOD_ENABLED = "true"; process.env.CLOD_API_KEY = "test-key";
  const realFetch = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, opts) => { calls.push(String(url));
    return new Response(JSON.stringify(String(url).includes("/videos") ? { id: "vid1" } : { data: [{ url: "https://x/img.png" }] }),
      { status: 200, headers: { "content-type": "application/json" } }); };
  try {
    for (let i = 0; i < CLOD_CAPS.imagePerDay; i++) expect((await clodImage("small tea shop, no text")).url).toContain("img.png");
    await expect(clodImage("one more")).rejects.toThrow("cap");
    for (let i = 0; i < CLOD_CAPS.videoPerDay; i++) expect(await clodVideoStart("steam from tea cup")).toBe("vid1");
    await expect(clodVideoStart("one more")).rejects.toThrow("cap");
    expect(calls.every(u => u.startsWith("https://api.clod.io/v1/"))).toBe(true);
  } finally { globalThis.fetch = realFetch; }
});
