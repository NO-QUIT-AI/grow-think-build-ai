import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { sanitizeProjectHtml } from "@/lib/project-html";
import { injectSiteInbox } from "@/lib/site-inbox";

const notFound = `<!doctype html><html><head><meta charset="utf-8"><title>Not found — NO QUIT AI</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05070d;color:#e6f7ff;font-family:system-ui"><div style="text-align:center"><h1 style="font-size:64px;margin:0;color:#22d3ee">404</h1><p>Ye subdomain abhi kisi app se linked nahi hai.</p><a href="https://noquitai.com" style="color:#22d3ee">noquitai.com par apni app banao</a></div></body></html>`;

export async function serveSubdomain(sub: string, opts?: { sandbox?: boolean }): Promise<Response> {
  const sb = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await sb.rpc("get_site_by_subdomain", { _subdomain: sub.toLowerCase() });
  // Sanitize at serve time too (idempotent): projects published before a
  // sanitizer fix heal on the next app publish, without a rebuild.
  const html = typeof data === "string" && data ? injectSiteInbox(sanitizeProjectHtml(data), sub) : null;
  return new Response(html ?? notFound, {
    status: html ? 200 : 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60",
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
      GET: async ({ params }) => serveSubdomain(params.subdomain, { sandbox: true }),
    },
  },
});
