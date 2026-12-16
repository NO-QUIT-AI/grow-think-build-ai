export type PollinationsImageOptions = {
  prompt: string;
  model?: "flux" | "turbo" | "kontext";
  width?: number;
  height?: number;
  seed?: number;
  imageUrl?: string;
  signal?: AbortSignal;
};

/** Server-only Pollinations URL. The private key is never added to the URL. */
export function pollinationsImageUrl(options: PollinationsImageOptions) {
  const params = new URLSearchParams({
    model: options.model ?? "flux",
    width: String(options.width ?? 1024),
    height: String(options.height ?? 1024),
    nologo: "true",
    referrer: "NO-QUIT-AI",
    seed: String(options.seed ?? Math.floor(Math.random() * 1e9)),
  });
  if (options.imageUrl) params.set("image", options.imageUrl);
  return `https://gen.pollinations.ai/image/${encodeURIComponent(options.prompt.trim().slice(0, 1000))}?${params}`;
}

/** Fetch through the server so the owner's secret key never reaches browser code. */
export async function fetchPollinationsImage(options: PollinationsImageOptions) {
  const key = process.env["POLLINATIONS_API_KEY"] ?? process.env["POLLINATIONS_TOKEN"];
  const init: RequestInit = { signal: options.signal ?? AbortSignal.timeout(90_000) };
  if (key) init.headers = { authorization: `Bearer ${key}` };
  return fetch(pollinationsImageUrl(options), init);
}
