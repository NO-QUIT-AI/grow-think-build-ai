// @ts-nocheck -- Bun test runner.
import { beforeEach, afterEach, expect, test } from "bun:test";
import { zaiEnabled, zaiTextModel, zaiVisionModel, ZAI_CAPS, ZAI_FREE_VISION_MODEL } from "./zai-backup.server";
import { aiCandidates, _resetAiUsageForTests } from "./ai-provider.server";
const keys = ["ZAI_ENABLED", "ZAI_API_KEY", "ZAI_TEXT_MODEL", "ZAI_VISION_MODEL", "GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "DEEPSEEK_API_KEY", "CLOD_ENABLED", "CLOD_API_KEY"];
const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
beforeEach(() => { _resetAiUsageForTests(); for (const k of keys) delete process.env[k]; });
afterEach(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

test("flag off by default: no Z.ai candidate even with a key", () => {
  process.env.ZAI_API_KEY = "test-key"; process.env.GEMINI_API_KEY = "g";
  expect(zaiEnabled()).toBe(false);
  expect(aiCandidates().map(c => c.name)).not.toContain("Z.ai");
  process.env.ZAI_ENABLED = "off";
  expect(zaiEnabled()).toBe(false);
});
test("enabled: coding backup after OpenRouter GLM, capped, freeOnly-safe, paid model refused", () => {
  process.env.ZAI_ENABLED = "true"; process.env.ZAI_API_KEY = "test-key";
  process.env.GEMINI_API_KEY = "g"; process.env.GROQ_API_KEY = "gr"; process.env.OPENROUTER_API_KEY = "or";
  const coding = aiCandidates(false, "coding");
  const zai = coding.find(c => c.name === "Z.ai");
  expect(zai.model.modelId).toBe("glm-4.7-flash");
  expect([zai.free, zai.rpm, zai.rpd, zai.quotaKey]).toEqual([true, ZAI_CAPS.rpm, ZAI_CAPS.rpd, "Z.ai:free-pool"]);
  const ids = coding.map(c => c.model.modelId);
  expect(ids.indexOf("glm-4.7-flash")).toBe(ids.indexOf("z-ai/glm-5.3:free") + 1);
  expect(aiCandidates(false, "coding", true).every(c => c.free)).toBe(true);
  process.env.ZAI_TEXT_MODEL = "glm-5.3-flash"; // paid model name refused
  expect(zaiTextModel()).toBe("glm-4.7-flash");
  process.env.ZAI_TEXT_MODEL = "glm-4.5-flash";
  expect(zaiTextModel()).toBe("glm-4.5-flash");
});
test("vision: free vision model joins, text model excluded", () => {
  process.env.ZAI_ENABLED = "true"; process.env.ZAI_API_KEY = "test-key";
  process.env.GEMINI_API_KEY = "g"; process.env.OPENROUTER_API_KEY = "or";
  const vision = aiCandidates(true);
  const zai = vision.filter(c => c.name === "Z.ai");
  expect(zai.map(c => c.model.modelId)).toEqual([ZAI_FREE_VISION_MODEL]);
  process.env.ZAI_VISION_MODEL = "glm-5.3"; // paid vision name refused
  expect(zaiVisionModel()).toBe(ZAI_FREE_VISION_MODEL);
});
