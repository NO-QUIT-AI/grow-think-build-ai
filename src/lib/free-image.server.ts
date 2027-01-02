import { fetchPollinationsImage } from "@/lib/pollinations.server";
import { IMAGE_RACE_CLOUDFLARE_MS, IMAGE_RACE_FREE_FALLBACK_MS, IMAGE_RACE_OUR_API_MS, staggeredImageRace } from "@/lib/image-race";

/** Prompt enhancement uses the same direct text-provider fallback. */
export async function enhanceImagePrompt(prompt: string) {
  try {
    const { aiText } = await import("./ai-provider.server");
    return (await aiText("Convert the user's idea into ONE detailed English image prompt, max 60 words. Reply with the prompt only.", prompt)).trim().slice(0, 500);
  } catch { return `${prompt}, ultra realistic, 4k, cinematic lighting, sharp focus`; }
}

export function pollinationsUrl(prompt: string, model: "flux" | "turbo" = "flux", seed = Math.floor(Math.random() * 1e9)) {
  const extra = model === "flux" ? "&enhance=true" : "";
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&model=${model}&nologo=true${extra}&seed=${seed}`;
}

/** Client tries these in order (each user's own IP limit). Last one is our server proxy. */
export async function generateImageFree(prompt: string) {
  // The chat model supplies an English painting prompt; no paid enhancement call.
  const enhanced = prompt.trim().slice(0, 1000);
  const urls = [
    pollinationsUrl(enhanced, "flux"),
    pollinationsUrl(enhanced, "turbo"),
  ];
  return { prompt: enhanced, url: urls[0], urls, provider: "huggingface-space" };
}

/** Free HuggingFace FLUX.1-schnell image; throws unless a real image returns. */
export async function huggingFaceImage(prompt: string, signal?: AbortSignal): Promise<Response> {
  const hf = process.env["HUGGINGFACE_API_KEY"];
  const headers: Record<string, string> = { "content-type": "application/json", accept: "image/png" };
  if (hf) headers["authorization"] = `Bearer ${hf}`;
  // api-inference.huggingface.co is retired; router is the current free endpoint.
  const r = await fetch("https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell", {
    method: "POST", headers, body: JSON.stringify({ inputs: prompt }), signal,
  });
  if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) {
    console.error("[free-image] huggingface", r.status, (await r.text()).slice(0, 200));
    throw new Error(`HuggingFace image: ${r.status}`);
  }
  return r;
}

async function pollinationsImage(prompt: string, model: "flux" | "turbo", signal: AbortSignal): Promise<Response> {
  const r = await fetchPollinationsImage({ prompt, model, signal });
  if (r.ok && r.headers.get("content-type")?.startsWith("image/")) return r;
  const credential = process.env["POLLINATIONS_API_KEY"] ?? process.env["POLLINATIONS_TOKEN"];
  const detail = (await r.text()).slice(0, 300);
  console.error("[free-image] pollinations", model, r.status, credential ? detail.split(credential).join("[redacted]") : detail);
  throw new Error(`Pollinations ${model} image: ${r.status}`);
}

/**
 * Server image, staggered free race (owner rule 2026-12-27): Pollinations
 * flux at t=0, our API (Pollinations turbo, owner key server-side) joins at
 * 25s, Cloudflare FLUX HD backup joins at 35s (flag-gated, free Neurons), free HuggingFace fallback joins at 47s. First image wins, losers are
 * aborted; hard cap 90s. No paid provider is ever called.
 */
export async function serverImage(prompt: string): Promise<Response> {
  const winner = await staggeredImageRace<Response>([
    { provider: "pollinations-flux", delayMs: 0, run: (signal) => pollinationsImage(prompt, "flux", signal) },
    { provider: "pollinations-turbo", delayMs: IMAGE_RACE_OUR_API_MS, run: (signal) => pollinationsImage(prompt, "turbo", signal) },
    { provider: "cloudflare-flux", delayMs: IMAGE_RACE_CLOUDFLARE_MS, run: async (signal) => (await import("@/lib/cloudflare-image.server")).cloudflareImage(prompt, signal) },
    { provider: "huggingface", delayMs: IMAGE_RACE_FREE_FALLBACK_MS, run: (signal) => huggingFaceImage(prompt, signal) },
  ]);
  if (!winner) return new Response("All free image providers failed", { status: 502 });
  return winner.value;
}
