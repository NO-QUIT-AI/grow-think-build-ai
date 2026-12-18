export type StudioContext = { memoryId: string; code: string };

export function editedCode(text: string) {
  const trimmed = text.trim();
  // Model kabhi fence ke aas-paas explanation bhi de deta hai — sirf code rakho.
  const fenced = trimmed.match(/```[^\n]*\n([\s\S]*?)\n```/);
  return (fenced?.[1] ?? trimmed).trim();
}

export const STUDIO_CODE_MAX = 300_000;
/** Khaali/tiny code save karne se live site wipe ho jati thi — pehle roko. */
export function validateStudioCode(code: string): string | null {
  if (code.trim().length < 30) return "Code is empty — nothing was saved.";
  if (code.length > STUDIO_CODE_MAX) return "File is too large for Studio (300 KB max).";
  return null;
}

/** History blueprint mein rehti hai; bari files se row phool jati thi. */
export function capHistory(history: string[], maxEntries = 10, maxChars = 1_500_000): string[] {
  const out = history.slice(-maxEntries);
  while (out.length > 1 && out.reduce((n, v) => n + v.length, 0) > maxChars) out.shift();
  return out;
}

export function assertEditBase(current: string, expected: string) {
  if (current !== expected) throw new Error("File changed. Reload the latest code before applying this edit.");
}

/** Split native Claude SSE incrementally, including frames divided across reads. */
export function claudeFrames(buffer: string) {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const parts = normalized.split("\n\n");
  const rest = parts.pop() ?? "";
  const events: { type: string; delta?: { type?: string; text?: string; stop_reason?: string }; error?: { message?: string } }[] = [];
  for (const frame of parts) {
    const data = frame.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
    if (data && data !== "[DONE]") { try { events.push(JSON.parse(data)); } catch { /* ek kharab frame poora edit na giraye */ } }
  }
  return { events, rest };
}