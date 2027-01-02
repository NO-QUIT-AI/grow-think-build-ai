import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, GraduationCap, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { LearnLesson } from "@/lib/learn-from-ai";
export const Route = createFileRoute("/_authenticated/learn-from-ai")({ head: () => ({ meta: [{ title: "How to Learn from AI — NO QUIT AI" }, { name: "description", content: "AI se seekho: skill, prompt template aur context banana, memory mein save." }] }), component: Page });
const EXAMPLES = ["Dukaan website ke liye acha prompt kaise likhun?", "CV banane ke liye AI ko kya context dun?", "English message likhwane ka best tareeqa seekhna hai"];
type Saved = { id: string; topic: string; content: string };
function Page() {
  const [text, setText] = useState(""); const [out, setOut] = useState<(LearnLesson & { saved?: boolean }) | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [savedList, setSavedList] = useState<Saved[]>([]);
  async function loadSaved() {
    const { data: u } = await supabase.auth.getUser(); if (!u.user) return;
    const { data } = await supabase.from("knowledge").select("id,topic,content,tags").eq("user_id", u.user.id).contains("tags", ["how-to-learn"]).order("created_at", { ascending: false }).limit(20);
    setSavedList((data as Saved[]) ?? []);
  }
  useEffect(() => { void loadSaved(); }, []);
  async function run() {
    if (text.trim().length < 3) { setMsg("Pehle apna sawal ya goal likho"); return; }
    setBusy(true); setMsg("");
    try {
      const { data } = await supabase.auth.getSession(); const token = data.session?.access_token;
      const r = await fetch("/api/learn-from-ai", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error(await r.text());
      setOut(await r.json()); void loadSaved();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Kuch ruk gaya, dobara try karo"); } finally { setBusy(false); }
  }
  async function remove(id: string) { await supabase.from("knowledge").delete().eq("id", id); setSavedList((p) => p.filter((x) => x.id !== id)); }
  return <main className="light-tool-page mx-auto max-w-3xl space-y-5 p-4 text-slate-900">
    <h1 className="flex items-center gap-2 rounded-2xl bg-white p-4 text-2xl font-bold text-slate-900 shadow"><GraduationCap /> How to Learn from AI</h1>
    <p className="rounded-2xl bg-white p-4 shadow">Apna sawal ya prompt likho. AI us se ek skill seekhega, tumhein prompt template aur context banana sikhayega, aur seekhi hui baat tumhari memory mein save kar dega — taake agli dafa yaad rahe. Private baat (phone, email, password) save nahi hoti. Muft hai.</p>
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
      <Label>Kya seekhna hai?</Label>
      <textarea className="min-h-28 w-full rounded-md border bg-white p-3 text-slate-900" value={text} onChange={(e) => setText(e.target.value)} placeholder="Dukaan website ke liye acha prompt kaise likhun?" />
      <div className="flex flex-wrap gap-2">{EXAMPLES.map((x) => <Button key={x} variant="outline" size="sm" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={() => setText(x)}>{x.slice(0, 38)}…</Button>)}</div>
      <Button className="w-full" disabled={busy} onClick={run}>{busy ? "Seekh raha hai…" : "Seekho aur memory mein save karo"}</Button>
      {msg && <p className="rounded-lg bg-rose-50 p-3 text-sm">{msg}</p>}
    </section>
    {out && <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
      <h2 className="font-bold">{out.skill}</h2>
      {out.lesson && <p className="rounded-lg bg-slate-50 p-3">{out.lesson}</p>}
      <h3 className="font-bold">Prompt template (copy karke istemaal karo)</h3>
      <p className="whitespace-pre-wrap rounded-lg bg-emerald-50 p-3">{out.template}</p>
      <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={async () => { await navigator.clipboard.writeText(out.template); setMsg("Template copy ho gaya ✅"); }}><Copy /> Copy template</Button>
      {out.contextSteps.length > 0 && <><h3 className="font-bold">Context kaise banao</h3><ol className="list-decimal space-y-1 pl-5">{out.contextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol></>}
      {out.practice && <p className="rounded-lg bg-amber-50 p-3 text-sm">Mashq: {out.practice}</p>}
      <p className="text-sm">{out.saved ? "✅ Ye skill tumhari memory mein save ho gayi." : "Memory mein save nahi hui — template copy kar lo."}</p>
    </section>}
    {savedList.length > 0 && <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
      <h2 className="font-bold">Meri seekhi hui skills ({savedList.length})</h2>
      {savedList.map((s) => <article key={s.id} className="rounded-lg bg-slate-50 p-3">
        <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{s.topic}</h3>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(s.id)} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button></div>
        <p className="whitespace-pre-wrap text-sm">{s.content}</p>
      </article>)}
    </section>}
  </main>;
}
