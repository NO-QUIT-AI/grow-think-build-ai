/**
 * Fallback-origin Worker for true custom domains (Cloudflare for SaaS).
 *
 * PREPARED ONLY — not deployed. Owner approvals still needed: enable
 * Cloudflare for SaaS (payment method, $0 within first 100 hostnames),
 * apply the build_custom_domains migration, create the proxied
 * sites.noquitai.com DNS record pointing at this Worker as fallback origin.
 *
 * Flow: www.myshop.com -> CNAME sites.noquitai.com -> Cloudflare terminates
 * TLS -> this Worker reads Host, asks Supabase (anon RPC, active-only) which
 * build slug that verified domain belongs to, then serves the already
 * sanitized /s/<slug> HTML at the user's own URL. Order-inbox script inside
 * that HTML posts to https://noquitai.com/api/public/site-events (absolute),
 * so forms/analytics keep working on the custom domain.
 *
 * Worker env (set at deploy, never in code): SUPABASE_URL,
 * SUPABASE_PUBLISHABLE_KEY (anon key; RPC returns slug only when active).
 */

const APP_ORIGIN = "https://noquitai.com";

function isOwnHost(host) {
  return host === "noquitai.com" || host.endsWith(".noquitai.com") || host.endsWith(".lovable.app") || host.endsWith(".lovable.dev");
}

function notFound() {
  return new Response(
    "<!doctype html><html><head><meta charset=\"utf-8\"><title>Not found</title><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui\"><div style=\"text-align:center\"><h1>404</h1><p>This domain is not connected to a website yet.</p></div></body></html>",
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff" } },
  );
}

export async function handleCustomDomainRequest(request, env, fetchFn = fetch) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  // Fallback origin itself and our own hosts never serve a user build here.
  if (isOwnHost(host)) return notFound();
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  if (!env?.SUPABASE_URL || !env?.SUPABASE_PUBLISHABLE_KEY) return notFound();

  let slug = null;
  try {
    const res = await fetchFn(`${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/rpc/get_custom_domain_slug`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ _hostname: host }),
    });
    if (res.ok) slug = await res.json().catch(() => null);
  } catch {
    slug = null;
  }
  if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug)) return notFound();

  const upstream = await fetchFn(`${APP_ORIGIN}/s/${slug}`, {
    headers: { "user-agent": "NoQuitAI-CustomDomain/1.0" },
  }).catch(() => null);
  if (!upstream || !upstream.ok) return notFound();

  const html = await upstream.text();
  return new Response(request.method === "HEAD" ? null : html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      // No sandbox CSP here: this is the user's own origin, so their site's
      // localStorage works and it still cannot read NO QUIT AI login tokens
      // (different origin from noquitai.com).
    },
  });
}

export default {
  fetch(request, env) {
    return handleCustomDomainRequest(request, env);
  },
};
