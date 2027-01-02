/** Per-user daily AI caps (Item 3, 2026-12-21): abuse brake, not a paywall. */
export const AI_DAILY_CAPS = {
  ai_scout: 10,
  ai_cv_polish: 20,
  ai_studio: 30,
  ai_website: 20,
  ai_chat: 200,
  ai_boss_message: 30,
  ai_learn_from_ai: 20,
  ai_urdu_sunao: 30,
  ai_noquit_api: 20,
} as const;
export type AiCapKind = keyof typeof AI_DAILY_CAPS;
export const AI_CAP_MESSAGE =
  "Aaj ki free limit khatam ho gayi hai — kal dobara try karein. (Daily free limit reached, try again tomorrow.)";
/** UTC day start ISO for counting today's usage rows. */
export function utcDayStartIso(nowMs: number): string {
  const d = new Date(nowMs);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
}
export function capReached(countToday: number, kind: AiCapKind): boolean {
  return countToday >= AI_DAILY_CAPS[kind];
}
