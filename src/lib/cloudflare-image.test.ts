import { describe, expect, test } from "bun:test";
import { CLOUDFLARE_IMAGE_CAPS, CLOUDFLARE_IMAGE_MODEL, cloudflareImage, cloudflareImageEnabled } from "./cloudflare-image.server";

const env = { CLOUDFLARE_HD_IMAGE_ENABLED: "true", CLOUDFLARE_ACCOUNT_ID: "acct123", CLOUDFLARE_WORKERS_AI_TOKEN: "test-token" };
const jpeg = new Uint8Array(6000); jpeg[0] = 0xff; jpeg[1] = 0xd8; jpeg[2] = 0xff;
const b64 = Buffer.from(jpeg).toString("base64");

describe("cloudflare HD image backup", () => {
  test("off by default and without both secrets", () => {
    expect(cloudflareImageEnabled({})).toBe(false);
    expect(cloudflareImageEnabled({ ...env, CLOUDFLARE_HD_IMAGE_ENABLED: "off" })).toBe(false);
    expect(cloudflareImageEnabled({ ...env, CLOUDFLARE_WORKERS_AI_TOKEN: "" })).toBe(false);
    expect(cloudflareImageEnabled(env)).toBe(true);
    expect(CLOUDFLARE_IMAGE_CAPS.rpd).toBeLessThanOrEqual(30);
  });
  test("calls only FLUX schnell 4 steps and decodes base64 jpeg", async () => {
    let seen = "";
    const fetchFn = (async (url: string, init: RequestInit) => {
      seen = url;
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-token");
      expect(JSON.parse(String(init.body))).toEqual({ prompt: "HD dukaan sofa", steps: 4 });
      return Response.json({ success: true, result: { image: b64 } });
    }) as typeof fetch;
    const r = await cloudflareImage("HD dukaan sofa", undefined, { env, fetchFn, claim: () => true });
    expect(seen).toContain(`/ai/run/${CLOUDFLARE_IMAGE_MODEL}`);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    expect((await r.arrayBuffer()).byteLength).toBe(6000);
  });
  test("cap and empty result fail over instead of faking an image", async () => {
    await expect(cloudflareImage("x", undefined, { env, claim: () => false })).rejects.toThrow("cap");
    const fetchFn = (async () => Response.json({ success: true, result: {} })) as typeof fetch;
    await expect(cloudflareImage("x", undefined, { env, fetchFn, claim: () => true })).rejects.toThrow("empty");
  });
});
