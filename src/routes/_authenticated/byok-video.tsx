import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Download, ExternalLink, KeyRound, Trash2, Film, Square } from "lucide-react";
import { toast } from "sonner";
import { PROVIDERS, loadKeys, saveKeys, splitScript, falGenerate, mergeClips, pendingSceneCount, sceneCapError, jobId, loadJobs, saveJob, MAX_BYOK_SCENES, type ByokKeys, type ByokProvider } from "@/lib/byok-video";

export const Route = createFileRoute("/_authenticated/byok-video")({
  head: () => ({
    meta: [
      { title: "Bring Your Own Key Movie Maker — NO QUIT AI" },
      { name: "description", content: "Create long AI videos with your own Fal.ai key. The key stays only in your browser." },
      { property: "og:title", content: "BYOK Movie Maker — NO QUIT AI" },
      { property: "og:description", content: "Write a script, split it into scenes, generate with your key, then join and download in the browser." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ByokVideo,
});

type SceneState = { text: string; status: "pending" | "working" | "done" | "error"; url?: string; error?: string };

function ByokVideo() {
  const [keys, setKeys] = useState<ByokKeys>({});
  const [draft, setDraft] = useState<ByokKeys>({});
  const [model, setModel] = useState("fal-ai/ltx-video");
  const [script, setScript] = useState("");
  const [scenes, setScenes] = useState<SceneState[]>([]);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("");
  const [movie, setMovie] = useState<string>();
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { setKeys(loadKeys()); }, []); // draft stays empty: saved key is never shown back

  const save = (p: ByokProvider) => { const next = { ...keys, [p]: draft[p]?.trim() }; setKeys(next); saveKeys(next); setDraft({ ...draft, [p]: "" }); toast.success(`${PROVIDERS[p].name} key saved for this session only`); };
  const remove = (p: ByokProvider) => { const next = { ...keys }; delete next[p]; setKeys(next); setDraft({ ...draft, [p]: "" }); saveKeys(next); toast.success("Key deleted"); };

  const done = scenes.filter(s => s.status === "done").length;

  async function generate() {
    const key = keys.fal;
    if (!key) { toast.error("Connect a Fal.ai key first"); return; }
    const parts = scenes.length ? scenes : splitScript(script).map(text => ({ text, status: "pending" as const }));
    if (!parts.length) { toast.error("Script likhein"); return; }
    const capError = sceneCapError(parts.length);
    if (capError) { toast.error(capError); return; }
    if (!/^[a-z0-9][a-z0-9._/-]*$/i.test(model.trim())) { toast.error("Model ka naam durust nahi."); return; }
    const pending = pendingSceneCount(parts);
    if (!window.confirm(`${pending} scene(s) aap ki Fal.ai key se banein ge aur har scene ka kharcha aap ke Fal.ai account se katega. Stop/refresh ke baad bhi jo scene submit ho chuka ho us ka kharcha lag sakta hai; dobara Generate usi ko resume karega, naya charge nahi karega. Aage badhein?`)) return;
    const ctrl = new AbortController(); abortRef.current = ctrl;
    setBusy(true); setMovie(undefined);
    const list: SceneState[] = parts.map(s => ({ ...s })); setScenes([...list]);
    try {
      for (let i = 0; i < list.length; i++) {
        if (list[i]!.status === "done") continue;
        list[i] = { ...list[i]!, status: "working" }; setScenes([...list]);
        setLabel(`Scene ${i + 1} of ${list.length} is being created…`);
        try {
          const id = jobId(model.trim(), list[i]!.text);
          let saved = loadJobs()[id];
          const url = saved?.url ?? await falGenerate(key, model.trim(), list[i]!.text, ctrl.signal, {
            resume: saved && !saved.url ? saved : undefined,
            onJob: job => { saved = job; saveJob(id, job); },
          });
          if (saved) saveJob(id, { ...saved, url });
          list[i] = { ...list[i]!, status: "done", url };
        } catch (e) {
          if (ctrl.signal.aborted) throw e;
          list[i] = { ...list[i]!, status: "error", error: (e as Error).message };
          setScenes([...list]); throw e;
        }
        setScenes([...list]);
      }
      setLabel("Downloading clips…");
      const blobs = await Promise.all(list.map(s => fetch(s.url!).then(r => r.blob())));
      const out = await mergeClips(blobs, setLabel);
      setMovie(URL.createObjectURL(out)); setLabel("Movie is ready!");
    } catch (e) {
      toast.error((e as Error).message); setLabel("Stopped — press 'Generate' again to continue with the remaining scenes.");
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-2">
          <Link to="/" className="text-sm text-muted-foreground">← NO QUIT AI</Link>
          <h1 className="font-heading text-3xl font-bold flex items-center gap-2"><Film className="h-7 w-7 text-primary" /> BYOK Movie Maker</h1>
          <p className="text-muted-foreground">Use your own AI key and pay your own costs. The key stays only in this tab session on this device — it never reaches our server, and it is cleared when the session ends or you sign out.</p>
          <p className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">⚠️ Key kisi ko chat/screenshot mein na bhejein, shared phone par save na karein, aur apne Fal.ai account mein spending limit zaroor lagayein. Ek dafa mein zyada se zyada {MAX_BYOK_SCENES} scenes bante hain taake kharcha control mein rahe.</p>
        </header>

        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <h2 className="font-heading text-xl font-semibold flex items-center gap-2"><KeyRound className="h-5 w-5" /> Connect Your AI Key</h2>
          {(Object.keys(PROVIDERS) as ByokProvider[]).map(p => (
            <div key={p} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{PROVIDERS[p].name}{keys[p] ? " ✓" : ""}</span>
                <a href={PROVIDERS[p].getKey} target="_blank" rel="noreferrer" className="text-sm text-primary inline-flex items-center gap-1">Get Key <ExternalLink className="h-3 w-3" /></a>
              </div>
              <p className="text-xs text-muted-foreground">{PROVIDERS[p].note}</p>
              {PROVIDERS[p].browserReady && (<div className="flex gap-2">
                <Input type="password" autoComplete="off" placeholder={keys[p] ? "Key saved hai — badalne ke liye nayi paste karein" : "Paste API key"} value={draft[p] ?? ""} onChange={e => setDraft({ ...draft, [p]: e.target.value })} />
                <Button onClick={() => save(p)} disabled={!draft[p]?.trim()}>Save</Button>
                {keys[p] && <Button variant="outline" size="icon" aria-label="Delete key" onClick={() => remove(p)}><Trash2 className="h-4 w-4" /></Button>}
              </div>)}
            </div>
          ))}
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <h2 className="font-heading text-xl font-semibold">Apni kahani / script</h2>
          <Textarea rows={8} value={script} disabled={busy} onChange={e => { setScript(e.target.value); setScenes([]); }} placeholder="Write the full story — the app will split it into 5-10 second scenes." />
          <div className="flex flex-wrap items-center gap-2">
            <Input className="max-w-xs" value={model} onChange={e => setModel(e.target.value)} aria-label="Fal model" disabled={busy} />
            <Button variant="outline" disabled={busy || !script.trim()} onClick={() => setScenes(splitScript(script).map(text => ({ text, status: "pending" })))}>Create scenes</Button>
            {busy ? <Button variant="destructive" onClick={() => abortRef.current?.abort()}><Square className="h-4 w-4" /> Stop</Button>
              : <Button onClick={generate} disabled={!script.trim()}>Generate (meri key se)</Button>}
          </div>
          <p className="text-xs text-muted-foreground">Har scene ka kharcha aap ke Fal.ai account se katega. Lambi movie = zyada scenes = zyada kharcha. Tab khula rakhein.</p>
        </section>

        {scenes.length > 0 && (
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <div className="flex justify-between text-sm"><span>{label || `${scenes.length} scenes tayyar`}</span><span>Scene {done} / {scenes.length} complete</span></div>
            <Progress value={(done / scenes.length) * 100} />
            <ol className="max-h-80 space-y-1 overflow-auto text-sm">
              {scenes.map((s, i) => (
                <li key={i} className="flex gap-2"><span className="w-16 shrink-0 text-muted-foreground">#{i + 1} {s.status === "done" ? "✅" : s.status === "working" ? "⏳" : s.status === "error" ? "❌" : "•"}</span><span className="line-clamp-2">{s.error ?? s.text}</span></li>
              ))}
            </ol>
          </section>
        )}

        {movie && (
          <section className="space-y-3 rounded-xl border border-primary bg-card p-5">
            <video src={movie} controls className="w-full rounded-lg" />
            <Button asChild><a href={movie} download="no-quit-ai-movie.mp4"><Download className="h-4 w-4" /> Download Movie</a></Button>
          </section>
        )}
      </div>
    </main>
  );
}
