/** Large builds are written over several tool calls because each AI reply has an output cap. */
export const BUILD_CHUNK_CHARS = 12_000;

export type ChunkResult =
  | { complete: true; content: string }
  | { complete: false; received: number; totalChars: number; nextPart: number }
  | { complete: false; error: string };

/** Request-scoped buffer: joins parts 1..n in order and returns the whole file on the done part. */
export function createChunkAssembler(maxChars: number) {
  const buffers = new Map<string, string[]>();
  return {
    pending: () => [...buffers.keys()],
    add(key: string, chunk: string, part = 1, done = true): ChunkResult {
      if (part === 1) buffers.delete(key);
      const parts = buffers.get(key) ?? [];
      if (part !== parts.length + 1) {
        return { complete: false, error: `Expected part ${parts.length + 1}, got part ${part}. Resend part ${parts.length + 1} continuing from where part ${parts.length} ended.` };
      }
      const total = parts.reduce((n, p) => n + p.length, 0) + chunk.length;
      if (total > maxChars) {
        buffers.delete(key);
        return { complete: false, error: `File would exceed ${maxChars} characters. Restart from part 1 with more compact code.` };
      }
      parts.push(chunk);
      if (!done) {
        buffers.set(key, parts);
        return { complete: false, received: part, totalChars: total, nextPart: part + 1 };
      }
      buffers.delete(key);
      return { complete: true, content: parts.join("") };
    },
  };
}

/** Live code view: a later part continues the code of the earlier parts instead of replacing it. */
export function appendStreamedCode(previous: string, input: Record<string, unknown>, code: string): string {
  const part = typeof input["part"] === "number" ? input["part"] : 1;
  return part > 1 ? previous + code : code;
}
