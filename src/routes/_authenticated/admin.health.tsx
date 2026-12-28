import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { isOwnerEmail } from "@/lib/owner-allowlist";

export const Route = createFileRoute("/_authenticated/admin/health")({
  head: () => ({
    meta: [
      { title: "App Health — NO QUIT AI" },
      { name: "description", content: "Owner-only app self-health reports." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HealthPage,
});

type Report = {
  id: string;
  kind: string;
  tool: string;
  message: string;
  route: string;
  status: "open" | "resolved" | "ignored";
  report_count: number;
  first_seen_at: string;
  last_seen_at: string;
};

async function call(method: "GET" | "POST", body?: unknown) {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch("/api/owner-health", {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
    body: body ? JSON.stringify(body) : null,
  });
  if (!res.ok) throw new Error((await res.text()) || String(res.status));
  return res.json();
}

function HealthPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [denied, setDenied] = useState(false);
  const [filter, setFilter] = useState<"open" | "all">("open");

  const load = useCallback(async () => {
    try {
      const r = await call("GET");
      setReports(r.reports ?? []);
      setNeedsMigration(Boolean(r.needsMigration));
    } catch {
      setDenied(true);
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  async function setStatus(id: string, status: Report["status"]) {
    try {
      await call("POST", { id, status });
      toast.success("Saved");
      void load();
    } catch {
      toast.error("Could not save");
    }
  }

  if (!user) return null;
  const shown = (reports ?? []).filter((r) => filter === "all" || r.status === "open");
  const openCount = (reports ?? []).filter((r) => r.status === "open").length;

  return (
    <CommunityShell userId={user.id} title="App Health" subtitle="Owner only — app khud apni ghaltiyan report karti hai">
      {denied ? (
        <section className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
          This page is only for the app owner.
        </section>
      ) : reports === null ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
      ) : (
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <Activity className="h-4 w-4 text-primary" /> {openCount} open problem{openCount === 1 ? "" : "s"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              App apne errors yahan bhejti hai — koi personal data nahi. Muse inhein dekh kar fix karega,
              app khud code nahi badalti.
            </p>
            {needsMigration && (
              <p className="mt-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs">
                Database table abhi nahi bani — migration SQL chalana baaki hai
                (supabase/migrations/20260905120000_app_health_reports.sql).
              </p>
            )}
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant={filter === "open" ? "default" : "outline"} onClick={() => setFilter("open")}>
                Open
              </Button>
              <Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>
                All
              </Button>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                Refresh
              </Button>
              {isOwnerEmail(user.email) && (
                <Button size="sm" variant="outline" asChild>
                  <Link to="/admin/advisor">App Advisor</Link>
                </Button>
              )}
            </div>
          </section>

          {shown.length === 0 && (
            <p className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
              Koi open problem nahi — app theek chal rahi hai. ✅
            </p>
          )}
          {shown.map((r) => (
            <section key={r.id} className="rounded-2xl border border-border bg-card p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold">{r.tool}</span>
                <span>{r.kind}</span>
                <span>{r.route}</span>
                <span>×{r.report_count}</span>
                <span>{new Date(r.last_seen_at).toLocaleString()}</span>
                <span className="ml-auto font-semibold">{r.status}</span>
              </div>
              <p className="mt-2 break-words font-medium">{r.message}</p>
              <div className="mt-3 flex gap-2">
                {r.status !== "resolved" && (
                  <Button size="sm" onClick={() => void setStatus(r.id, "resolved")}>Resolved</Button>
                )}
                {r.status !== "ignored" && (
                  <Button size="sm" variant="outline" onClick={() => void setStatus(r.id, "ignored")}>Ignore</Button>
                )}
                {r.status !== "open" && (
                  <Button size="sm" variant="outline" onClick={() => void setStatus(r.id, "open")}>Reopen</Button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </CommunityShell>
  );
}
