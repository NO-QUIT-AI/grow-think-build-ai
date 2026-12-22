import { fetchPollinationsImage } from "@/lib/pollinations.server";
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

/**
 * One project image, free route only: Pollinations flux -> turbo -> Hugging Face.
 * Waits out the 45-second free-photo cooldown instead of failing, reporting
 * progress while waiting so the chat watchdog sees the flow is alive.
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
  for (const model of ["flux", "turbo"] as const) {
    try {
      const res = await fetchPollinationsImage({ prompt: slot.prompt, model, width, height, seed, signal: AbortSignal.timeout(60_000) });
      if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) continue;
      const type = res.headers.get("content-type")!.split(";")[0] ?? "image/jpeg";
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength < 5_000) continue;
      const url = await store(userId, bytes, type);
      return { url, provider: `pollinations-${model}` };
    } catch { /* try next free provider */ }
  }
  try {
    const { serverImage } = await import("@/lib/free-image.server");
    const res = await serverImage(slot.prompt);
    if (res.ok && res.headers.get("content-type")?.startsWith("image/")) {
      const type = res.headers.get("content-type")!.split(";")[0] ?? "image/jpeg";
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength >= 5_000) return { url: await store(userId, bytes, type), provider: "huggingface" };
    }
  } catch { /* caller uses gradient fallback */ }
  return null;
}
