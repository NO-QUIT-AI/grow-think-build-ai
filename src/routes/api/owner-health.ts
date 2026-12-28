import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { isOwnerEmail } from "@/lib/owner-allowlist";

/** Owner-only self-health review: list app error reports, resolve/ignore. */
async function ownerFromRequest(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const sb = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data } = await sb.auth.getUser(token);
  if (!data.user) return null;
  // Exactly Imran's two accounts (verified email from the auth token).
  return isOwnerEmail(data.user.email) ? data.user : null;
}

export const Route = createFileRoute("/api/owner-health")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!(await ownerFromRequest(request))) return new Response("Forbidden", { status: 403 });
        const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
        // New table/RPC not in generated types until migration runs.
        const supabaseAdmin = admin as unknown as {
          from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
          rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
        };
        const { data, error } = await supabaseAdmin
          .from("app_health_reports")
          .select("id, kind, tool, message, route, status, report_count, first_seen_at, last_seen_at")
          .order("last_seen_at", { ascending: false })
          .limit(200);
        if (error)
          return Response.json({ reports: [], needsMigration: true, detail: error.message });
        return Response.json({ reports: data ?? [], needsMigration: false });
      },
      POST: async ({ request }) => {
        if (!(await ownerFromRequest(request))) return new Response("Forbidden", { status: 403 });
        const body = (await request.json().catch(() => ({}))) as { id?: string; status?: string };
        const status = ["open", "resolved", "ignored"].includes(body.status ?? "")
          ? body.status
          : null;
        if (!body.id || !status) return new Response("Bad request", { status: 400 });
        const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
        // New table/RPC not in generated types until migration runs.
        const supabaseAdmin = admin as unknown as {
          from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
          rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
        };
        const { error } = await supabaseAdmin
          .from("app_health_reports")
          .update({ status })
          .eq("id", body.id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
