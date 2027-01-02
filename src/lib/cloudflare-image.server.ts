/** Cloudflare Workers AI HD image backup (checked 2027-01-02, official docs):
 * Workers Free gets 10,000 Neurons/day; beyond that requests fail rather than
 * bill unless the account is upgraded to Workers Paid. This module therefore
 * stays OFF until CLOUDFLARE_HD_IMAGE_ENABLED=true, uses only FLUX.1 schnell
 * at 4 steps (~172.8 Neurons for 1024x1024), and caps itself at 30 images/day
 * per server instance (~5,184 Neurons), leaving headroom in the free pool.
 * Account id + token are server-only secrets, never frontend. It joins the
 * existing staggered image race as one more free door; Pollinations and
 * HuggingFace remain exactly as they were (owner backup rule 2027-01-01). */
export const CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
export const CLOUDFLARE_IMAGE_CAPS = { rpm: 3, rpd: 30 } as const;

type Env = Record<string, string | undefined>;
export function cloudflareImageEnabled(env: Env = process.env): boolean {
  return env["CLOUDFLARE_HD_IMAGE_ENABLED"] === "true"
    && !!env["CLOUDFLARE_ACCOUNT_ID"]
    && !!env["CLOUDFLARE_WORKERS_AI_TOKEN"];
}

let minuteWindow = 0;
let minuteCount = 0;
let dayWindow = "";
let dayCount = 0;
export function claimCloudflareImageSlot(now = Date.now()): boolean {
  const minute = Math.floor(now / 60_000);
  const day = new Date(now).toISOString().slice(0, 10); // Neurons reset 00:00 UTC
  if (minute !== minuteWindow) { minuteWindow = minute; minuteCount = 0; }
  if (day !== dayWindow) { dayWindow = day; dayCount = 0; }
  if (minuteCount >= CLOUDFLARE_IMAGE_CAPS.rpm || dayCount >= CLOUDFLARE_IMAGE_CAPS.rpd) return false;
  minuteCount += 1;
  dayCount += 1;
  return true;
}

function imageType(bytes: Uint8Array): string | null {
  if (bytes.length < 5_000) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return "image/webp";
  return null;
}

export async function cloudflareImage(
  prompt: string,
  signal?: AbortSignal,
  deps: { env?: Env; fetchFn?: typeof fetch; claim?: () => boolean } = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  if (!cloudflareImageEnabled(env)) throw new Error("Cloudflare HD image backup is off");
  if (!(deps.claim ?? claimCloudflareImageSlot)()) throw new Error("Cloudflare HD image cap reached");
  const accountId = env["CLOUDFLARE_ACCOUNT_ID"]!;
  const token = env["CLOUDFLARE_WORKERS_AI_TOKEN"]!;
  const r = await (deps.fetchFn ?? fetch)(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${CLOUDFLARE_IMAGE_MODEL}`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ prompt: prompt.trim().slice(0, 1000), steps: 4 }),
      signal,
    },
  );
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 300).split(token).join("[redacted]");
    console.error("[cloudflare-image]", r.status, detail);
    throw new Error(`Cloudflare image: ${r.status}`);
  }
  let bytes: Uint8Array;
  if (r.headers.get("content-type")?.startsWith("image/")) {
    bytes = new Uint8Array(await r.arrayBuffer());
  } else {
    const data = await r.json() as { success?: boolean; result?: { image?: string } };
    const b64 = data.result?.image;
    if (!data.success || !b64) throw new Error("Cloudflare image: empty result");
    const binary = atob(b64);
    bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  }
  const type = imageType(bytes);
  if (!type) throw new Error("Cloudflare image: not a real image");
  return new Response(bytes as BodyInit, { headers: { "content-type": type } });
}
