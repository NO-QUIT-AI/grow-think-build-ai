import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, type ModelMessage } from "ai";
import { clodEnabled, clodTextModel, CLOD_BASE, CLOD_CAPS } from "./clod-backup.server";
import { zaiEnabled, zaiTextModel, zaiVisionModel, ZAI_BASE, ZAI_CAPS } from "./zai-backup.server";

type Model = ReturnType<ReturnType<typeof createOpenAICompatible>["chatModel"]>;
type StreamPart = Awaited<ReturnType<Model["doStream"]>>["stream"] extends ReadableStream<infer P> ? P : never;
type Candidate = { name: string; model: Model; free?: boolean | undefined; rpm?: number | undefined; rpd?: number | undefined; maxInputTokens?: number | undefined; maxOutputTokens?: number | undefined; providerOptions?: Record<string, Record<string, string>> | undefined; quotaKey?: string | undefined };
/** Legitimate free tiers checked 2026-12-19 (provider docs/search). Caps stay below published limits.
 * Gemini Flash-Lite free ~15/min, 500/day (Flash ~5/min, 20/day); Groq gpt-oss-120b free ~10/min,
 * 100/day, 8k tokens/min, 200k/day (llama-3.3-70b left Groq free plan); OpenRouter :free/openrouter/free
 * 20/min, 50/day under $10 lifetime credits (1,000/day after); DeepSeek has no renewing free tier.
 * Cerebras is only a $5/30-day trial after a payment method, so it is not wired without an existing key.
 * Gemini Helium (gemini-helium, GA 2026-12-18) has free + paid tiers on the existing GEMINI_API_KEY;
 * free limits are unpublished, so caps stay conservative (4/min, 45/day per instance). Paid tier is
 * $1.50/1M input, $7.50/1M output incl. thinking, so thinking is pinned minimal (chat) / medium
 * (coding) instead of the costly high default. Free-tier data may improve Google products.
 * INTELLECT-4 free (prime-intellect/intellect-4:free, checked 2026-12-21): $0 coding model on the
 * existing OpenRouter key, same 20/min + 50/day free pool as openrouter/free (shared counter below).
 * Its free tier logs traces to train the next version, so it is wired ONLY as a coding/app-making
 * backup (general build prompts), never for chat/voice/vision or private/customer data. Text-only,
 * reasoning always on, single provider — fallback chain only, never the sole provider.
 * GLM Latest free (~z-ai/glm-latest:free, checked 2026-12-25): $0 rolling alias on the existing
 * OpenRouter key — mostly GLM 5.3, sometimes the newer flagship (no guarantee which serves a given
 * request), with the pinned z-ai/glm-5.3:free kept as the next fallback. Same shared 20/min +
 * 50/day free pool (no extra quota), so it is only a second coding door when INTELLECT-4 is
 * busy/limited. Coding-only, never chat/voice/vision, and no private/customer code on the free tier.
 * CLōD free backup (checked 2026-12-28, clod-backup.server.ts): 50 text req/200K tokens/day
 * shared account quota, 8K in/2K out, free models only; flag CLOD_ENABLED=true (default OFF),
 * caps 5/min + 40/day, text-only, placed after OpenRouter free router. No private data.
 * Z.ai direct free (checked 2027-01-02, zai-backup.server.ts): glm-4.7-flash/glm-4.5-flash text
 * + glm-4.6v-flash vision priced Free on docs.z.ai, same endpoint sells paid models so allow-list
 * only; flag ZAI_ENABLED=true (default OFF until account + synthetic test), caps 5/min + 40/day
 * shared, coding after OpenRouter GLM, vision backup after OpenRouter free. Card-free $0 account. */
