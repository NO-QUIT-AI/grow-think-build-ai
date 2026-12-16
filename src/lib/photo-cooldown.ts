/** One free photo per user every 45 seconds (owner rule, 2026-12-16). */
export const PHOTO_COOLDOWN_SECONDS = 45;

/** Seconds the user must still wait; 0 means a new photo may start now. */
export function photoWaitSeconds(lastStartedAtMs: number | null, nowMs: number): number {
  if (lastStartedAtMs === null || !Number.isFinite(lastStartedAtMs)) return 0;
  const elapsed = nowMs - lastStartedAtMs;
  if (elapsed >= PHOTO_COOLDOWN_SECONDS * 1000) return 0;
  return Math.max(1, Math.ceil((PHOTO_COOLDOWN_SECONDS * 1000 - elapsed) / 1000));
}

export function photoWaitMessage(waitSeconds: number): string {
  return `Photo queue: ek user ko har ${PHOTO_COOLDOWN_SECONDS} second mein ek photo milti hai. ${waitSeconds} second wait karke dobara photo maangein.`;
}
