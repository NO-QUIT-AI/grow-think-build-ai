import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { sanitizeProjectHtml } from "@/lib/project-html";
import { injectSiteInbox } from "@/lib/site-inbox";
import { injectSiteSeo } from "@/lib/site-seo";
import { buildSiteManifest, extractSiteTitle, injectSitePwa, siteIconSvg } from "@/lib/site-pwa";
import { injectSiteStorageConfig, isEmptyishState, isLinkPreviewCrawler, pickSavedState } from "@/lib/site-storage";

const notFound = `<!doctype html><html><head><meta charset="utf-8"><title>Not found — NO QUIT AI</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05070d;color:#e6f7ff;font-family:system-ui"><div style="text-align:center"><h1 style="font-size:64px;margin:0;color:#22d3ee">404</h1><p>Ye subdomain abhi kisi app se linked nahi hai.</p><a href="https://noquitai.com" style="color:#22d3ee">noquitai.com par apni app banao</a></div></body></html>`;

export async function serveSubdomain(
  sub: string,
  opts?: {
    sandbox?: boolean;
    cookieHeader?: string | null;
    queryToken?: string | null;
    userAgent?: string | null;
    manifest?: boolean;
    icon?: boolean;
  },
): Promise<Response> {
  const subdomain = sub.toLowerCase();
  const sb = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await sb.rpc("get_site_by_subdomain", { _subdomain: subdomain });
  // Sanitize at serve time too (idempotent): projects published before a
  // sanitizer fix heal on the next app publish, without a rebuild.
  if (typeof data === "string" && data && (opts?.manifest || opts?.icon)) {
    const title = extractSiteTitle(data, subdomain);
    return opts.icon
      ? new Response(siteIconSvg(title), { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } })
      : new Response(JSON.stringify(buildSiteManifest(subdomain, title)), { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
  }
  let html = typeof data === "string" && data ? injectSiteSeo(injectSitePwa(injectSiteInbox(sanitizeProjectHtml(data), subdomain), subdomain), subdomain) : null;
  // Permanent per-visitor save: identify this phone by an HttpOnly cookie
  // and inject its saved state into the storage shim, so reopening the
  // plain link restores daily data. The save stays until the visitor
  // deletes it from the page. Fails open to hash-only if the
  // site_storage migration is not applied yet.
  let setCookie: string | null = null;
  // Link-preview crawlers (WhatsApp/Facebook fetching a pasted personal
  // link) get the plain page only — never saved data or the token.
  if (html && !isLinkPreviewCrawler(opts?.userAgent)) {
    try {
      const { visitorTokenFor, visitorCookieHeader, loadSiteStorage } =
        await import("@/lib/site-storage.server");
      const { token, cookieToken, isNew } = visitorTokenFor(
        subdomain,
        opts?.cookieHeader ?? null,
        opts?.queryToken ?? null,
      );
      if (isNew) setCookie = visitorCookieHeader(subdomain, token);
      let saved = await loadSiteStorage(subdomain, token);
      // Split-identity preserve: entries added in WhatsApp's browser
      // live under its cookie token; if the personal-link identity is
      // still empty, serve that save so it migrates instead of vanishing.
      if (isEmptyishState(saved) && cookieToken && cookieToken !== token) {
        saved = pickSavedState(saved, await loadSiteStorage(subdomain, cookieToken));
      }
      html = injectSiteStorageConfig(html, { subdomain, token, saved });
    } catch {
      /* hash-only fallback; never break the visitor site */
    }
  }
  return new Response(html ?? notFound, {
    status: html ? 200 : 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      // Personalized with the visitor's saved state: never shared-cache.
      "cache-control": "private, no-store",
      ...(setCookie ? { "set-cookie": setCookie } : {}),
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      // Served on the main domain (/s/...), a generated site must not run as
      // the app origin: sandbox without allow-same-origin gives it an opaque
      // origin, so its scripts cannot read the logged-in user's stored token.
      ...(opts?.sandbox
        ? { "content-security-policy": "sandbox allow-scripts allow-forms allow-popups allow-modals" }
        : {}),
    },
  });
}

export const Route = createFileRoute("/s/$subdomain")({
  server: {
    handlers: {
      GET: async ({ params, request }) =>
        serveSubdomain(params.subdomain, {
          sandbox: true,
          cookieHeader: request.headers.get("cookie"),
          queryToken: new URL(request.url).searchParams.get("nqv"),
          manifest: new URL(request.url).searchParams.has("manifest"),
          icon: new URL(request.url).searchParams.has("icon"),
          userAgent: request.headers.get("user-agent"),
        }),
    },
  },
});
