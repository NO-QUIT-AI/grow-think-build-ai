import { createFileRoute } from "@tanstack/react-router";

import { healthFingerprint, HealthRateLimiter, parseHealthReport } from "@/lib/health-report";

/**
 * Self-health intake. Guest-safe: strict sanitization, no personal data
 * stored (IP is only hashed in memory for rate limiting, never saved),
 * 20 reports/hour per IP, repeats collapse into one row with a count.
 * If the migration has not run yet, reports are dropped quietly so
 * publishing code before the DB step never breaks the app.
 */
const limiter = new HealthRateLimiter(20, 60 * 60 * 1000);

function rateKey(request: Request): string {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  let h = 0x811c9dc5;
  for (let i = 0; i < ip.length; i++) h = Math.imul(h ^ ip.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

export const Route = createFileRoute("/api/public/health-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!limiter.allow(rateKey(request)))
          return Response.json({ ok: false, error: "rate_limited" }, { status: 429 });
        const report = parseHealthReport(await request.json().catch(() => null));
        if (!report) return Response.json({ ok: false }, { status: 400 });
        try {
          const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
        // New table/RPC not in generated types until migration runs.
        const supabaseAdmin = admin as unknown as {
          from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
          rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
        };
          await supabaseAdmin.rpc("report_app_health", {
            _fingerprint: healthFingerprint(report),
            _kind: report.kind,
            _tool: report.tool,
            _message: report.message,
            _route: report.route,
            _app_version: report.appVersion,
          });
        } catch {
          /* table not migrated yet / transient — never break the app */
        }
        return Response.json({ ok: true });
      },
    },
  },
});
