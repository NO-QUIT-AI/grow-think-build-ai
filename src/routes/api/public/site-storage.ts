import { createFileRoute } from "@tanstack/react-router";
import { isValidSubdomain, isValidVisitorToken, parseSiteStorageSave } from "@/lib/site-storage";

/**
 * Permanent per-visitor storage for published generated sites.
 * POST saves, DELETE removes (the save stays until the visitor deletes
 * it). Auth is the visitor token header injected into that site's page;
 * another site's page never sees this token, so it cannot read, write or
 * delete this visitor's state. CORS echoes only the sandboxed opaque
 * origin ("null") and the site's own wildcard subdomain.
 */
const hits = new Map<string, { n: number; reset: number }>();
function allow(key: string) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + 3600000 });
    return true;
  }
  return ++h.n <= 600;
}

function corsHeaders(request: Request, subdomain: string | null): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  const allowed =
    origin === "null" || (subdomain !== null && origin === `https://${subdomain}.noquitai.com`);
  return {
    ...(allowed ? { "access-control-allow-origin": origin } : {}),
    "access-control-allow-methods": "POST,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,x-nq-visitor",
    vary: "Origin",
  };
}

export const Route = createFileRoute("/api/public/site-storage")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) =>
        new Response(null, { headers: corsHeaders(request, null) }),
      POST: async ({ request }) => {
        const ip =
          request.headers.get("cf-connecting-ip") ??
          request.headers.get("x-forwarded-for")?.split(",")[0] ??
          "unknown";
        const raw = (await request.json().catch(() => null)) as { token?: unknown } | null;
        const token = request.headers.get("x-nq-visitor") ?? raw?.token;
        const parsed = parseSiteStorageSave(raw);
        const cors = corsHeaders(request, parsed?.subdomain ?? null);
        if (!parsed || !isValidVisitorToken(token))
          return Response.json({ ok: false }, { status: 400, headers: cors });
        if (!allow(`${ip}:${parsed.subdomain}`))
          return Response.json({ ok: false }, { status: 429, headers: cors });
        const { saveSiteStorage } = await import("@/lib/site-storage.server");
        const ok = await saveSiteStorage(parsed.subdomain, token, parsed.state);
        return Response.json({ ok }, { status: ok ? 200 : 500, headers: cors });
      },
      DELETE: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as {
          subdomain?: unknown;
          token?: unknown;
        } | null;
        const token = request.headers.get("x-nq-visitor") ?? body?.token;
        const subdomain = isValidSubdomain(body?.subdomain) ? body.subdomain : null;
        const cors = corsHeaders(request, subdomain);
        if (!subdomain || !isValidVisitorToken(token))
          return Response.json({ ok: false }, { status: 400, headers: cors });
        const { deleteSiteStorage } = await import("@/lib/site-storage.server");
        const ok = await deleteSiteStorage(subdomain, token);
        return Response.json({ ok }, { status: ok ? 200 : 500, headers: cors });
      },
    },
  },
});
