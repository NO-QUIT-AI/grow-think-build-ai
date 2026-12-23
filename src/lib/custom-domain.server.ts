/**
 * Cloudflare for SaaS (custom hostnames) — server only.
 *
 * OFF by default: nothing here touches the network unless
 * CUSTOM_DOMAINS_ENABLED=true AND CLOUDFLARE_ZONE_ID + CLOUDFLARE_API_TOKEN
 * are set server-side. Token value is never logged or returned.
 * Enabling Cloudflare for SaaS itself (payment method on file, $0 within the
 * first 100 hostnames) is an owner step in the Cloudflare dashboard.
 */
import {
  mapCloudflareStatus,
  parseCloudflareHostname,
  withinFreeLimit,
  type CloudflareHostname,
  type CustomDomainStatus,
} from "./custom-domain";

export type CustomDomainConfig =
  | { enabled: true; zoneId: string; apiToken: string; allowPaid: boolean }
  | { enabled: false; reason: "flag_off" | "missing_secrets" };

export function customDomainConfig(env: Record<string, string | undefined> = process.env): CustomDomainConfig {
  if (env["CUSTOM_DOMAINS_ENABLED"] !== "true") return { enabled: false, reason: "flag_off" };
  const zoneId = env["CLOUDFLARE_ZONE_ID"]?.trim();
  const apiToken = env["CLOUDFLARE_API_TOKEN"]?.trim();
  if (!zoneId || !apiToken) return { enabled: false, reason: "missing_secrets" };
  return { enabled: true, zoneId, apiToken, allowPaid: env["CUSTOM_DOMAINS_ALLOW_PAID"] === "true" };
}

type FetchFn = typeof fetch;

async function cf(
  config: Extract<CustomDomainConfig, { enabled: true }>,
  path: string,
  init: RequestInit,
  fetchFn: FetchFn,
): Promise<unknown> {
  const res = await fetchFn(`https://api.cloudflare.com/client/v4/zones/${config.zoneId}/custom_hostnames${path}`, {
    ...init,
    headers: { authorization: `Bearer ${config.apiToken}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  const body = (await res.json().catch(() => null)) as
    | { success?: boolean; result?: unknown; errors?: { code?: number; message?: string }[] }
    | null;
  if (!res.ok || !body?.success) {
    const first = body?.errors?.[0];
    // Cloudflare error text is safe to surface; it never contains our token.
    throw new Error(`Cloudflare custom hostname error${first?.code ? ` ${first.code}` : ""}: ${first?.message ?? res.status}`);
  }
  return body.result;
}

/** Register a user hostname. Caller must have saved a pending DB row first (unique hostname). */
export async function createCloudflareHostname(
  config: Extract<CustomDomainConfig, { enabled: true }>,
  hostname: string,
  fetchFn: FetchFn = fetch,
): Promise<CloudflareHostname> {
  const result = await cf(
    config,
    "",
    {
      method: "POST",
      body: JSON.stringify({
        hostname,
        ssl: { method: "txt", type: "dv", settings: { http2: "on", min_tls_version: "1.2" } },
      }),
    },
    fetchFn,
  );
  const parsed = parseCloudflareHostname(result);
  if (!parsed) throw new Error("Cloudflare custom hostname error: unexpected response");
  return parsed;
}

export async function getCloudflareHostname(
  config: Extract<CustomDomainConfig, { enabled: true }>,
  id: string,
  fetchFn: FetchFn = fetch,
): Promise<CloudflareHostname> {
  const parsed = parseCloudflareHostname(await cf(config, `/${encodeURIComponent(id)}`, { method: "GET" }, fetchFn));
  if (!parsed) throw new Error("Cloudflare custom hostname error: unexpected response");
  return parsed;
}

/** Delete stops the hostname counting toward the free 100 / billing. */
export async function deleteCloudflareHostname(
  config: Extract<CustomDomainConfig, { enabled: true }>,
  id: string,
  fetchFn: FetchFn = fetch,
): Promise<void> {
  await cf(config, `/${encodeURIComponent(id)}`, { method: "DELETE" }, fetchFn);
}

export { mapCloudflareStatus, withinFreeLimit };
export type { CloudflareHostname, CustomDomainStatus };
