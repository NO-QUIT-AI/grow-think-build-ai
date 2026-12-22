import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, Inbox, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { summarizeAnalytics } from "@/lib/site-inbox";

export const Route = createFileRoute("/_authenticated/site-inbox")({
  head: () => ({ meta: [{ title: "Order Inbox + Analytics — NO QUIT AI" }] }),
  component: SiteInboxPage,
});

type Submission = { id: string; subdomain: string; fields: Record<string, string>; is_read: boolean; created_at: string };
type EventRow = { kind: string; created_at: string; subdomain: string };

function SiteInboxPage() {
  const [subs, setSubs] = useState<Submission[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [a, b] = await Promise.all([
      db.from("site_form_submissions").select("id,subdomain,fields,is_read,created_at").order("created_at", { ascending: false }).limit(200),
      db.from("site_analytics_events").select("kind,created_at,subdomain").gte("created_at", since).limit(10000),
    ]);
    if (a.error || b.error) setPending(true);
    else { setPending(false); setSubs(a.data ?? []); setEvents(b.data ?? []); }
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  const s = summarizeAnalytics(events);
  const cards = [
    ["Visitors today", s.viewsToday], ["Visitors 7 days", s.views7d], ["Visitors 30 days", s.views30d],
    ["WhatsApp clicks 30d", s.whatsapp30d], ["Order clicks 30d", s.orderClicks30d], ["Forms/orders 30d", s.forms30d],
  ] as const;

  async function markRead(id: string) {
    const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    await db.from("site_form_submissions").update({ is_read: true }).eq("id", id);
    setSubs((v) => v.map((x) => x.id === id ? { ...x, is_read: true } : x));
  }
  async function remove(id: string) {
    const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    await db.from("site_form_submissions").delete().eq("id", id);
    setSubs((v) => v.filter((x) => x.id !== id));
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 pb-24">
      <h1 className="flex items-center gap-2 text-xl font-bold"><Inbox className="h-5 w-5" /> Order Inbox + Analytics</h1>
      <p className="mt-1 text-sm text-muted-foreground">Aap ki bani website ke contact/order form yahan aayenge. Visitor aur WhatsApp/order click bhi ginay jayenge.</p>
      {pending && <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Setup ka database step abhi pending hai. Approval ke baad inbox live hoga, website visitor ko koi error nahi aayega.</p>}
      <section className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-2xl border bg-card p-3">
            <BarChart3 className="mb-1 h-4 w-4 text-primary" />
            <p className="text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </section>
      <h2 className="mt-6 font-semibold">Form / Order messages {subs.some((x) => !x.is_read) ? `(${subs.filter((x) => !x.is_read).length} new)` : ""}</h2>
      {loading ? <p className="mt-3 text-sm">Loading…</p> : subs.length === 0 ? (
        <p className="mt-3 rounded-xl border p-4 text-sm text-muted-foreground">Abhi koi form/order nahi aaya. Published website par form bharte hi yahan nazar aayega.</p>
      ) : subs.map((x) => (
        <article key={x.id} className={`mt-3 rounded-2xl border p-4 ${x.is_read ? "" : "border-primary/50 bg-primary/5"}`}>
          <div className="flex items-start justify-between gap-2">
            <div><p className="font-semibold">{x.subdomain}.noquitai.com</p>
            <p className="text-xs text-muted-foreground">{new Date(x.created_at).toLocaleString()}</p></div>
            <div className="flex gap-1">
              {!x.is_read && <Button size="sm" variant="outline" onClick={() => void markRead(x.id)}>Read</Button>}
              <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => void remove(x.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
          <dl className="mt-3 space-y-1 text-sm">
            {Object.entries(x.fields ?? {}).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="min-w-24 font-medium capitalize">{k}</dt><dd className="break-words">{String(v)}</dd></div>)}
          </dl>
        </article>
      ))}
    </main>
  );
}
