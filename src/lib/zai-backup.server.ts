/** Z.ai direct free backup (checked 2027-01-02, official pricing docs.z.ai): GLM-4.7-Flash and
 * GLM-4.5-Flash (text) and GLM-4.6V-Flash (vision) are priced Free for input/cached/output;
 * every other model on the same endpoint is paid, so the allow-list below is the $0 guard —
 * a paid model name from env is refused, never called. Account must stay card-free with $0
 * balance (earning-first rule) so even a mistake cannot bill. Key server-only (ZAI_API_KEY,
 * never frontend). Flag OFF by default: ZAI_ENABLED=true enables after Imran's account + Muse's
 * synthetic self-test (text, Roman Urdu, synthetic screenshot vision, 429 behaviour, console
 * limit + data terms confirmed); ZAI_ENABLED=off rolls back without a code change. Until terms
 * are confirmed: synthetic/non-private prompts only. Rate limit is not published (dynamic
 * concurrency), so caps stay small (5/min, 40/day per instance, shared counter in
 * ai-provider.server); provider 429/402 fails over + cools down, never bills. This is one more
 * free door beside the existing ones — nothing is removed (owner rule 2027-01-01). */
export const ZAI_BASE = "https://api.z.ai/api/paas/v4";
export const ZAI_FREE_TEXT_MODELS = ["glm-4.7-flash", "glm-4.5-flash"] as const;
export const ZAI_FREE_VISION_MODEL = "glm-4.6v-flash";
export const ZAI_CAPS = { rpm: 5, rpd: 40 } as const;

export function zaiEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env["ZAI_ENABLED"] === "true" && !!env["ZAI_API_KEY"];
}
export function zaiTextModel(env: Record<string, string | undefined> = process.env): string {
  const m = env["ZAI_TEXT_MODEL"];
  return m && (ZAI_FREE_TEXT_MODELS as readonly string[]).includes(m) ? m : ZAI_FREE_TEXT_MODELS[0];
}
export function zaiVisionModel(env: Record<string, string | undefined> = process.env): string {
  return env["ZAI_VISION_MODEL"] === ZAI_FREE_VISION_MODEL ? ZAI_FREE_VISION_MODEL : ZAI_FREE_VISION_MODEL;
}
