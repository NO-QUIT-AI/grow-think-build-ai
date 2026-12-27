import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileDown,
  Loader2,
  Monitor,
  Save,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { validateStudioCode, type StudioContext } from "@/lib/studio-edit";
const StudioCodeEditor = lazy(() => import("./StudioCodeEditor"));
import { supabase } from "@/integrations/supabase/client";
import { downloadHtmlAsPdf } from "@/lib/html-pdf";
import { downloadHtmlAsPng } from "@/lib/html-png";
import { ImageDown } from "lucide-react";
import { ViralVideoButton } from "@/components/nova/ViralVideoButton";
import { ProVideoButtons } from "@/components/nova/ProVideoButtons";
import { liveUrls } from "@/components/nova/BuildDomain";
import { useExternalRead } from "@/lib/use-heavy-read";
import { useHeavyMirror } from "@/lib/use-heavy-mirror";
import { BuildVersions } from "./BuildVersions";
import { previewHtml } from "@/lib/preview-html";
import { studioPreviewKey, studioPreviewSource, type DebouncedPreview } from "@/lib/studio-preview";

type Memory = {
  id: string;
  prompt: string;
  project_type: string;
  code: string;
  summary: string;
  blueprint: Record<string, unknown>;
  version: number;
  created_at: string;
  subdomain: string | null;
};

