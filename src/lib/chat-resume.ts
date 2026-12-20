import type { UIMessage } from "ai";

/** How many times Chat reconnects by itself before it shows the error and waits for the user. */
export const MAX_AUTO_RESUMES = 5;
export const RESUME_TEXT = "continue";

// Retrying cannot fix these: the user has to act (sign in, add balance, change the request).
const NEEDS_USER = /unauthori[sz]ed|\b40[0-49]\b|payment required|insufficient balance|out of balance|quota|credits|attach at most|save your studio draft|studio file not found|android v1|messages are required|conversation could not be saved/i;

/** A dropped connection or a stopped AI stream is retried; anything the user must fix is not. */
export function canAutoResume(errorMessage: string | undefined, attempts: number): boolean {
  if (attempts >= MAX_AUTO_RESUMES) return false;
  return !NEEDS_USER.test(errorMessage ?? "");
}

/** Wait longer after each failed attempt: 1.5 s, 3 s, 6 s, 15 s, 30 s. The last waits outlast
 * a per-minute provider rate-limit window, which a big multi-part build can exhaust mid-file. */
export function resumeDelayMs(attempts: number): number {
  return [1_500, 3_000, 6_000, 15_000, 30_000][Math.min(Math.max(0, attempts), 4)]!;
}

/** The hidden "continue" that Chat sends by itself after a dropped connection. */
export function isAutoResume(message: UIMessage): boolean {
  return message.role === "user" && (message.metadata as { auto?: boolean } | undefined)?.auto === true;
}

/** Every assistant part since the user's last real message, so progress survives a reconnect. */
export function taskParts(messages: UIMessage[]): UIMessage["parts"] {
  const start = messages.findLastIndex(m => m.role === "user" && !isAutoResume(m));
  return messages.slice(start + 1).filter(m => m.role === "assistant").flatMap(m => m.parts);
}

/** Client watchdog: no visible progress this long while busy = stuck, stop and auto-resume. */
export const WATCHDOG_MS = 100_000;
export function shouldWatchdogResume(busy: boolean, lastProgressAt: number, now: number, attempts: number): boolean {
  return busy && attempts < MAX_AUTO_RESUMES && now - lastProgressAt >= WATCHDOG_MS;
}
