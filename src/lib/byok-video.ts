export type ByokProvider = "fal" | "replicate" | "runway";
export const BYOK_STORAGE = "nqai.byok.keys";

export const PROVIDERS: Record<ByokProvider, { name: string; getKey: string; browserReady: boolean; note: string }> = {
  fal: { name: "Fal.ai", getKey: "https://fal.ai/dashboard/keys", browserReady: true, note: "Best / Recommended — seedha aap ke browser se chalta hai." },
  replicate: { name: "Replicate", getKey: "https://replicate.com/account/api-tokens", browserReady: false, note: "Replicate browser se direct call allow nahi karta, is liye key server pe bheje baghair abhi generation nahi ho sakti." },
  runway: { name: "Runway", getKey: "https://dev.runwayml.com/", browserReady: false, note: "Runway browser se direct call allow nahi karta, is liye key server pe bheje baghair abhi generation nahi ho sakti." },
};

export type ByokKeys = Partial<Record<ByokProvider, string>>;

/** Hard cap so one tap can never submit an unbounded number of paid scenes. */
export const MAX_BYOK_SCENES = 60;
export const BYOK_JOBS_STORAGE = "nqai.byok.jobs";

/**
 * Keys live in sessionStorage only (this tab session; gone when the tab/app
 * session ends), never in plain persistent localStorage and never on our
 * server. Legacy localStorage keys are migrated into the session and the
 * persistent copy is deleted on first load.
 */
export function loadKeys(): ByokKeys {
  try {
    const session = sessionStorage.getItem(BYOK_STORAGE);
    if (session) return JSON.parse(session) as ByokKeys;
    const legacy = localStorage.getItem(BYOK_STORAGE);
    if (legacy) {
      localStorage.removeItem(BYOK_STORAGE);
      const keys = JSON.parse(legacy) as ByokKeys;
      sessionStorage.setItem(BYOK_STORAGE, JSON.stringify(keys));
      return keys;
    }
  } catch { /* storage unavailable: treat as no key */ }
  return {};
}
export function saveKeys(keys: ByokKeys) {
  try { sessionStorage.setItem(BYOK_STORAGE, JSON.stringify(keys)); } catch { /* ignore */ }
  try { localStorage.removeItem(BYOK_STORAGE); } catch { /* ignore */ }
}
export function clearKeys() {
  try { sessionStorage.removeItem(BYOK_STORAGE); sessionStorage.removeItem(BYOK_JOBS_STORAGE); } catch { /* ignore */ }
  try { localStorage.removeItem(BYOK_STORAGE); } catch { /* ignore */ }
}

/** Scenes that would still be submitted (and charged) on the next Generate. */
export function pendingSceneCount(scenes: { status: string }[]): number {
  return scenes.filter(s => s.status !== "done").length;
}
export function sceneCapError(totalScenes: number): string | null {
  return totalScenes > MAX_BYOK_SCENES
    ? `Ek dafa mein zyada se zyada ${MAX_BYOK_SCENES} scenes (kharcha control ke liye). Script chhota karein ya hisso mein banayein.`
    : null;
}

/** Never let a provider error echo the user's key back into UI/logs. */
export function redactKey(text: string, key: string): string {
  return key ? text.split(key).join("[key hidden]") : text;
}

/** Only send the Authorization header to Fal's own https hosts. */
export function isFalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && (u.hostname === "fal.run" || u.hostname.endsWith(".fal.run"));
  } catch { return false; }
}

export type FalJob = { status_url: string; response_url: string; url?: string };

