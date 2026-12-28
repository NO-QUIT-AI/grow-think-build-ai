import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Loader2, MessageCircleHeart, Send } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { isOwnerEmail } from "@/lib/owner-allowlist";
import {
  answerAdvisor,
  buildSuggestions,
  ADVISOR_RULE,
  suggestionBrief,
  type AdvisorHealth,
  type AdvisorSuggestion,
} from "@/lib/app-advisor";

/**
 * App Advisor — owner-only advisor. The app reads its own health reports
 * + tool list and suggests what to add/fix next, chat-style. It NEVER
 * changes code, publishes, or spends: suggestions go to Imran + Muse for
 * approval (app-advisor.ts, deterministic, $0, no AI call).
 */
export const Route = createFileRoute("/_authenticated/admin/advisor")({
  head: () => ({
    meta: [
      { title: "App Advisor — NO QUIT AI" },
      { name: "description", content: "Owner-only improvement suggestions from the app itself." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdvisorPage,
});

type Msg = { from: "owner" | "app"; text: string; suggestions?: AdvisorSuggestion[] };

const STARTERS = [
  "Bhai, next andar kya update karen?",
  "Tum mein kami kya hai?",
  "Koi bug ya problem hai?",
  "User wapas kaise aayega?",
  "Earning ka suggestion do",
];

function AdvisorPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<AdvisorHealth[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [value, setValue] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const { data: s } = await supabase.auth.getSession();
      const res = await fetch("/api/owner-health", {
        headers: { authorization: `Bearer ${s.session?.access_token ?? ""}` },
      });
      if (!res.ok) throw new Error(String(res.status));
      const r = (await res.json()) as { reports?: AdvisorHealth[] };
      const reports = r.reports ?? [];
      setHealth(reports);
      const first = answerAdvisor("next kya karen, kami kya hai?", reports);
      setMsgs([{ from: "app", text: `Assalam o alaikum Bhai! Main NO QUIT AI hun. ${first.text}`, suggestions: first.suggestions }]);
    } catch {
      setDenied(true);
    }
  }, []);

  useEffect(() => { if (user && isOwnerEmail(user.email)) void load(); }, [user, load]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  function ask(q: string) {
    const question = q.trim();
    if (!question || health === null) return;
    const a = answerAdvisor(question, health);
    setMsgs((m) => [...m, { from: "owner", text: question }, { from: "app", text: a.text, suggestions: a.suggestions }]);
    setValue("");
  }

  async function copyBrief(s: AdvisorSuggestion) {
    try {
      await navigator.clipboard.writeText(suggestionBrief(s));
      toast.success("Suggestion copy ho gaya — Muse ko bhej do");
    } catch {
      toast.error("Copy nahi hua");
    }
  }

  if (!user) return null;
  const owner = isOwnerEmail(user.email);
  const all = health ? buildSuggestions(health) : [];

  return (
    <CommunityShell userId={user.id} title="App Advisor" subtitle="Owner only — app khud suggestion deti hai, code nahi badalti">
      {!owner || denied ? (
        <section className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
          This page is only for the app owner.
        </section>
      ) : health === null ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
      ) : (
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card p-4 text-sm">
            <h2 className="flex items-center gap-2 font-semibold">
              <MessageCircleHeart className="h-4 w-4 text-primary" /> App se baat karo
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">{ADVISOR_RULE}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STARTERS.map((q) => (
                <Button key={q} size="sm" variant="outline" onClick={() => ask(q)}>{q}</Button>
              ))}
            </div>
          </section>

          <div className="space-y-3">
            {msgs.map((m, i) => (
              <div key={i} className={m.from === "owner" ? "flex justify-end" : "flex justify-start"}>
                <div className={`max-w-[92%] rounded-2xl p-3 text-sm ${m.from === "owner" ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  {m.suggestions?.map((s, j) => (
                    <div key={s.id} className="mt-2 rounded-xl bg-secondary/60 p-3 text-foreground">
                      <p className="font-semibold">{j + 1}. {s.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{s.why}</p>
                      <p className="mt-1 text-xs">Priority: {s.priority} · Cost: {s.cost} · Kaam: {s.effort}</p>
                      <Button size="sm" variant="outline" className="mt-2" onClick={() => void copyBrief(s)}>
                        <Copy className="mr-1 h-3 w-3" /> Muse ko bhejne ke liye copy
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <section className="rounded-2xl border border-border bg-card p-3">
            <Textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="App se poochho: next kya daalen? kami kya hai?"
              className="min-h-16 bg-white text-black"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(value); } }}
            />
            <Button className="mt-2 w-full" onClick={() => ask(value)}>
              <Send className="mr-2 h-4 w-4" /> Poochho
            </Button>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 text-sm">
            <h3 className="font-semibold">Poori suggestion list ({all.length})</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
              {all.map((s) => <li key={s.id}>{s.title} — {s.cost}</li>)}
            </ol>
          </section>
        </div>
      )}
    </CommunityShell>
  );
}
