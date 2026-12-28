/** CLōD free backup (checked 2026-12-28): one server-side key (CLOD_API_KEY, never frontend),
 * free tier 50 text req/200K tokens/day (8K in/2K out per req), 5 images/day, 3 videos/day,
 * no card; free requests are never charged, limit returns an error. Quota is SHARED across the
 * whole account, so caps stay below it and this is a backup/promo route only, never the main
 * door for all users. Flag OFF by default: set CLOD_ENABLED=true in server secrets to enable,
 * CLOD_ENABLED=off (or remove) rolls back without a code change. ZDR on + media retention 1h
 * were set on the account; still synthetic/non-private prompts only until live test proves it.
 * Counters are per server instance (safety brake, not a global ledger); provider limit errors
 * fail over / throw, never bill. */
export const CLOD_BASE = "https://api.clod.io/v1";
export const CLOD_FREE_TEXT_MODELS = ["clod/gemma-4-31b-it", "clod/qwen3p5-9b", "clod/trinity-mini"] as const;
export const CLOD_CAPS = { textRpm: 5, textRpd: 40, imagePerDay: 4, videoPerDay: 2 } as const;

export function clodEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env["CLOD_ENABLED"] === "true" && !!env["CLOD_API_KEY"];
}
export function clodTextModel(env: Record<string, string | undefined> = process.env): string {
  const m = env["CLOD_TEXT_MODEL"];
  return m && (CLOD_FREE_TEXT_MODELS as readonly string[]).includes(m) ? m : CLOD_FREE_TEXT_MODELS[0];
}

const daily = new Map<string, { day: number; count: number }>();
export function _resetClodUsageForTests() { daily.clear(); }
function reserveDaily(kind: "image" | "video", cap: number): boolean {
  const day = Math.floor(Date.now() / 86400000);
  const u = daily.get(kind) ?? { day, count: 0 };
  if (u.day !== day) { u.day = day; u.count = 0; }
  if (u.count >= cap) { daily.set(kind, u); return false; }
  u.count++; daily.set(kind, u); return true;
}

async function clodFetch(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  if (!clodEnabled()) throw new Error("CLōD backup is off");
  const r = await fetch(`${CLOD_BASE}${path}`, {
    method: "POST", signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env["CLOD_API_KEY"]}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`CLōD ${path}: ${r.status}`); // status only, never key/body echo
  return r;
}

/** One free image (capped 4/day per instance, under the shared 5/day). Throws when off/capped. */
export async function clodImage(prompt: string, signal?: AbortSignal): Promise<{ url?: string; b64?: string }> {
  if (!reserveDaily("image", CLOD_CAPS.imagePerDay)) throw new Error("CLōD image daily cap reached");
  const r = await clodFetch("/images/generations", {
    model: process.env["CLOD_IMAGE_MODEL"] || "clod/flux-1-schnell",
    prompt: prompt.slice(0, 1000), n: 1, size: "1024x1024",
  }, signal);
  const j = (await r.json()) as { data?: Array<{ url?: string; b64_json?: string }> };
  const d = j.data?.[0];
  if (!d?.url && !d?.b64_json) throw new Error("CLōD image: empty response");
  return { url: d.url, b64: d.b64_json };
}

/** Start one free short video (capped 2/day per instance, under shared 3/day); poll by id. */
export async function clodVideoStart(prompt: string, signal?: AbortSignal): Promise<string> {
  if (!reserveDaily("video", CLOD_CAPS.videoPerDay)) throw new Error("CLōD video daily cap reached");
  const r = await clodFetch("/videos", {
    model: process.env["CLOD_VIDEO_MODEL"] || "clod/minimax-h3-lite",
    prompt: prompt.slice(0, 1000), seconds: 5,
  }, signal);
  const j = (await r.json()) as { id?: string };
  if (!j.id) throw new Error("CLōD video: empty response");
  return j.id;
}
export async function clodVideoStatus(id: string, signal?: AbortSignal): Promise<{ status: string }> {
  if (!clodEnabled()) throw new Error("CLōD backup is off");
  const r = await fetch(`${CLOD_BASE}/videos/${encodeURIComponent(id)}`, {
    signal, headers: { authorization: `Bearer ${process.env["CLOD_API_KEY"]}` },
  });
  if (!r.ok) throw new Error(`CLōD video status: ${r.status}`);
  const j = (await r.json()) as { status?: string };
  return { status: j.status ?? "unknown" };
}
