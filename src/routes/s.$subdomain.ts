import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { sanitizeProjectHtml } from "@/lib/project-html";
import { injectSiteInbox } from "@/lib/site-inbox";
import { injectSiteStorageConfig } from "@/lib/site-storage";

const notFound = `<!doctype html><html><head><meta charset="utf-8"><title>Not found — NO QUIT AI</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05070d;color:#e6f7ff;font-family:system-ui"><div style="text-align:center"><h1 style="font-size:64px;margin:0;color:#22d3ee">404</h1><p>Ye subdomain abhi kisi app se linked nahi hai.</p><a href="https://noquitai.com" style="color:#22d3ee">noquitai.com par apni app banao</a></div></body></html>`;

export async function serveSubdomain(
  sub: string,
  opts?: { sandbox?: boolean; cookieHeader?: string | null; queryToken?: string | null },
): Promise<Response> {
  const subdomain = sub.toLowerCase();
  const sb = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await sb.rpc("get_site_by_subdomain", { _subdomain: subdomain });
  // Sanitize at serve time too (idempotent): projects published before a
  // sanitizer fix heal on the next app publish, without a rebuild.
  let html = typeof data === "string" && data ? injectSiteInbox(sanitizeProjectHtml(data), subdomain) : null;
  // Permanent per-visitor save: identify this phone by an HttpOnly cookie
  // and inject its saved state into the storage shim, so reopening the
  // plain link restores daily data. The save stays until the visitor
  // deletes it from the page. Fails open to hash-only if the
  // site_storage migration is not applied yet.
  let setCookie: string | null = null;
  if (html) {
    try {
      const { visitorTokenFor, visitorCookieHeader, loadSiteStorage } =
        await import("@/lib/site-storage.server");
      const { token, isNew } = visitorTokenFor(subdomain, opts?.cookieHeader ?? null, opts?.queryToken ?? null);
      if (isNew) setCookie = visitorCookieHeader(subdomain, token);
      const saved = await loadSiteStorage(subdomain, token);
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
        }),
    },
  },
});