export function StudioPanel({
  userId,
  refreshKey,
  activeMemoryId,
  onMemorySaved,
  onContextChanged,
}: {
  userId: string;
  refreshKey: number;
  activeMemoryId: string | null;
  onMemorySaved: () => void;
  onContextChanged: (context: StudioContext) => void;
}) {
  const mirrorHeavy = useHeavyMirror();
  const [memories, setMemories] = useState<Memory[]>([]);
  const [activeId, setActiveId] = useState<string | null>(activeMemoryId);
  const [code, setCode] = useState("");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  // Unsaved drafts per build — switch/refresh par code gayab nahi hoga.
  const draftsRef = useRef<Record<string, string>>({});
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update(); mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const readExternal = useExternalRead(userId);
  useEffect(() => {
    let active = true;
    void (async () => {
      let rows = await readExternal<Memory>("memories");
      if (!rows) {
        const { data, error } = await supabase
          .from("memories")
          .select("id, prompt, project_type, code, summary, blueprint, version, created_at, subdomain")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        if (error && active) setLoadError("Studio load nahi hua. Dobara try karein.");
        rows = (data as unknown as Memory[]) ?? [];
      }
      if (active && rows.length) { setLoadError(""); setMemories(rows); }
      else if (active) setMemories(rows);
    })();
    return () => { active = false; };
  }, [userId, refreshKey, retryKey, readExternal]);

  useEffect(() => {
    if (activeMemoryId) setActiveId(activeMemoryId);
  }, [activeMemoryId]);

  const active = useMemo(
    () => memories.find((m) => m.id === activeId) ?? memories[0] ?? null,
    [memories, activeId],
  );

  useEffect(() => {
    if (active) setCode(draftsRef.current[active.id] ?? active.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);
  useEffect(() => {
    // Bahar se naya saved code aaye aur draft na ho to editor update karo.
    if (active && draftsRef.current[active.id] === undefined) setCode(active.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.code]);
  const dirty = !!active && code !== active.code;
  function changeCode(next: string) {
    setCode(next);
    if (active) {
      if (next === active.code) delete draftsRef.current[active.id];
      else draftsRef.current[active.id] = next;
    }
  }
  // Preview debounce: har keystroke par iframe reload/flicker band.
  // Entry/build-switch renders immediately (round-2 retest 2026-12-27:
  // blank preview on entry until editor click, blank on edit until
  // Save — iframe first mounted with empty srcDoc and srcDoc-only
  // updates did not reliably reload it; see studio-preview.ts).
  const [debouncedPreview, setDebouncedPreview] = useState<DebouncedPreview>({ buildId: "", code: "" });
  const [editorKey, setEditorKey] = useState(0);
  useEffect(() => {
    if (!active || !code) return;
    if (debouncedPreview.buildId !== active.id || !debouncedPreview.code) {
      setDebouncedPreview({ buildId: active.id, code });
      return;
    }
    if (debouncedPreview.code === code) return;
    const t = window.setTimeout(() => setDebouncedPreview({ buildId: active.id, code }), 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, active?.id]);

  useEffect(() => {
    if (active?.project_type === "website") onContextChanged({ memoryId: active.id, code });
  }, [active?.id, code]);

  const html = active?.project_type === "website" ? code : "";
  const previewSource = studioPreviewSource(active?.id ?? null, html, debouncedPreview);

  // Har website build ka apna live link: agar subdomain nahi hai to abhi bana do.
  const [publishing, setPublishing] = useState(false);
  async function ensureSubdomain(): Promise<string | null> {
    if (!active || active.project_type !== "website") return null;
    if (active.subdomain) return active.subdomain;
    setPublishing(true);
    const { data, error } = await supabase.rpc("publish_build", { _build_id: active.id });
    setPublishing(false);
    if (error || !data) return null;
    mirrorHeavy({ table: "memories", operation: "upsert", ids: [active.id] });
    const sub = data as string;
    setMemories((prev) => prev.map((m) => (m.id === active.id ? { ...m, subdomain: sub } : m)));
    return sub;
  }
  // Live publish sirf user click par — Studio khulte hi auto-publish nahi.
  const liveLink = active?.subdomain ? liveUrls(active.subdomain).share : "";

  async function save() {
    if (!active || !dirty) return;
    const invalid = validateStudioCode(code);
    if (invalid) { toast.error(invalid); return; }
    setSaving(true);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/studio", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: JSON.stringify({ action: "file_edit", memoryId: active.id, code, expected: active.code }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Save failed (${response.status})`);
      savedCode(result.code, result.canUndo);
      toast.success("Code saved");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save"); }
    finally { setSaving(false); }
  }

  function savedCode(next: string, canUndo: boolean) {
    if (!active) return;
    delete draftsRef.current[active.id];
    setCode(next); setDebouncedPreview({ buildId: active.id, code: next });
    // Remount editor + preview so a restore/save can never leave stale code
    // on screen that a later Save would write back over the restored version.
    setEditorKey((k) => k + 1); setReloadKey((k) => k + 1);
    // Keep the real server history in local state (never fake ["saved"]);
    // onMemorySaved refetches the authoritative blueprint/history.
    setMemories((prev) => prev.map((m) => m.id === active.id ? { ...m, code: next } : m));
    void canUndo;
    onMemorySaved();
  }

  function openInTab() {
    if (!html) return;
    const blob = new Blob([html], { type: "text/html" });
    window.open(URL.createObjectURL(blob), "_blank", "noopener");
  }

  function download() {
    if (!html) return;
    const blob = new Blob([html], { type: "text/html" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${fileBase()}.html`;
    link.click();
  }

  /** Detects a CV/resume build so we can offer a PDF export. */
  const isCv = /\b(cv|resume|curriculum\s*vitae)\b/i.test(
    `${active?.prompt ?? ""} ${html.slice(0, 3000)}`,
  );

  /** Builds a clean file name — person ka naam CV me, warna prompt se. */
  function fileBase() {
    const heading = html.match(/<h1[^>]*>([^<]{2,60})<\/h1>/i)?.[1];
    const raw = (heading || active?.prompt || "build").replace(/&[a-z]+;/gi, " ");
    const slug =
      raw
        .replace(/[^a-zA-Z0-9\s-]/g, " ")
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .join("-") || "build";
    return isCv ? `${slug}-CV` : slug;
  }

  /** Seedha PDF download — preview jaisa hi design, koi printer dialog nahi. */
  async function downloadPdf() {
    if (!html) return;
    setPdfBusy(true);
    try {
      await downloadHtmlAsPdf(html, `${fileBase()}.pdf`);
      toast.success("PDF downloaded");
    } catch {
      toast.error("Couldn't create PDF");
    } finally {
      setPdfBusy(false);
    }
  }

  const [pngBusy, setPngBusy] = useState(false);
  /** App ya logo build ko PNG image me download karta hai. */
  async function downloadPng() {
    if (!html) return;
    setPngBusy(true);
    try {
      await downloadHtmlAsPng(html, `${fileBase()}.png`, device === "mobile" ? 420 : 1280);
      toast.success("PNG downloaded");
    } catch {
      toast.error("Couldn't create PNG");
    } finally {
      setPngBusy(false);
    }
  }

  /** Puri build ko index.html + style.css + script.js ke ZIP me export karta hai. */
  async function downloadZip() {
    if (!html) return;
    const { default: JSZip } = await import("jszip");
    const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)]
      .map((m) => m[1])
      .join("\n\n");
    const scripts = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
      .map((m) => m[1])
      .join("\n\n");

    let page = html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/gi, "");
    if (styles.trim() && /<\/head>/i.test(page)) {
      page = page.replace(/<\/head>/i, '  <link rel="stylesheet" href="style.css" />\n</head>');
    }
    if (scripts.trim() && /<\/body>/i.test(page)) {
      page = page.replace(/<\/body>/i, '  <script src="script.js"></script>\n</body>');
    }

    const zip = new JSZip();
    zip.file("index.html", page);
    if (styles.trim()) zip.file("style.css", styles);
    if (scripts.trim()) zip.file("script.js", scripts);
    zip.file(
      "README.txt",
      `${active?.prompt ?? "NO QUIT AI build"}\n\nMade with NO QUIT AI. Open index.html in a browser.\n`,
    );

    const blob = await zip.generateAsync({ type: "blob" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${fileBase()}.zip`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    toast.success("ZIP downloaded");
  }

  async function copyLink() {
    if (!html) return;
    const sub = await ensureSubdomain();
    if (!sub) {
      toast.error("Couldn't create a live link, please try again");
      return;
    }
    const url = liveUrls(sub).share;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Live link copied", { description: url });
    } catch {
      toast.error("Couldn't copy");
    }
  }


  if (memories.length === 0 && loadError) {
    return (
      <div className="panel mt-2 flex flex-col items-center gap-2 p-8 text-center">
        <p className="text-sm font-medium">{loadError}</p>
        <Button size="sm" onClick={() => setRetryKey((k) => k + 1)}>Retry</Button>
      </div>
    );
  }
  if (memories.length === 0) {
    return (
      <div className="panel mt-2 flex flex-col items-center gap-2 p-8 text-center">
        <Sparkles className="h-6 w-6 text-primary node-pulse" />
        <p className="text-sm font-medium">Studio is empty</p>
        <p className="text-xs text-muted-foreground">
          Chat me kaho: “mere coffee brand ki landing page bana do” — NO QUIT AI yahin live bana kar dikhayegi.
        </p>
      </div>
    );
  }

  return (
    <div className="studio-workspace flex min-h-0 flex-1 flex-col gap-3">
      <div className="panel flex flex-wrap items-center gap-2 p-2">
        <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0">
          {memories.map((memory) => (
            <button
              key={memory.id}
              onClick={() => setActiveId(memory.id)}
              className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs transition ${
                memory.id === active?.id
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border bg-secondary text-muted-foreground"
              }`}
            >
              {memory.project_type} · {memory.prompt.slice(0, 22)}
              {memory.prompt.length > 22 ? "…" : ""}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <div className="flex rounded-xl border border-border bg-secondary p-0.5">
            <Button
              variant={device === "mobile" ? "secondary" : "ghost"}
              size="icon"
              className="h-7 w-7"
              aria-label="Mobile preview"
              onClick={() => setDevice("mobile")}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant={device === "desktop" ? "secondary" : "ghost"}
              size="icon"
              className="h-7 w-7"
              aria-label="Desktop preview"
              onClick={() => setDevice("desktop")}
            >
              <Monitor className="h-3.5 w-3.5" />
            </Button>
          </div>
          {active?.project_type === "website" && (
            <>
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Open preview" onClick={openInTab}>
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Download HTML" onClick={download}>
                <Download className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      {active?.project_type === "website" && html && (
        <div className="panel flex items-center gap-2 p-2">
          <span className="shrink-0 text-xs font-medium text-muted-foreground">Live URL:</span>
          <input
            readOnly
            value={liveLink || (publishing ? "Creating link…" : "")}
            aria-label="Live URL"
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 font-mono text-xs text-primary outline-none"
          />
          {liveLink ? (
          <Button size="sm" variant="secondary" className="h-8 gap-1 text-xs" onClick={() => window.open(liveLink, "_blank", "noopener")}>
            <ExternalLink className="h-3.5 w-3.5" /> Visit
          </Button>) : (
          <Button size="sm" className="h-8 gap-1 text-xs" disabled={publishing} onClick={() => void ensureSubdomain()}>
            {publishing ? "Publishing…" : "Publish live link"}
          </Button>)}
          <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs" disabled={!liveLink} onClick={() => void copyLink()}>
            <Copy className="h-3.5 w-3.5" /> Copy
          </Button>
        </div>
      )}

      {active?.project_type === "website" && html && (
        <div className="flex flex-wrap gap-2">
          {isCv && (
            <Button
              size="sm"
              className="btn-green h-9 flex-1 gap-1.5 rounded-xl text-xs sm:flex-none"
              disabled={pdfBusy}
              onClick={() => void downloadPdf()}
            >
              <FileDown className="h-4 w-4" /> Download PDF
            </Button>
          )}
          <Button
            size="sm"
            className="btn-green h-9 flex-1 gap-1.5 rounded-xl text-xs sm:flex-none"
            onClick={() => void downloadZip()}
          >
            <FileArchive className="h-4 w-4" /> Download ZIP
          </Button>
          <Button
            size="sm"
            className="btn-green h-9 flex-1 gap-1.5 rounded-xl text-xs sm:flex-none"
            disabled={pngBusy}
            onClick={() => void downloadPng()}
          >
            <ImageDown className="h-4 w-4" /> {pngBusy ? "..." : "Download PNG"}
          </Button>
          <ViralVideoButton html={html} title={(active?.summary || active?.prompt || "my app").slice(0, 60)} memoryId={active?.id} />
          <Button
            size="sm"
            variant="outline"
            className="h-9 flex-1 gap-1.5 rounded-xl border-primary/40 text-xs sm:flex-none"
            onClick={() => void copyLink()}
          >
            <Copy className="h-4 w-4" /> Copy Link
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-9 flex-1 gap-1.5 rounded-xl border-primary/40 text-xs sm:flex-none"
            onClick={openInTab}
          >
            <ExternalLink className="h-4 w-4" /> Preview
          </Button>
          <ProVideoButtons title={(active?.summary || active?.prompt || "my app").slice(0, 80)} />
        </div>
      )}


      {active?.project_type !== "website" ? (
        <div className="panel flex-1 overflow-auto p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Code2 className="h-4 w-4 text-primary" /> Blueprint / Data
          </h3>
          <pre className="rounded-xl bg-secondary p-3 text-xs text-muted-foreground">
            {(() => { try { return JSON.stringify(active?.blueprint ?? JSON.parse(active?.code || "{}"), null, 2); } catch { return active?.code || "{}"; } })()}
          </pre>
        </div>
      ) : (
        <Group orientation={isMobile ? "vertical" : "horizontal"} className="panel min-h-0 flex-1 overflow-hidden p-1">
          <Panel defaultSize={isMobile ? "55" : "50"} minSize="25" className="flex min-h-0 min-w-0 flex-col">
            <div className="mb-2 flex flex-wrap items-center gap-2 px-2 pt-1">
              <span className="mr-auto text-xs font-medium text-muted-foreground">Code Editor{dirty ? " · Unsaved" : ""}</span>
              {active && <BuildVersions memoryId={active.id} disabled={saving || dirty} onRestored={(html) => savedCode(html, true)} />}
              <Button
                size="sm"
                className="h-7 shrink-0 gap-1 text-xs"
                disabled={saving || !dirty}
                title={dirty ? "Save changes" : "No unsaved changes"}
                onClick={() => void save()}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save
              </Button>
            </div>
            {active && <Suspense fallback={<div className="flex min-h-[280px] flex-1 items-center justify-center md:min-h-[440px]"><Loader2 className="animate-spin" /></div>}>
              <StudioCodeEditor key={`${active.id}-${editorKey}`} memoryId={active.id} code={code} baseCode={active.code} onChange={changeCode} canUndo={Array.isArray(active.blueprint?.["studio_history"]) && active.blueprint["studio_history"].length > 0} onSaved={savedCode} />
            </Suspense>}
          </Panel>
          <Separator className={isMobile ? "my-1 h-1 w-full rounded-full bg-border transition hover:bg-primary" : "mx-1 w-1 rounded-full bg-border transition hover:bg-primary"} />
          <Panel defaultSize={isMobile ? "45" : "50"} minSize="25" className="flex min-h-0 min-w-0 flex-col">
            <div className="mb-2 flex items-center justify-between px-2 pt-1">
              <span className="text-xs font-medium text-muted-foreground">Live Preview</span>
              <div className="flex items-center gap-1">
                <div className={`h-2 w-2 rounded-full ${html ? "bg-green-500" : "bg-muted-foreground"}`} />
                <span className="text-[10px] text-muted-foreground">{html ? "Live" : "Empty"}</span>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
              <div className={device === "mobile" ? "h-full w-full max-w-[390px]" : "h-full w-full"}>
                {previewSource ? (
                  <iframe
                    // Key includes a content hash: every debounced
                    // preview change remounts/reloads the iframe instead
                    // of relying on a srcDoc-only update (blank preview).
                    key={studioPreviewKey(active?.id ?? null, reloadKey, previewSource)}
                    title={active?.prompt ?? "Live preview"}
                    srcDoc={previewHtml(previewSource)}
                    sandbox="allow-scripts allow-forms allow-popups"
                    className="h-full min-h-[240px] w-full bg-white"
                  />
                ) : (
                  <div className="flex h-full min-h-[240px] w-full items-center justify-center bg-white">
                    <Loader2 className="animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </Group>
      )}

      <div className="flex items-center gap-2 px-1 pb-1 text-xs text-muted-foreground">
        <Check className="h-3.5 w-3.5 text-primary" />
        <span>
          Saving changes in Studio updates this build. To create a new version, use Improve in the Builds tab.
        </span>
      </div>
    </div>
  );
}