export const AI_FREE_LIMITS = [
  { provider: "Gemini", model: "gemini-3.5-flash-lite", rpm: 15, rpd: 500, capRpm: 12, capRpd: 450 },
  { provider: "Groq", model: "openai/gpt-oss-120b", rpm: 10, rpd: 100, capRpm: 8, capRpd: 90, tpm: 8000, tpd: 200000 },
  { provider: "OpenRouter", model: "openrouter/free", rpm: 20, rpd: 50, capRpm: 15, capRpd: 45 },
  { provider: "OpenRouter", model: "prime-intellect/intellect-4:free", rpm: 20, rpd: 50, capRpm: 8, capRpd: 40 },
  { provider: "OpenRouter", model: "~z-ai/glm-latest:free", rpm: 20, rpd: 50, capRpm: 8, capRpd: 40 },
  { provider: "CLōD", model: "clod/gemma-4-31b-it", rpm: 50, rpd: 50, capRpm: 5, capRpd: 40 },
  { provider: "Z.ai", model: "glm-4.7-flash", rpm: 5, rpd: 40, capRpm: 5, capRpd: 40 },
] as const;
// Per-instance counters + cooldowns: serverless instances each count separately, so these are a
// safety brake, not a global quota ledger. Provider 429/402 still triggers failover + cooldown.
const usage = new Map<string, { minute: number; day: number; mCount: number; dCount: number; cooldownUntil: number }>();
export function _resetAiUsageForTests() { usage.clear(); }
function reserve(c: Candidate, estInput: number, maxOut?: number): boolean {
  if (c.maxInputTokens && estInput > c.maxInputTokens) return false;
  if (c.maxOutputTokens && maxOut && maxOut > c.maxOutputTokens) return false;
  const now = Date.now(); const minute = Math.floor(now / 60000); const day = Math.floor(now / 86400000);
  const key = c.quotaKey ?? `${c.name}:${c.model.modelId}`;
  const u = usage.get(key) ?? { minute, day, mCount: 0, dCount: 0, cooldownUntil: 0 };
  if (u.minute !== minute) { u.minute = minute; u.mCount = 0; }
  if (u.day !== day) { u.day = day; u.dCount = 0; }
  if (now < u.cooldownUntil) { usage.set(key, u); return false; }
  if ((c.rpm && u.mCount >= c.rpm) || (c.rpd && u.dCount >= c.rpd)) { usage.set(key, u); return false; }
  u.mCount++; u.dCount++; usage.set(key, u); return true;
}
function coolDown(c: Candidate, error: unknown) {
  const text = String((error as { status?: unknown; statusCode?: unknown; message?: unknown })?.status ?? (error as { statusCode?: unknown })?.statusCode ?? (error as Error)?.message ?? error);
  const ms = /\b402\b|insufficient|balance|quota/i.test(text) ? 3600000 : /\b429\b|rate.?limit|too many/i.test(text) ? 60000 : 0;
  if (!ms) return;
  const key = c.quotaKey ?? `${c.name}:${c.model.modelId}`; const u = usage.get(key);
  if (u) { u.cooldownUntil = Date.now() + ms; usage.set(key, u); }
}
function estimateInput(options: { prompt?: unknown }): number {
  try { return Math.ceil(JSON.stringify(options.prompt ?? "").length / 4); } catch { return 0; }
}
export type AITask = "chat" | "coding" | "voice";
const WAIT_MS = 30_000;
// A whole non-streamed answer (e.g. large JSON) may take minutes; streams are only bounded until first output.
const GENERATE_MS = 240_000;
export function isCodingRequest(text: string) {
  return /\b(code|coding|github|repo|repository|studio|html|css|javascript|typescript|bug|function|component)\b|(?:app|web ?site|page|button|project).*(?:build|create|make|edit|change|fix|bana|bna|badal|theek)|(?:build|create|make|edit|change|fix|bana|bna|badal|theek).*(?:app|web ?site|page|button|project)/i.test(text);
}

