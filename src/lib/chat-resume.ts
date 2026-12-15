import type { UIMessage } from "ai";

/** How many times Chat reconnects by itself before it shows the error and waits for the user. */
export const MAX_AUTO_RESUMES = 3;
export const RESUME_TEXT = "continue";

// Retrying cannot fix these: the user has to act (sign in, add balance, change the request).
const NEEDS_USER = /unauthori[sz]ed|\b40[0-49]\b|payment required|insufficient balance|out of balance|quota|credits|attach at most|save your studio draft|studio file not found|android v1|messages are required|conversation could not be saved/i;

/** A dropped connection or a stopped AI stream is retried; anything the user must fix is not. */
export function canAutoResume(errorMessage: string | undefined, attempts: number): boolean {
  if (attempts >= MAX_AUTO_RESUMES) return false;
  return !NEEDS_USER.test(errorMessage ?? "");
}

/** Wait a little longer after each failed attempt: 1.5 s, 3 s, 6 s. */
export function resumeDelayMs(attempts: number): number {
  return 1_500 * 2 ** Math.max(0, attempts);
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
