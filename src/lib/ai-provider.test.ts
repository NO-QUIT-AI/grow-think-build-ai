// @ts-nocheck -- Bun test runner.
import { beforeEach, afterEach, expect, test } from "bun:test";
import { aiCandidates, fallbackModel, createChatModel, isCodingRequest, AI_FREE_LIMITS, _resetAiUsageForTests } from "./ai-provider.server";
const saved = { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY, GROQ_API_KEY: process.env.GROQ_API_KEY, DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY, GEMINI_API_KEY: process.env.GEMINI_API_KEY };
beforeEach(() => { _resetAiUsageForTests(); for (const key of Object.keys(saved)) delete process.env[key]; });
afterEach(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
const options = { prompt: [], abortSignal: new AbortController().signal };
function mock(name, calls, parts, error = false) {
  return { name, model: { specificationVersion: "v4", provider: name, modelId: name, supportedUrls: {},
    doGenerate: async () => { calls.push(name); if (error) throw new Error("429"); return { content: [{ type: "text", text: name }] }; },
    doStream: async () => { calls.push(name); if (error) throw new Error("402"); return { stream: new ReadableStream({ start(c) { parts.forEach(p => c.enqueue(p)); c.close(); } }) }; },
  } };
}
test("free-first order with existing keys; paid DeepSeek last", () => {
  process.env.OPENROUTER_API_KEY = "test-or"; process.env.GROQ_API_KEY = "test-groq"; process.env.DEEPSEEK_API_KEY = "test-deepseek"; process.env.GEMINI_API_KEY = "test-gemini";
  expect(aiCandidates().map(c => `${c.name}:${c.model.modelId}`)).toEqual([
    "Gemini:gemini-3.5-flash-lite", "Groq:openai/gpt-oss-120b", "OpenRouter:openrouter/free",
    "Gemini:gemini-helium", "Gemini:gemini-3.8-flash", "OpenRouter:openai/gpt-4o-mini", "DeepSeek:deepseek-chat"]);
  expect(aiCandidates(false, "coding").at(-1).name).toBe("DeepSeek");
  expect(AI_FREE_LIMITS.map(x => x.provider)).toEqual(["Gemini", "Groq", "OpenRouter", "OpenRouter", "OpenRouter", "CLōD", "Z.ai"]);
});
test("provider order without OpenRouter", () => {
  process.env.GROQ_API_KEY = "test-groq"; process.env.DEEPSEEK_API_KEY = "test-deepseek"; process.env.GEMINI_API_KEY = "test-gemini";
  expect(aiCandidates().map(c => c.name)).toEqual(["Gemini", "Groq", "Gemini", "Gemini", "DeepSeek"]);
  expect(aiCandidates(true).map(c => c.name)).toEqual(["Gemini", "Gemini", "Gemini"]);
});
test("missing keys are skipped rather than stopping the chain", () => {
  delete process.env.GROQ_API_KEY; delete process.env.DEEPSEEK_API_KEY; process.env.GEMINI_API_KEY = "test";
  expect(aiCandidates().map(c => c.name)).toEqual(["Gemini", "Gemini", "Gemini"]);
});
test("coding and voice follow free-first order", () => {
  process.env.GROQ_API_KEY = "test-groq"; process.env.DEEPSEEK_API_KEY = "test-deepseek"; process.env.GEMINI_API_KEY = "test-gemini";
  expect(aiCandidates(false, "coding").map(c => c.model.modelId)).toEqual(["gemini-helium", "gemini-3.5-flash-lite", "openai/gpt-oss-120b", "gemini-3.8-flash", "deepseek-chat"]);
  expect(aiCandidates(false, "voice").map(c => c.name)).toEqual(["Gemini", "Groq", "Gemini", "Gemini", "DeepSeek"]);
  expect(aiCandidates().at(0).model.modelId).toBe("gemini-3.5-flash-lite");
  expect(createChatModel(true).modelId).toBe("gemini-gemini-groq-gemini-deepseek");
});
test("main chat continues when Gemini key is missing", () => {
  process.env.GROQ_API_KEY = "test-groq"; delete process.env.GEMINI_API_KEY;
  expect(createChatModel().modelId).toContain("groq");
});
test("coding requests in English and Roman Urdu choose coding route", () => {
  expect(isCodingRequest("Bhai ye code change kar do")).toBe(true);
  expect(isCodingRequest("Home page ka title badal do")).toBe(true);
  expect(isCodingRequest("Build a website")).toBe(true);
  expect(isCodingRequest("Bhai main kaisa hoon?")).toBe(false);
});
test("exhausted coding credit hands off to Groq", async () => {
  const calls = [];
  await fallbackModel([mock("DeepSeek", calls, [], true), mock("Groq", calls, [])]).doGenerate(options);
  expect(calls).toEqual(["DeepSeek", "Groq"]);
});
test("stalled stream before any output hands off to next provider", async () => {
  const calls = [];
  const stalled = mock("Groq", calls, []);
  stalled.model.doStream = async () => { calls.push("Groq"); return { stream: new ReadableStream() }; };
  const result = await fallbackModel([stalled, mock("DeepSeek", calls, [{ type: "text-delta", id: "1", delta: "ready" }])], 10).doStream(options);
  const parts = []; for await (const part of result.stream) parts.push(part);
  expect(calls).toEqual(["Groq", "DeepSeek"]);
  expect(parts[0].delta).toBe("ready");
});
test("nonstream errors fall through DeepSeek to Gemini", async () => {
  const calls = [];
  const result = await fallbackModel([mock("Groq", calls, [], true), mock("DeepSeek", calls, [], true), mock("Gemini", calls, [])]).doGenerate(options);
  expect(calls).toEqual(["Groq", "DeepSeek", "Gemini"]);
  expect(result.content[0].text).toBe("Gemini");
});
test("stream error frames before output fail over and are not exposed", async () => {
  const calls = [];
  const model = fallbackModel([mock("Groq", calls, [{ type: "error", error: "quota" }]), mock("DeepSeek", calls, [], true), mock("Gemini", calls, [{ type: "text-delta", id: "1", delta: "hello" }])]);
  const result = await model.doStream(options);
  const parts = []; for await (const part of result.stream) parts.push(part);
  expect(calls).toEqual(["Groq", "DeepSeek", "Gemini"]);
  expect(parts).toEqual([{ type: "text-delta", id: "1", delta: "hello" }]);
});
test("never replays a tool call already emitted when a later stream error occurs", async () => {
  const calls = [];
  const model = fallbackModel([mock("Groq", calls, [{ type: "tool-call", toolCallId: "1", toolName: "save", input: "{}" }, { type: "error", error: "broken" }]), mock("DeepSeek", calls, [])]);
  const result = await model.doStream(options); for await (const part of result.stream) {}
  expect(calls).toEqual(["Groq"]);
});
test("cancellation stops without using the next provider", async () => {
  const calls = []; const abort = new AbortController(); abort.abort(new Error("cancelled"));
  await expect(fallbackModel([mock("Groq", calls, [], true), mock("DeepSeek", calls, [])]).doGenerate({ ...options, abortSignal: abort.signal })).rejects.toThrow("cancelled");
  expect(calls).toEqual([]);
});
test("all providers unavailable reports a safe final error", async () => {
  const calls = [];
  await expect(fallbackModel([mock("Groq", calls, [], true), mock("DeepSeek", calls, [], true), mock("Gemini", calls, [], true)]).doStream(options)).rejects.toThrow("AI abhi jawab nahi de raha");
  expect(calls).toEqual(["Groq", "DeepSeek", "Gemini"]);
});test("a long build stream keeps running after the first-output wait has passed", async () => {
  let streamSignal;
  const slow = { name: "DeepSeek", model: { specificationVersion: "v4", provider: "d", modelId: "d", supportedUrls: {},
    doStream: async (o) => { streamSignal = o.abortSignal; return { stream: new ReadableStream({ async start(c) {
      c.enqueue({ type: "tool-input-delta", id: "1", delta: "<html>" });
      await new Promise(r => setTimeout(r, 60));
      c.enqueue({ type: "tool-input-delta", id: "1", delta: "</html>" }); c.close();
    } }) }; } } };
  const result = await fallbackModel([slow], 10).doStream(options);
  const reader = result.stream.getReader(); const got = [];
  for (;;) { const n = await reader.read(); if (n.done) break; got.push(n.value.delta); }
  expect(got.join("")).toBe("<html></html>");
  expect(streamSignal.aborted).toBe(false);
});

test("free caps skip exhausted provider and large output skips Groq-sized cap", async () => {
  const calls = [];
  const capped = { ...mock("Groq", calls, []), rpm: 1, rpd: 90, maxOutputTokens: 4000 };
  const next = mock("Gemini", calls, []);
  await fallbackModel([capped, next]).doGenerate(options);
  await fallbackModel([capped, next]).doGenerate(options); // rpm cap reached -> Gemini only
  expect(calls).toEqual(["Groq", "Gemini"]);
  _resetAiUsageForTests(); calls.length = 0;
  await fallbackModel([capped, next]).doGenerate({ ...options, maxOutputTokens: 8192 });
  expect(calls).toEqual(["Gemini"]);
});
test("429 puts provider in cooldown for the next request", async () => {
  const calls = [];
  const limited = mock("Groq", calls, [], true); const next = mock("Gemini", calls, []);
  await fallbackModel([limited, next]).doGenerate(options);
  await fallbackModel([limited, next]).doGenerate(options);
  expect(calls).toEqual(["Groq", "Gemini", "Gemini"]);
});

test("Helium thinking is pinned minimal for chat and medium for coding, with conservative caps", () => {
  process.env.GEMINI_API_KEY = "test-gemini";
  const chat = aiCandidates().find(c => c.model.modelId === "gemini-helium");
  const coding = aiCandidates(false, "coding").find(c => c.model.modelId === "gemini-helium");
  expect(chat.providerOptions).toEqual({ gemini: { reasoningEffort: "minimal" } });
  expect(coding.providerOptions).toEqual({ gemini: { reasoningEffort: "medium" } });
  expect([chat.rpm, chat.rpd, chat.free]).toEqual([4, 45, true]);
});
test("fallback merges candidate providerOptions into the model call", async () => {
  const calls = []; let seen;
  const m = mock("Gemini", calls, []); const orig = m.model.doGenerate;
  m.model.doGenerate = async (o) => { seen = o.providerOptions; return orig(); };
  await fallbackModel([{ ...m, providerOptions: { gemini: { reasoningEffort: "minimal" } } }]).doGenerate(options);
  expect(seen).toEqual({ gemini: { reasoningEffort: "minimal" } });
});

test("stream stalled mid-build errors instead of hanging forever", async () => {
  const stalled = { name: "Gemini", model: { specificationVersion: "v4", provider: "g", modelId: "g", supportedUrls: {},
    doStream: async () => ({ stream: new ReadableStream({ start(c) { c.enqueue({ type: "tool-input-delta", id: "1", delta: "<html>" }); } }) }) } };
  const result = await fallbackModel([stalled], 10, 30).doStream(options);
  const reader = result.stream.getReader();
  expect((await reader.read()).value.delta).toBe("<html>");
  await expect(reader.read()).rejects.toThrow("AI stream stalled");
});
test("reasoning parts keep a thinking model alive past the first-output wait", async () => {
  const thinking = { name: "Gemini", model: { specificationVersion: "v4", provider: "g", modelId: "g", supportedUrls: {},
    doStream: async () => ({ stream: new ReadableStream({ async start(c) {
      await new Promise(r => setTimeout(r, 10));
      c.enqueue({ type: "reasoning-delta", id: "r", delta: "planning" });
      await new Promise(r => setTimeout(r, 15));
      c.enqueue({ type: "text-delta", id: "1", delta: "ready" }); c.close();
    } }) }) } };
  const result = await fallbackModel([thinking], 20).doStream(options);
  const parts = []; for await (const part of result.stream) parts.push(part);
  expect(parts.at(-1).delta).toBe("ready");
});
test("endless reasoning hits absolute first-output cap and fails over", async () => {
  const calls = [];
  const thinking = { name: "Gemini", model: { specificationVersion: "v4", provider: "g", modelId: "g", supportedUrls: {},
    doStream: async () => { calls.push("Gemini"); return { stream: new ReadableStream({ async start(c) {
      for (;;) { c.enqueue({ type: "reasoning-delta", id: "r", delta: "…" }); await new Promise(r => setTimeout(r, 5)); }
    } }) }; } } };
  const result = await fallbackModel([thinking, mock("DeepSeek", calls, [{ type: "text-delta", id: "1", delta: "ready" }])], 20, 90_000, 45).doStream(options);
  const parts = []; for await (const part of result.stream) parts.push(part);
  expect(calls).toEqual(["Gemini", "DeepSeek"]);
  expect(parts.at(-1).delta).toBe("ready");
});
test("reasoning trickle after output does not reset stall idle", async () => {
  const trickle = { name: "Gemini", model: { specificationVersion: "v4", provider: "g", modelId: "g", supportedUrls: {},
    doStream: async () => ({ stream: new ReadableStream({ async start(c) {
      c.enqueue({ type: "tool-input-delta", id: "1", delta: "<html>" });
      for (;;) { await new Promise(r => setTimeout(r, 5)); c.enqueue({ type: "reasoning-delta", id: "r", delta: "…" }); }
    } }) }) } };
  const result = await fallbackModel([trickle], 10, 40).doStream(options);
  const reader = result.stream.getReader();
  expect((await reader.read()).value.delta).toBe("<html>");
  await expect((async () => { for (;;) { const n = await reader.read(); if (n.done) break; } })()).rejects.toThrow("AI stream stalled");
});

test("INTELLECT-4 free is coding-only backup before free router, never chat/voice/vision", () => {
  process.env.OPENROUTER_API_KEY = "test-or"; process.env.GEMINI_API_KEY = "test-gemini"; process.env.GROQ_API_KEY = "test-groq";
  const coding = aiCandidates(false, "coding").map(c => c.model.modelId);
  expect(coding).toEqual(["gemini-helium", "gemini-3.5-flash-lite", "openai/gpt-oss-120b",
    "prime-intellect/intellect-4:free", "~z-ai/glm-latest:free", "z-ai/glm-5.3:free", "openrouter/free", "gemini-3.8-flash", "openai/gpt-4o-mini"]);
  expect(aiCandidates().map(c => c.model.modelId)).not.toContain("prime-intellect/intellect-4:free");
  expect(aiCandidates(false, "voice").map(c => c.model.modelId)).not.toContain("prime-intellect/intellect-4:free");
  expect(aiCandidates(true, "coding").map(c => c.model.modelId)).not.toContain("prime-intellect/intellect-4:free");
  const intel = aiCandidates(false, "coding").find(c => c.model.modelId === "prime-intellect/intellect-4:free");
  expect([intel.free, intel.rpm, intel.rpd]).toEqual([true, 8, 40]);
});
test("INTELLECT-4 can be switched off by env without code change", () => {
  process.env.OPENROUTER_API_KEY = "test-or"; process.env.OPENROUTER_INTELLECT_MODEL = "off";
  try {
    expect(aiCandidates(false, "coding").map(c => c.model.modelId)).not.toContain("prime-intellect/intellect-4:free");
  } finally { delete process.env.OPENROUTER_INTELLECT_MODEL; }
});
test("OpenRouter free models share one daily pool counter", async () => {
  const calls = [];
  const intel = { ...mock("OpenRouter", calls, []), rpm: 8, rpd: 2, quotaKey: "OpenRouter:free-pool" };
  intel.model.modelId = "prime-intellect/intellect-4:free";
  const router = { ...mock("OpenRouter", calls, []), rpm: 15, rpd: 45, quotaKey: "OpenRouter:free-pool" };
  router.model.modelId = "openrouter/free";
  const next = mock("Gemini", calls, []);
  await fallbackModel([intel, next]).doGenerate(options);
  await fallbackModel([intel, next]).doGenerate(options);
  await fallbackModel([intel, next]).doGenerate(options); // intellect daily cap hit -> Gemini
  expect(calls).toEqual(["OpenRouter", "OpenRouter", "Gemini"]);
  calls.length = 0;
  // Shared pool already at 2: a router candidate capped at 2/day is also exhausted.
  const routerCapped = { ...router, rpd: 2 };
  await fallbackModel([routerCapped, next]).doGenerate(options);
  expect(calls).toEqual(["Gemini"]);
});
test("GLM Latest free alias is coding-only after INTELLECT-4, pinned 5.3 fallback, never chat/voice/vision", () => {
  process.env.OPENROUTER_API_KEY = "test-or"; process.env.GEMINI_API_KEY = "test-gemini"; process.env.GROQ_API_KEY = "test-groq";
  delete process.env.OPENROUTER_GLM_MODEL;
  const coding = aiCandidates(false, "coding").map(c => c.model.modelId);
  expect(coding.indexOf("~z-ai/glm-latest:free")).toBe(coding.indexOf("prime-intellect/intellect-4:free") + 1);
  expect(coding.indexOf("z-ai/glm-5.3:free")).toBe(coding.indexOf("~z-ai/glm-latest:free") + 1);
  for (const id of ["~z-ai/glm-latest:free", "z-ai/glm-5.3:free"]) {
    expect(aiCandidates().map(c => c.model.modelId)).not.toContain(id);
    expect(aiCandidates(false, "voice").map(c => c.model.modelId)).not.toContain(id);
    expect(aiCandidates(true, "coding").map(c => c.model.modelId)).not.toContain(id);
    const glm = aiCandidates(false, "coding").find(c => c.model.modelId === id);
    expect([glm.free, glm.rpm, glm.rpd, glm.quotaKey]).toEqual([true, 8, 40, "OpenRouter:free-pool"]);
  }
});
test("GLM can be switched off or rolled back to pinned 5.3 by env without code change", () => {
  process.env.OPENROUTER_API_KEY = "test-or"; process.env.OPENROUTER_GLM_MODEL = "off";
  try {
    const coding = aiCandidates(false, "coding").map(c => c.model.modelId);
    expect(coding).not.toContain("~z-ai/glm-latest:free");
    expect(coding).not.toContain("z-ai/glm-5.3:free");
    process.env.OPENROUTER_GLM_MODEL = "z-ai/glm-5.3:free";
    const rolledBack = aiCandidates(false, "coding").map(c => c.model.modelId);
    expect(rolledBack).not.toContain("~z-ai/glm-latest:free");
    expect(rolledBack.filter(id => id === "z-ai/glm-5.3:free")).toHaveLength(1);
  } finally { delete process.env.OPENROUTER_GLM_MODEL; }
});
test("vision coding chain (image-to-app) is Gemini-first and excludes text-only models", () => {
  process.env.GEMINI_API_KEY = "test-gemini";
  process.env.GROQ_API_KEY = "test-groq";
  process.env.DEEPSEEK_API_KEY = "test-deepseek";
  process.env.OPENROUTER_API_KEY = "test-openrouter";
  const ids = aiCandidates(true, "coding").map(c => `${c.name}:${c.model.modelId}`);
  expect(ids[0]).toBe("Gemini:gemini-helium");
  expect(ids).toContain("Gemini:gemini-3.5-flash-lite");
  for (const banned of ["Groq:openai/gpt-oss-120b", "DeepSeek:deepseek-chat",
    "OpenRouter:prime-intellect/intellect-4:free", "OpenRouter:~z-ai/glm-latest:free"]) {
    expect(ids).not.toContain(banned);
  }
});
test("freeOnly vision chain contains no paid candidate (earning-first image-to-app)", () => {
  process.env.GEMINI_API_KEY = "test-gemini";
  process.env.OPENROUTER_API_KEY = "test-openrouter";
  const chain = aiCandidates(true, "coding", true);
  expect(chain.length).toBeGreaterThan(0);
  expect(chain.every(c => c.free)).toBe(true);
});