// Called only from authenticated server handlers; no keys are read at import time.
export function aiCandidates(vision = false, task: AITask = "chat", freeOnly = false): Candidate[] {
  // Free-first with existing keys only, paid models last. Chat: Gemini Flash-Lite → Groq gpt-oss →
  // OpenRouter free router → Gemini Helium (minimal thinking) → Gemini Flash → paid. Coding puts
  // Helium (medium thinking) first for app-making quality, then the same chain as fallback, with
  // INTELLECT-4 free as an extra coding-only backup before the generic OpenRouter free router.
  const gemini = { name: "Gemini", key: process.env["GEMINI_API_KEY"], baseURL: "https://generativelanguage.googleapis.com/v1beta/openai" };
  const groq = { name: "Groq", key: process.env["GROQ_API_KEY"], baseURL: "https://api.groq.com/openai/v1" };
  const openrouter = { name: "OpenRouter", key: process.env["OPENROUTER_API_KEY"], baseURL: "https://openrouter.ai/api/v1" };
  const deepseek = { name: "DeepSeek", key: process.env["DEEPSEEK_API_KEY"], baseURL: "https://api.deepseek.com/v1" };
  type Config = { name: string; key: string | undefined; baseURL: string; model: string; free?: boolean; rpm?: number; rpd?: number; maxInputTokens?: number; maxOutputTokens?: number; providerOptions?: Record<string, Record<string, string>>; quotaKey?: string; textOnly?: boolean };
  const helium: Config = { ...gemini, model: process.env["GEMINI_HELIUM_MODEL"] || "gemini-helium", free: true, rpm: 4, rpd: 45,
    providerOptions: { gemini: { reasoningEffort: task === "coding" ? "medium" : "minimal" } } };
  const flashLite: Config = { ...gemini, model: process.env["GEMINI_MODEL"] || "gemini-3.5-flash-lite", free: true, rpm: 12, rpd: 450 };
  const rest: Config[] = [
    { ...groq, model: process.env["GROQ_MODEL"] || "openai/gpt-oss-120b", free: true, rpm: 8, rpd: 90, maxInputTokens: 6000, maxOutputTokens: 4000 },
    { ...openrouter, model: process.env["OPENROUTER_FREE_MODEL"] || "openrouter/free", free: true, rpm: 15, rpd: 45, quotaKey: "OpenRouter:free-pool" },
    { ...gemini, model: "gemini-3.8-flash", free: true, rpm: 4, rpd: 18 },
    { ...openrouter, model: vision ? "google/gemini-3.5-flash-lite" : (process.env["OPENROUTER_MODEL"] || "openai/gpt-4o-mini") },
    { ...deepseek, model: "deepseek-chat" },
  ];
  // Coding/app-making gets Helium first (better code, medium thinking); chat keeps the cheapest
  // free chain first and uses Helium (minimal thinking) only after it, before tiny-quota Flash.
  // INTELLECT-4 free: coding-only (trace-logged free tier, text-only). Shares the OpenRouter free
  // daily pool counter with openrouter/free so together they stay under the 50/day free limit.
  // Rollback without a code change: set OPENROUTER_INTELLECT_MODEL=off in server secrets.
  const intellectModel = process.env["OPENROUTER_INTELLECT_MODEL"] ?? "prime-intellect/intellect-4:free";
  const intellect: Config[] = intellectModel && intellectModel !== "off"
    ? [{ ...openrouter, model: intellectModel, free: true, rpm: 8, rpd: 40, quotaKey: "OpenRouter:free-pool", textOnly: true }]
    : [];
  // GLM Latest free: second coding-only door after INTELLECT-4, before the generic free router.
  // The rolling ~z-ai/glm-latest:free alias goes first (mostly GLM 5.3, sometimes the newer
  // flagship), pinned z-ai/glm-5.3:free next as fallback. Same shared OpenRouter free-pool
  // counter, so INTELLECT-4 + GLM + router together stay under 50/day. Rollback without a code
  // change: set OPENROUTER_GLM_MODEL=z-ai/glm-5.3:free (pinned only) or =off in server secrets.
  const glmModel = process.env["OPENROUTER_GLM_MODEL"];
  const glmModels = glmModel === undefined ? ["~z-ai/glm-latest:free", "z-ai/glm-5.3:free"]
    : glmModel && glmModel !== "off" ? [glmModel] : [];
  const glm: Config[] = glmModels.map(model => ({ ...openrouter, model, free: true, rpm: 8, rpd: 40, quotaKey: "OpenRouter:free-pool", textOnly: true }));
  // CLōD free backup: flag OFF by default (CLOD_ENABLED=true enables, =off rolls back).
  const clod: Config[] = clodEnabled()
    ? [{ name: "CLōD", key: process.env["CLOD_API_KEY"], baseURL: CLOD_BASE, model: clodTextModel(),
        free: true, rpm: CLOD_CAPS.textRpm, rpd: CLOD_CAPS.textRpd, maxInputTokens: 6000, maxOutputTokens: 1500,
        quotaKey: "CLōD:free-pool", textOnly: true }]
    : [];
  // Z.ai direct free: flag OFF by default (ZAI_ENABLED=true enables, =off rolls back). Text is
  // textOnly so vision requests use the vision model instead; both share one capped counter.
  const zaiText: Config[] = zaiEnabled()
    ? [{ name: "Z.ai", key: process.env["ZAI_API_KEY"], baseURL: ZAI_BASE, model: zaiTextModel(),
        free: true, rpm: ZAI_CAPS.rpm, rpd: ZAI_CAPS.rpd, maxInputTokens: 24000, maxOutputTokens: 8000,
        quotaKey: "Z.ai:free-pool", textOnly: true }]
    : [];
  const zaiVision: Config[] = zaiEnabled() && vision
    ? [{ name: "Z.ai", key: process.env["ZAI_API_KEY"], baseURL: ZAI_BASE, model: zaiVisionModel(),
        free: true, rpm: ZAI_CAPS.rpm, rpd: ZAI_CAPS.rpd, maxInputTokens: 24000, maxOutputTokens: 8000,
        quotaKey: "Z.ai:free-pool" }]
    : [];
  const configs: Config[] = task === "coding"
    ? [helium, flashLite, rest[0]!, ...intellect, ...glm, ...zaiText, ...zaiVision, rest[1]!, ...clod, ...rest.slice(2)]
    : [flashLite, rest[0]!, rest[1]!, ...zaiVision, ...clod, ...zaiText, helium, ...rest.slice(2)];
  const seen = new Set<string>();
  return configs.flatMap(c => {
    // DeepSeek chat and Groq text models do not accept images; do not silently discard attachments.
    if (!c.key || (freeOnly && !c.free) || (vision && (c.name === "DeepSeek" || c.name === "Groq" || c.textOnly))) return [];
    const id = `${c.name}:${c.model}`; if (seen.has(id)) return []; seen.add(id);
    const provider = createOpenAICompatible({ name: c.name.toLowerCase(), baseURL: c.baseURL, apiKey: c.key });
    return [{ name: c.name, model: provider.chatModel(c.model), free: c.free, rpm: c.rpm, rpd: c.rpd,
      maxInputTokens: c.maxInputTokens, maxOutputTokens: c.maxOutputTokens, providerOptions: c.providerOptions, quotaKey: c.quotaKey }];
  });
}

