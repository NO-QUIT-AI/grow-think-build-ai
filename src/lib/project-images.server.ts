import { fetchPollinationsImage } from "@/lib/pollinations.server";
import { IMAGE_RACE_FREE_FALLBACK_MS, IMAGE_RACE_OUR_API_MS, staggeredImageRace } from "@/lib/image-race";
import type { ProjectImageSlot } from "@/lib/project-images";

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function toDataUrl(bytes: ArrayBuffer, type: string) {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 0x8000) binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(binary)}`;
}

async function store(userId: string, bytes: ArrayBuffer, type: string) {
  try {
    const { r2 } = await import("@/lib/r2.server");
    const { client, base, publicUrl } = r2();
    if (publicUrl) {
      const ext = type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      const key = `builds/${userId}/assets/${crypto.randomUUID()}.${ext}`;
      const put = await client.fetch(`${base}/${key}`, { method: "PUT", body: bytes, headers: { "content-type": type } });
      if (put.ok) return `${publicUrl}/${key}`;
      console.error("[project-images] R2 put failed", put.status);
    }
  } catch (e) { console.error("[project-images] R2 store failed", e); }
  // Never return a raw Pollinations URL: without the server key it 400s in
  // the browser. Inline the real bytes instead so the image always shows.
  return toDataUrl(bytes, type);
}

async function imageBytes(res: Response): Promise<{ bytes: ArrayBuffer; type: string }> {
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
    throw new Error(`Image provider: ${res.status}`);
  }
  const type = res.headers.get("content-type")!.split(";")[0] ?? "image/jpeg";
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength < 5_000) throw new Error("Image too small");
  return { bytes, type };
}

/**
 * One project image, free route only, staggered race (owner rule 2026-12-27):
 * Pollinations flux at t=0, our API (Pollinations turbo) joins at 25s, free
 * HuggingFace fallback joins at 47s; first image wins, losers aborted, hard
 * cap 90s. Waits out the 45-second free-photo cooldown instead of failing,
 * reporting progress while waiting so the chat watchdog sees the flow alive.
 */
export async function* generateProjectImage(
  userId: string,
  slot: ProjectImageSlot,
): AsyncGenerator<{ waitSeconds: number }, { url: string; provider: string } | null> {
  const { claimPhotoSlot } = await import("@/lib/photo-cooldown.server");
  for (;;) {
    const claim = await claimPhotoSlot(userId, "project_image");
    if (claim.ok) break;
    yield { waitSeconds: claim.waitSeconds };
    await sleep(Math.min(claim.waitSeconds, 10) * 1000);
  }
  const width = slot.wide ? 1024 : 768;
  const height = slot.wide ? 640 : 768;
  const seed = Math.floor(Math.random() * 1e9);
  const pollinations = (model: "flux" | "turbo") => async (signal: AbortSignal) =>
    imageBytes(await fetchPollinationsImage({ prompt: slot.prompt, model, width, height, seed, signal }));
  const winner = await staggeredImageRace([
    { provider: "pollinations-flux", delayMs: 0, run: pollinations("flux") },
    { provider: "pollinations-turbo", delayMs: IMAGE_RACE_OUR_API_MS, run: pollinations("turbo") },
    {
      provider: "huggingface",
      delayMs: IMAGE_RACE_FREE_FALLBACK_MS,
      run: async (signal) => {
        const { huggingFaceImage } = await import("@/lib/free-image.server");
        return imageBytes(await huggingFaceImage(slot.prompt, signal));
      },
    },
  ]);
  if (!winner) return null; // caller uses gradient fallback
  const url = await store(userId, winner.value.bytes, winner.value.type);
  return { url, provider: winner.provider };
}