/** Stable id for one scene+model so a retry/refresh resumes instead of re-charging. */
export function jobId(model: string, text: string): string {
  let h = 5381;
  const src = `${model}\n${text}`;
  for (let i = 0; i < src.length; i++) h = ((h << 5) + h + src.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
export function loadJobs(): Record<string, FalJob> {
  try { return JSON.parse(sessionStorage.getItem(BYOK_JOBS_STORAGE) || "{}") as Record<string, FalJob>; } catch { return {}; }
}
export function saveJob(id: string, job: FalJob) {
  try {
    const jobs = loadJobs();
    jobs[id] = job;
    const entries = Object.entries(jobs).slice(-MAX_BYOK_SCENES);
    sessionStorage.setItem(BYOK_JOBS_STORAGE, JSON.stringify(Object.fromEntries(entries)));
  } catch { /* resume is best-effort */ }
}

/** Split a long script into scenes of roughly 5–10 seconds (~2.5 spoken words/sec). */
export function splitScript(script: string, maxWords = 22): string[] {
  const sentences = script.replace(/\s+/g, " ").trim().split(/(?<=[.!?।؟])\s+/).filter(Boolean);
  const scenes: string[] = [];
  let cur: string[] = [];
  const push = () => { if (cur.length) scenes.push(cur.join(" ")); cur = []; };
  for (const s of sentences) {
    const words = s.split(" ");
    if (words.length > maxWords) { push(); for (let i = 0; i < words.length; i += maxWords) scenes.push(words.slice(i, i + maxWords).join(" ")); continue; }
    if (cur.length + words.length > maxWords) push();
    cur.push(...words);
  }
  push();
  return scenes;
}

/** Scenes needed for a target length when each clip is ~sceneSeconds long. */
export function scenesForMinutes(minutes: number, sceneSeconds = 5) { return Math.ceil((minutes * 60) / sceneSeconds); }

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((res, rej) => {
  const t = setTimeout(res, ms); signal.addEventListener("abort", () => { clearTimeout(t); rej(new Error("Cancel ho gaya")); }, { once: true });
});

/** Generates one clip on Fal.ai directly from the browser with the user's own key. Returns a video URL. */
export async function falGenerate(key: string, model: string, prompt: string, signal: AbortSignal, opts?: { resume?: FalJob | undefined; onJob?: (job: FalJob) => void }): Promise<string> {
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };
  let job = opts?.resume;
  if (!job) {
    const res = await fetch(`https://queue.fal.run/${model}`, { method: "POST", headers, body: JSON.stringify({ prompt }), signal });
    if (!res.ok) throw new Error(redactKey(`Fal.ai [${res.status}]: ${(await res.text()).slice(0, 200)}`, key));
    job = await res.json() as FalJob;
    // Persist before polling: if the user cancels/refreshes, a retry resumes
    // this already-submitted (already charged) job instead of paying again.
    opts?.onJob?.(job);
  }
  if (!isFalUrl(job.status_url) || !isFalUrl(job.response_url)) throw new Error("Fal.ai ne ghair-mutawaqqa address diya — key nahi bheji gayi.");
  for (let i = 0; i < 200; i++) {
    await sleep(i < 5 ? 3000 : 6000, signal);
    const st = await fetch(job.status_url, { headers, signal }).then(r => r.json()) as { status: string };
    if (st.status === "COMPLETED") break;
    if (st.status === "FAILED" || st.status === "ERROR") throw new Error("Fal.ai scene fail ho gaya");
  }
  const out = await fetch(job.response_url, { headers, signal });
  if (!out.ok) throw new Error(redactKey(`Fal.ai result [${out.status}]: ${(await out.text()).slice(0, 200)}`, key));
  const data = await out.json() as { video?: { url?: string } };
  if (!data.video?.url) throw new Error("Fal.ai ne video URL nahi diya");
  return data.video.url;
}

/** Joins clips into one MP4 using in-browser ffmpeg. */
export async function mergeClips(blobs: Blob[], onProgress: (label: string) => void): Promise<Blob> {
  const { FFmpeg } = await import("@ffmpeg/ffmpeg");
  const { toBlobURL } = await import("@ffmpeg/util");
  const wasmAsset = (await import("@/assets/auto-video-core.wasm.asset.json")).default;
  const ff = new FFmpeg();
  onProgress("Editor load ho raha hai…");
  await ff.load({ coreURL: await toBlobURL("/auto-video/ffmpeg/ffmpeg-core.js", "text/javascript"), wasmURL: await toBlobURL(wasmAsset.url, "application/wasm") });
  try {
    for (let i = 0; i < blobs.length; i++) {
      onProgress(`Scene ${i + 1}/${blobs.length} tayyar ho raha hai…`);
      await ff.writeFile(`in${i}.mp4`, new Uint8Array(await blobs[i]!.arrayBuffer()));
      const code = await ff.exec(["-y", "-i", `in${i}.mp4`, "-vf", "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1,format=yuv420p", "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", `s${i}.mp4`]);
      if (code !== 0) throw new Error(`Scene ${i + 1} convert fail`);
      await ff.deleteFile(`in${i}.mp4`);
    }
    onProgress("Saare scenes jod rahe hain…");
    await ff.writeFile("list.txt", blobs.map((_, i) => `file 's${i}.mp4'`).join("\n"));
    if (await ff.exec(["-y", "-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "-movflags", "+faststart", "movie.mp4"]) !== 0) throw new Error("Merge fail");
    const data = await ff.readFile("movie.mp4");
    if (typeof data === "string") throw new Error("Merge fail");
    return new Blob([new Uint8Array(data)], { type: "video/mp4" });
  } finally { ff.terminate(); }
}