/** Fail over at the model boundary, never replay already emitted text/tool calls. */
export function fallbackModel(candidates: Candidate[], waitMs = WAIT_MS, idleMs = 90_000, firstCapMs = 90_000): Model {
  const first = candidates[0];
  if (!first) throw new Error("AI abhi available nahi hai — thori dair baad dobara try karein.");
  let active = 0;
  const stopped = (signal?: AbortSignal) => { if (signal?.aborted) throw signal.reason ?? new Error("Request cancelled"); };
  const bounded = async <T>(work: PromiseLike<T>, signal: AbortSignal): Promise<T> => {
    signal.throwIfAborted();
    let listener: (() => void) | undefined;
    try { return await Promise.race([work, new Promise<never>((_, reject) => {
      listener = () => reject(signal.reason);
      signal.addEventListener("abort", listener, { once: true });
    })]); } finally { if (listener) signal.removeEventListener("abort", listener); }
  };
  const deadline = (parent?: AbortSignal, ms = waitMs) => parent ? AbortSignal.any([parent, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);
  // Aborts only while waiting for the first meaningful output; disarmed once streaming starts.
  const firstOutputDeadline = (parent?: AbortSignal) => {
    const ctl = new AbortController();
    let timer = setTimeout(() => ctl.abort(new Error("AI first-output timeout")), waitMs);
    // Absolute cap: reasoning/heartbeat parts may slide the wait, never forever (15-min hang).
    const cap = setTimeout(() => ctl.abort(new Error("AI first-output timeout")), Math.max(waitMs, firstCapMs));
    // Any arriving part (e.g. reasoning while a big build is planned) proves the provider is
    // alive, so the deadline slides instead of killing a thinking model mid-plan.
    const poke = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(new Error("AI first-output timeout")), waitMs); };
    return { signal: parent ? AbortSignal.any([parent, ctl.signal]) : ctl.signal, disarm: () => { clearTimeout(timer); clearTimeout(cap); }, poke };
  };
  return {
    specificationVersion: first.model.specificationVersion,
    provider: "noquit-fallback",
    modelId: candidates.map(c => c.name.toLowerCase()).join("-"),
    supportedUrls: first.model.supportedUrls,
    async doGenerate(options) {
      for (let i = active; i < candidates.length; i++) {
        stopped(options.abortSignal);
        const candidate = candidates[i];
        if (!candidate || !reserve(candidate, estimateInput(options), options.maxOutputTokens)) continue;
        try {
          const signal = deadline(options.abortSignal, Math.max(waitMs, GENERATE_MS));
          const result = await bounded(candidate.model.doGenerate({ ...options, abortSignal: signal, providerOptions: { ...options.providerOptions, ...candidate.providerOptions } }), signal);
          if (!result.content.some(p => p.type === "tool-call" || (p.type === "text" && p.text.trim()))) throw new Error("Empty AI response");
          active = i;
          return result;
        } catch (error) {
          coolDown(candidate, error);
          stopped(options.abortSignal);
          console.warn(`[AI] ${candidate.name} unavailable; trying next provider`);
        }
      }
      throw new Error("AI abhi jawab nahi de raha — thori dair baad dobara try karein.");
    },
    async doStream(options) {
      for (let i = active; i < candidates.length; i++) {
        stopped(options.abortSignal);
        const candidate = candidates[i];
        if (!candidate || !reserve(candidate, estimateInput(options), options.maxOutputTokens)) continue;
        let reader: ReadableStreamDefaultReader<StreamPart> | undefined;
        try {
          const { signal, disarm, poke } = firstOutputDeadline(options.abortSignal);
          const result = await bounded(candidate.model.doStream({ ...options, abortSignal: signal, providerOptions: { ...options.providerOptions, ...candidate.providerOptions } }), signal);
          reader = result.stream.getReader();
          const held: StreamPart[] = [];
          let meaningful = false;
          while (!meaningful) {
            const next = await bounded(reader.read(), signal);
            if (next.done) throw new Error("Empty AI stream");
            if (next.value.type === "error") throw new Error("AI stream error");
            held.push(next.value); poke();
            meaningful = next.value.type === "tool-call" || next.value.type === "tool-input-delta" || (next.value.type === "text-delta" && !!next.value.delta);
            if (next.value.type === "finish" && !meaningful) throw new Error("Empty AI stream");
          }
          disarm();
          active = i;
          const source = reader;
          let lastProgress = Date.now();
          const progress = (part: StreamPart) => part.type === "tool-call" || part.type === "tool-input-delta" || (part.type === "text-delta" && !!part.delta);
          return { ...result, stream: new ReadableStream({
            start(controller) { held.forEach(part => controller.enqueue(part)); },
            async pull(controller) {
              // A provider that stalls mid-build must fail loudly so Chat auto-resumes from the
              // saved parts, instead of leaving the user staring at a frozen build forever.
              let timer: ReturnType<typeof setTimeout> | undefined;
              try {
                const remaining = idleMs - (Date.now() - lastProgress);
                if (remaining <= 0) throw new Error("AI stream stalled");
                const next = await Promise.race([source.read(), new Promise<never>((_, reject) => {
                  timer = setTimeout(() => reject(new Error("AI stream stalled")), remaining);
                })]);
                if (next.done) controller.close();
                else { if (progress(next.value)) lastProgress = Date.now(); controller.enqueue(next.value); }
              } catch (error) { controller.error(error); await source.cancel().catch(() => {}); }
              finally { clearTimeout(timer); }
            },
            cancel(reason) { return source.cancel(reason); },
          }) };
        } catch (error) {
          coolDown(candidate, error);
          await reader?.cancel().catch(() => {});
          stopped(options.abortSignal);
          console.warn(`[AI] ${candidate.name} stream unavailable; trying next provider`);
        }
      }
      throw new Error("AI abhi jawab nahi de raha — thori dair baad dobara try karein.");
    },
  };
}

export function createAIModel(vision = false, task: AITask = "chat", freeOnly = false) { return fallbackModel(aiCandidates(vision, task, freeOnly)); }
export function createChatModel(coding = false, vision = false, freeOnly = false) { return createAIModel(vision, coding ? "coding" : "chat", freeOnly); }
export async function aiText(system: string, input: string | ModelMessage[], signal?: AbortSignal, task: AITask = "chat") {
  const result = await generateText({ model: createAIModel(false, task), system,
    ...(typeof input === "string" ? { prompt: input } : { messages: input }), ...(signal ? { abortSignal: signal } : {}), maxRetries: 0 });
  return result.text;
}