import { readCache, writeCache, removeCache } from "@/lib/local-cache";
import { useExternalRead } from "@/lib/use-heavy-read";
import { messageCacheKey } from "@/lib/paid-video-rules";
import { ToolsMenu, CHAT_ACTION_EVT, OPEN_TOOLS_EVT } from "@/components/nova/ToolsMenu";
import { GitHubChatAction } from "@/components/nova/GitHubChatAction";
import { ChatProjectCard } from "@/components/nova/ChatProjectCard";
import { decodeProjectTurn, encodeProjectTurn } from "@/lib/project-card";
import { isGitHubConnectRequest } from "@/lib/github-chat-intent";
import { isVercelApiRequest } from "@/lib/vercel-api-setup";
import { VercelApiCard } from "@/components/nova/VercelApiCard";
import { detectSpeechLang } from "@/lib/voice-transcript";
import { backupToWorker } from "@/lib/worker-backup";
import type { StudioContext } from "@/lib/studio-edit";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUp,
  Brain,
  Copy,
  ThumbsUp,
  ThumbsDown,
  Download,
  ImagePlus,
  Loader2,
  Menu,

  Mic,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { composeVoiceText, finalTranscript, getSpeechRecognition, SILENCE_MS, type SpeechRecognitionLike } from "@/lib/voice-turn";
import { useLanguage } from "@/i18n/LanguageContext";
import { homeAuthTexts } from "@/i18n/home-auth";
import type { TranslationKey } from "@/i18n/translations";
import { paintingFromPollinations, paintingFromSpace } from "@/lib/free-painting";
import { ButtonWithGuide } from "@/components/nova/ButtonWithGuide";
import { GUIDE_EVT, GUIDE_ID_PREFIX, isGuideMessageId, saveGuideFeedback } from "@/lib/guide-agent";
import { GenesisUsage, GenesisToolApproval } from "@/components/nova/GenesisUpgrade";
import { canAutoResume, isAutoResume, MAX_AUTO_RESUMES, RESUME_TEXT, resumeDelayMs, taskParts } from "@/lib/chat-resume";
import { isBuildRequest, liveBuildCode, readBuildStream, type BuildActivity } from "@/lib/build-activity";
import { useHeavyMirror } from "@/lib/use-heavy-mirror";

const VOICE_CACHE_KEY = "nqai_voice_cache";
function voiceKey(q: string, lang: string) {
  return `${lang}::${q.toLowerCase().trim()}`;
}
function loadVoiceCache(userId: string): Record<string, string> {
  return readCache<Record<string, string>>(`${VOICE_CACHE_KEY}_${userId}`) ?? {};
}
function readVoiceCache(q: string, lang: string, userId: string): string | null {
  if (typeof window === "undefined") return null;
  return loadVoiceCache(userId)[voiceKey(q, lang)] ?? null;
}
function writeVoiceCache(q: string, lang: string, answer: string, userId: string) {
  if (typeof window === "undefined") return;
  const cache = loadVoiceCache(userId);
  cache[voiceKey(q, lang)] = answer;
  const keys = Object.keys(cache);
  for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete cache[k];
  try {
    writeCache(`${VOICE_CACHE_KEY}_${userId}`, cache);
  } catch {
    /* storage full */
  }
}

const TOOL_LABELS: Record<string, TranslationKey> = {
  "tool-recall_knowledge": "toolRecall",
  "tool-save_knowledge": "toolSave",
  "tool-create_domains": "toolDomains",
  "tool-create_app_blueprint": "toolBlueprint",
  "tool-build_website": "toolWebsite",
  "tool-website_start": "toolWebsite",
  "tool-website_finish": "toolWebsite",
};

const SUGGESTION_KEYS: TranslationKey[] = ["chatSuggestionBackgroundRemover", "chatSuggestionBusinessCard", "chatSuggestionInvoice", "chatSuggestionWhatsappOrder", "chatSuggestionQrMenu", "chatSuggestionDomain", "chatSuggestionApp", "chatSuggestionCv", "chatSuggestionLogo"];

// Guide Agent quick actions: hover tooltip + click par Genesis guide message.
// Naya guided button = bas yahan ek entry add karo.
const GUIDE_ACTIONS = [
  {
    label: "Add custom domain",
    tooltipText: "Connect your own domain to a Vercel project and get the DNS records",
    guideMessage:
      "Send your domain name (for example noquitai.com) and your project name. I will add it on Vercel and give you the DNS records (A record 76.76.21.21, CNAME cname.vercel-dns.com) to set at your domain provider.",
    prefill: "Add my domain [domain-name] to project [project-name]",
  },
  {
    label: "Domain setup wizard",
    tooltipText: "Full flow: check project → add domain → verify DNS is live",
    guideMessage:
      "This is the full flow: I will check your project, add the domain, then check DNS and tell you whether it is live. Let's start — what is your domain name?",
    prefill: "Start domain setup. My domain is: ",
  },
];

type Thread = { id: string; title: string; updated_at: string };

function PhotoQueueWait({ waitSeconds }: { waitSeconds: number }) {
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  const [left, setLeft] = useState(waitSeconds);
  useEffect(() => {
    setLeft(waitSeconds);
    const timer = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(timer);
  }, [waitSeconds]);
  return (
    <p className="mb-2 rounded-xl border border-border bg-secondary px-3 py-2 text-xs text-primary">
      {left > 0
        ? tx.chatPhotoWaitSecs.replace("{seconds}", String(left))
        : tx.chatPhotoWait}
    </p>
  );
}

function FreeImage({ urls, prompt }: { urls: string[]; prompt: string }) {
  const [spaceUrl, setSpaceUrl] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setWaiting(true);
    setSpaceUrl(null);
    void paintingFromSpace(prompt, controller.signal)
      .catch(() => paintingFromPollinations(prompt, controller.signal))
      .then(url => { if (!controller.signal.aborted) setSpaceUrl(url); })
      .catch(() => undefined)
      .finally(() => { if (!controller.signal.aborted) setWaiting(false); });
    return () => controller.abort();
  }, [prompt]);
  return <FreeImageView key={waiting ? "waiting" : spaceUrl ?? "backup"} urls={spaceUrl ? [spaceUrl, ...urls] : urls} prompt={prompt} waiting={waiting} />;
}

function FreeImageView({ urls, prompt, waiting }: { urls: string[]; prompt: string; waiting?: boolean }) {
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  const [idx, setIdx] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = urls[idx];
  useEffect(() => {
    if (waiting || loaded || failed) return;
    const timer = setTimeout(() => {
      if (idx + 1 < urls.length) { setRetrying(true); setIdx(idx + 1); }
      else setFailed(true);
    }, 25_000);
    return () => clearTimeout(timer);
  }, [waiting, loaded, failed, idx, urls.length]);
  function onFail() {
    if (idx + 1 >= urls.length) { setFailed(true); return; }
    setRetrying(true);
    setTimeout(() => { setIdx((n) => n + 1); }, 2000);
  }
  if (waiting) {
    return (
      <div className="mb-3 flex aspect-square w-full max-w-sm animate-pulse items-center justify-center rounded-xl border border-border bg-secondary text-xs text-primary">
        {tx.chatImageCreating}
      </div>
    );
  }
  async function download() {
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `noquit-ai-image-${Date.now()}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }
  return (
    <div className="mb-3 space-y-2">
      {!loaded && !failed && (
        <div className="flex aspect-square w-full max-w-sm animate-pulse items-center justify-center rounded-xl border border-border bg-secondary text-xs text-primary">
          {retrying ? tx.chatImageRetry : tx.chatImageCreating}
        </div>
      )}
      {failed ? (
        <p className="text-xs text-destructive">{tx.chatImageFailed}</p>
      ) : (
        <img
          key={url}
          src={url}
          alt={prompt}
          onLoad={() => setLoaded(true)}
          onError={onFail}
          className={loaded ? "w-full max-w-sm rounded-xl border border-border" : "hidden"}
        />
      )}
      {loaded && (
        <Button type="button" size="sm" onClick={() => void download()} className="btn-green">
          Download Image
        </Button>
      )}
    </div>
  );
}

function messageText(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

function formatDate(value: string) {
  const d = new Date(value);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "2-digit" });
}

// Phone photos are huge; shrink them in the browser so the upload never fails.
async function compressImage(file: File, maxSide = 1600, quality = 0.85) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("decode failed"));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  if (scale === 1 && file.size <= 2 * 1024 * 1024) return dataUrl;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

async function downloadDataUrl(dataUrl: string, filename: string, failMessage: string) {
  try {
    // data: URLs are blocked/ignored by many mobile browsers; a Blob URL downloads reliably.
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch {
    toast.error(failMessage);
  }
}

export function ChatPanel({
  userId,
  onWorkChanged,
  studioContext,
  onOpenStudio,
  onBuildStart,
  onBuildActivity,
}: {
  userId: string;
  onWorkChanged: () => void;
  studioContext: StudioContext | null;
  onOpenStudio: (id: string) => void;
  onBuildStart?: (() => void) | undefined;
  onBuildActivity?: ((activity: BuildActivity) => void) | undefined;
}) {
  const { t } = useLanguage();
  const mirrorHeavy = useHeavyMirror();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    const openTools = () => setHistoryOpen(true);
    window.addEventListener(OPEN_TOOLS_EVT, openTools);
    return () => window.removeEventListener(OPEN_TOOLS_EVT, openTools);
  }, []);
  // null = draft (naya chat jo abhi save nahi hua)
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [initialMessages, setInitialMessages] = useState<UIMessage[]>([]);
  const [threadKey, setThreadKey] = useState(() => `draft-${Date.now()}`);
  const [loadingThread, setLoadingThread] = useState(false);

  const threadsKey = `nqai_cached_threads_${userId}`;
  const readExternal = useExternalRead(userId);
  const loadThreads = useCallback(async () => {
    const cached = readCache<Thread[]>(threadsKey);
    if (cached) setThreads(cached);
    const external = await readExternal<Thread>("threads");
    if (external) {
      setThreads(external);
      return external;
    }
    const { data, error } = await supabase
      .from("conversations")
      .select("id, title, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) return cached ?? [];
    const rows = (data ?? []) as Thread[];
    setThreads(rows);
    return rows;
  }, [userId, threadsKey, readExternal]);

  useEffect(() => {
    if (threads.length) writeCache(threadsKey, threads);
  }, [threads, threadsKey]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const startNewChat = useCallback(() => {
    setConversationId(null);
    setInitialMessages([]);
    setThreadKey(`draft-${Date.now()}`);
    setHistoryOpen(false);
  }, []);

  const openThread = useCallback(async (id: string) => {
    setHistoryOpen(false);
    const cachedMsgs = readCache<UIMessage[]>(messageCacheKey(userId, id));
    if (cachedMsgs) {
      setInitialMessages(cachedMsgs);
      setConversationId(id);
      setThreadKey(id);
    } else setLoadingThread(true);
    let rows = await readExternal<{ id: string; role: string; content: string }>("messages", id);
    if (!rows) {
      const { data, error: msgError } = await supabase
        .from("messages")
        .select("id, role, content")
        .eq("conversation_id", id)
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (msgError) { setLoadingThread(false); return; }
      rows = data;
    }
    const fresh: UIMessage[] = (rows ?? []).map((row) => {
        const saved = row.role === "assistant" ? decodeProjectTurn(row.content) : { text: row.content, projects: [], reviews: [] };
        const parts: UIMessage["parts"] = [{ type: "text", text: saved.text }];
        for (const memoryId of saved.projects) parts.push({ type: "data-project", data: { memoryId } });
        for (const previewId of saved.reviews) parts.push({ type: "data-review", data: { previewId } });
        return { id: row.id, role: row.role as UIMessage["role"], parts };
      });
    writeCache(messageCacheKey(userId, id), fresh);
    // Only remount the thread when the server has something the cache lacked.
    const changed = !cachedMsgs || cachedMsgs.length !== fresh.length;
    if (changed) {
      setInitialMessages(fresh);
      setConversationId(id);
      setThreadKey(cachedMsgs ? `${id}-${fresh.length}` : id);
    }
    setLoadingThread(false);
  }, [userId]);

  // Pehla message bhejte hi chat save ho jati hai.
  const ensureConversation = useCallback(
    async (firstMessage: string) => {
      const title = firstMessage.slice(0, 48) || t("newChat");
      const { data: created, error } = await supabase
        .from("conversations")
        .insert({ user_id: userId, title })
        .select("id, title, updated_at")
        .single();
      if (!error && created) backupToWorker("conversation", { ...created, user_id: userId });
      if (error || !created) {
        toast.error(t("chatSaveFailed"));
        return null;
      }
      mirrorHeavy({ table: "conversations", operation: "upsert", ids: [created.id] });
      setThreads((prev) => [created as Thread, ...prev]);
      setConversationId(created.id);
      return created.id;
    },
    [userId, t],
  );

  async function deleteThread(id: string) {
    await supabase.from("messages").delete().eq("conversation_id", id);
    const { error } = await supabase.from("conversations").delete().eq("id", id);
    if (error) {
      toast.error(t("chatDeleteFailed"));
      return;
    }
    mirrorHeavy({ table: "conversations", operation: "delete", ids: [id] });
    removeCache(messageCacheKey(userId, id));
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      writeCache(threadsKey, next);
      return next;
    });
    if (conversationId === id) startNewChat();
    toast.success(t("chatDeleted"));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-2 flex items-center gap-2">
        <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs" aria-label={t("history")}>
              <Menu className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" overlayClassName="bg-background/60 backdrop-blur-sm motion-reduce:animate-none" className="w-[85vw] max-w-sm border-r border-border/50 bg-background/70 p-0 backdrop-blur-xl duration-300 motion-reduce:animate-none">
            <SheetHeader className="sr-only">
              <SheetTitle>All Tools</SheetTitle>
            </SheetHeader>
            <ToolsMenu onNewChat={startNewChat} onClose={() => setHistoryOpen(false)} history={
            <div className="max-h-[50vh] overflow-y-auto p-1">
              {threads.length === 0 && (
                <p className="px-2 py-4 text-xs text-muted-foreground">{t("noSavedChats")}</p>
              )}
              {threads.map((thread) => (
                <div
                  key={thread.id}
                  className={`mb-1 flex items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-secondary ${
                    thread.id === conversationId ? "bg-secondary" : ""
                  }`}
                >
                  <button
                    onClick={() => void openThread(thread.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-xs font-medium">{thread.title}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {formatDate(thread.updated_at)}
                    </span>
                  </button>
                  <button
                    aria-label={t("deleteChat")}
                    onClick={() => void deleteThread(thread.id)}
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            } />
          </SheetContent>
        </Sheet>

        <div className="flex-1" />

        <Button size="sm" className="btn-green gap-1.5 text-xs" onClick={startNewChat}>
          <Plus className="h-4 w-4" /> {t("newChat")}
        </Button>
      </div>

      {loadingThread ? (
        <div className="flex flex-1 items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("chatLoading")}
        </div>
      ) : (
        <ChatThread
          key={threadKey}
          userId={userId}
          conversationId={conversationId}
          ensureConversation={ensureConversation}
          initialMessages={initialMessages}
          onWorkChanged={onWorkChanged}
          studioContext={studioContext}
          onOpenStudio={onOpenStudio}
          onBuildStart={onBuildStart}
          onBuildActivity={onBuildActivity}
          onTouched={(id) =>
            setThreads((prev) =>
              prev.map((t) => (t.id === id ? { ...t, updated_at: new Date().toISOString() } : t)),
            )
          }
        />
      )}
    </div>
  );
}

function ChatThread({
  userId,
  conversationId,
  ensureConversation,
  initialMessages,
  onWorkChanged,
  onTouched,
  studioContext,
  onOpenStudio,
  onBuildStart,
  onBuildActivity,
}: {
  userId: string;
  conversationId: string | null;
  ensureConversation: (firstMessage: string) => Promise<string | null>;
  initialMessages: UIMessage[];
  onWorkChanged: () => void;
  onTouched: (id: string) => void;
  studioContext: StudioContext | null;
  onOpenStudio: (id: string) => void;
  onBuildStart?: (() => void) | undefined;
  onBuildActivity?: ((activity: BuildActivity) => void) | undefined;
}) {
  const { lang, t } = useLanguage();
  const tx = homeAuthTexts(lang);
  const mirrorHeavy = useHeavyMirror();
  const [input, setInput] = useState("");
  const [buildRequest, setBuildRequest] = useState<{ id: string; prompt: string; start: number } | null>(null);
  const [attached, setAttached] = useState<string | null>(null);
  const [imageMode,setImageMode]=useState<"analyze"|"edit">("analyze");
  const planRef=useRef<string|null>(null);
  const costRef=useRef<string|null>(null);
  const [usageRevision,setUsageRevision]=useState(0);
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<{ id: string; before: string; after: string; prompt: string }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const composerPlaceholder = attached ? t("imageInstruction") : t("askNewQuestion");
  const bottomRef = useRef<HTMLDivElement>(null);
  const convRef = useRef<string | null>(conversationId);
  const [voiceListening, setVoiceListening] = useState(false);
  const activeComposerPlaceholder = voiceListening ? t("voiceTypingListening") : composerPlaceholder;
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");
  const voiceTranscriptRef = useRef("");
  const voiceTimerRef = useRef<number | null>(null);
  const voiceStartRef = useRef<() => void>(() => {});
  const voiceSubmitRef = useRef<(text: string) => void>(() => {});
  const [githubOpen, setGithubOpen] = useState(false);
  const [vercelOpen, setVercelOpen] = useState(false);
  useEffect(() => {
    const textarea = composerRef.current;
    if (!textarea) return;
    const resize = () => {
      const value = textarea.value;
      // Measure the wrapped placeholder too, including on narrow phones.
      if (!value) textarea.value = activeComposerPlaceholder;
      textarea.style.height = "0px";
      textarea.style.height = `${Math.min(160, Math.max(44, textarea.scrollHeight + 2))}px`;
      textarea.value = value;
    };
    resize();
    let width = textarea.clientWidth;
    const observer = new ResizeObserver(() => {
      if (textarea.clientWidth === width) return;
      width = textarea.clientWidth;
      resize();
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [input, activeComposerPlaceholder]);
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ prefill?: string; voice?: boolean; github?: boolean }>).detail;
      if (d?.prefill) setInput(d.prefill);
      if (d?.voice) voiceStartRef.current();
      if (d?.github) setGithubOpen(true);
    };
    window.addEventListener(CHAT_ACTION_EVT, h);
    return () => window.removeEventListener(CHAT_ACTION_EVT, h);
  }, []);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const voiceQuestionRef = useRef("");

  // AI jawab ko awaaz me sunao (browser ka speechSynthesis).
  function speak(id: string, text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error(t("voiceTypingUnsupported"));
      return;
    }
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = { en: "en-US", ur: "ur-PK", hi: "hi-IN", ar: "ar-SA" }[lang] ?? "en-US";
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  }

  useEffect(
    () => () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
    [],
  );

  useEffect(() => {
    if (conversationId) convRef.current = conversationId;
  }, [conversationId]);

  async function pickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("imageOnly"));
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error(tx.chatImageType);
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      toast.error(t("imageTooLarge"));
      return;
    }
    try {
      // Small files (e.g. logos) keep their original bytes/transparency;
      // big phone photos are compressed in the browser so they fit.
      setAttached(
        file.size <= 1_400_000
          ? await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Image read failed")); reader.readAsDataURL(file); })
          : await compressImage(file),
      );
    } catch {
      toast.error(t("imageLoadFailed"));
    }
  }

  async function runImageEdit(instruction: string) {
    if (!attached || editing) return;
    const before = attached;
    setEditing(true);
    setInput("");
    try {
      const editPrompt = instruction.trim() || "Improve this image and make it clean and professional.";
      let after: string;
      try {
        const { freeImageEdit } = await import("@/lib/free-image-edit");
        after = await freeImageEdit(before, editPrompt);
      } catch (freeErr) {
        const { data: sessionData } = await supabase.auth.getSession();
        const res = await fetch("/api/edit-image", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionData.session?.access_token ?? ""}`,
          },
          body: JSON.stringify({ image: before, prompt: instruction, lang }),
        });
        if (!res.ok) throw freeErr;
        const json = (await res.json()) as { image?: string };
        if (!json.image) throw freeErr;
        after = json.image;
      }
      setEdits((prev) => [
        ...prev,
        { id: crypto.randomUUID(), before, after, prompt: instruction },
      ]);
      setAttached(null);
      toast.success(t("imageEdited"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("imageEditFailed"));
    } finally {
      setEditing(false);
    }
  }

  useEffect(() => {
    try {
      const remix = localStorage.getItem("noquit_remix_prompt");
      if (remix) {
        setInput(remix);
        localStorage.removeItem("noquit_remix_prompt");
      }
    } catch {
      /* storage blocked */
    }
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => {const approvedPlanId=planRef.current,costApprovalId=costRef.current;planRef.current=null;costRef.current=null;return {lang,studioContext,conversationId:convRef.current,approvedPlanId,costApprovalId,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone};},
        headers: async () => {
          const { data } = await supabase.auth.getSession();
          return { Authorization: `Bearer ${data.session?.access_token ?? ""}` };
        },
      }),
    [lang, studioContext],
  );

  const resumeRef = useRef(0);
  const [resuming, setResuming] = useState(0);
  const { messages, sendMessage, setMessages, status, error, stop } = useChat({
    experimental_throttle: 100,
    messages: initialMessages,
    transport,
    onFinish: async ({ message, isError, isDisconnect }) => {
      // A dropped connection is not the end of the reply: Chat reconnects and continues below.
      if ((isError || isDisconnect) && canAutoResume(undefined, resumeRef.current)) return;
      if (!isError && !isDisconnect) { resumeRef.current = 0; setResuming(0); }
      setUsageRevision(value=>value+1);
      const text = messageText(message);
      const cacheQ = voiceQuestionRef.current;
      const usedTool = (message.parts ?? []).some((p) => String(p.type).startsWith("tool-"));
      if (cacheQ && text && !usedTool && cacheQ.length <= 500) writeVoiceCache(cacheQ, lang, text, userId);
      voiceQuestionRef.current = "";
      const id = convRef.current;
      // Preserve project/review references; builds stay in Chat until the user chooses an action.
      const projects: string[] = [], reviews: string[] = [];
      for (const part of message.parts ?? []) {
        if (!String(part.type).startsWith("tool-")) continue;
        const out = (part as { output?: { memoryId?: string; saved?: boolean; previewId?: string } }).output;
        if (out?.saved && out.memoryId) projects.push(out.memoryId);
        if (out?.previewId) reviews.push(out.previewId);
      }
      onWorkChanged();
      if ((!text && !projects.length && !reviews.length) || !id) return;
      const __rows = {
        conversation_id: id,
        user_id: userId,
        role: "assistant",
        content: encodeProjectTurn(text, projects, reviews),
      };
      backupToWorker("message", __rows);
      const { data: inserted } = await supabase.from("messages").insert(__rows).select("id");
      if (inserted?.[0]) mirrorHeavy({ table: "messages", operation: "upsert", ids: [inserted[0].id] });
      const { error: touchError } = await supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", id);
      if (!touchError) mirrorHeavy({ table: "conversations", operation: "upsert", ids: [id] });
      onTouched(id);
    },
    onError: (err) => { if (!canAutoResume(err.message, resumeRef.current)) toast.error(err.message || t("aiNoReply")); },
  });

  // Dropped connection or stopped AI stream: reconnect by itself and carry on from the last finished part.
  const sendRef = useRef(sendMessage);
  sendRef.current = sendMessage;
  useEffect(() => {
    if (status !== "error" || !error) return;
    if (!canAutoResume(error.message, resumeRef.current)) { setResuming(0); return; }
    const attempt = resumeRef.current + 1;
    setResuming(attempt);
    let timer = 0;
    const go = () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      cleanup();
      resumeRef.current = attempt;
      void sendRef.current({ text: RESUME_TEXT, metadata: { auto: true } });
    };
    const cleanup = () => { window.clearTimeout(timer); window.removeEventListener("online", go); document.removeEventListener("visibilitychange", go); };
    timer = window.setTimeout(() => { go(); window.addEventListener("online", go); document.addEventListener("visibilitychange", go); }, resumeDelayMs(attempt - 1));
    return cleanup;
  }, [status, error]);

  const busy = status === "submitted" || status === "streaming";
  const submitRef = useRef(submit);
  submitRef.current = submit;
  voiceSubmitRef.current = (text) => { void submit(text); };
  const stopRef = useRef(stop);
  stopRef.current = stop;
  const publishedActivityRef = useRef("");
  useEffect(() => {
    if (!buildRequest) return;
    const stream = readBuildStream(messages.slice(buildRequest.start));
    const fingerprint = JSON.stringify([buildRequest.id, stream, status, error?.message]);
    if (publishedActivityRef.current === fingerprint) return;
    publishedActivityRef.current = fingerprint;
    const timer = window.setTimeout(() => onBuildActivity?.({
      ...buildRequest,
      ...stream,
      status,
      error: error?.message,
      approvePlan: id => { planRef.current = id; void submitRef.current("Approved plan — start now and follow the steps."); },
      approveCost: (id, tool) => { costRef.current = id; void submitRef.current(`Approved cost for ${tool}. Retry exactly the saved tool arguments; do not change them.`); },
      cancel: () => void stopRef.current(),
    }), 0);
    return () => window.clearTimeout(timer);
  }, [buildRequest, messages, status, error, onBuildActivity]);

  // Guide Agent: button click par guide message chat me inject karo (local only).
  const [guideVotes, setGuideVotes] = useState<Record<string, "up" | "down">>({});
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ guideMessage?: string }>).detail;
      if (!d?.guideMessage) return;
      const stamp = Date.now();
      setMessages((prev) => [
        ...prev,
        { id: `${GUIDE_ID_PREFIX}${stamp}`, role: "assistant", parts: [{ type: "text", text: d.guideMessage ?? "" }] },
      ]);
    };
    window.addEventListener(GUIDE_EVT, h);
    return () => window.removeEventListener(GUIDE_EVT, h);
  }, [setMessages]);

  function voteGuide(id: string, vote: "up" | "down", message: string) {
    setGuideVotes((prev) => ({ ...prev, [id]: vote }));
    saveGuideFeedback(id, vote, message);
    toast.success(vote === "up" ? "Thanks! 👍" : "Feedback received — we will improve");
  }

  useEffect(() => {
    const container = bottomRef.current?.parentElement;
    if (container?.getClientRects().length) container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    const id = convRef.current;
    if (id && messages.length && status !== "streaming" && status !== "submitted") {
      writeCache(messageCacheKey(userId, id), messages);
    }
  }, [messages, status, userId]);

  async function submit(text: string) {
    const value = text.trim();
    if (attached && imageMode==="edit") {
      await runImageEdit(value || t("imageInstruction"));
      return;
    }
    if ((!value && !attached) || busy) return;
    resumeRef.current = 0; setResuming(0);
    if (!attached && isVercelApiRequest(value)) {
      setInput(""); setVercelOpen(true);
      setMessages(previous => [...previous, { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: value }] }]);
      return;
    }
    if (!attached && isGitHubConnectRequest(value)) {
      setInput(""); setGithubOpen(true);
      setMessages(previous => [...previous, { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: value }] }]);
      return;
    }
    if (isBuildRequest(value) || (buildRequest && (planRef.current || costRef.current))) {
      const request = { id: `build-${Date.now()}`, prompt: value, start: messages.length };
      setBuildRequest(request);
      onBuildActivity?.({ ...request, status: "submitted", text: "", code: "", steps: [] });
      // Genuine progress remains available in Studio; do not leave the user's Chat.
    }
    if (!attached && !studioContext && readVoiceCache(value, lang, userId)) {
      void askByVoice(value);
      return;
    }
    voiceQuestionRef.current = value;

    setInput("");
    let id = convRef.current;
    if (!id) {
      id = await ensureConversation(value);
      if (!id) {
        if (isBuildRequest(value)) onBuildActivity?.({ id: `build-${Date.now()}`, prompt: value, status: "error", text: "", code: "", steps: [], error: "Conversation could not be saved. Please try again from chat." });
        return;
      }
      convRef.current = id;
    }
    const __rows = {
      conversation_id: id,
      user_id: userId,
      role: "user",
      content: value,
    };
      backupToWorker("message", __rows);
      const { data: inserted } = await supabase.from("messages").insert(__rows).select("id");
      if (inserted?.[0]) mirrorHeavy({ table: "messages", operation: "upsert", ids: [inserted[0].id] });
    const photo=attached;
    setAttached(null);
    void sendMessage({ text: value || "Analyze this screenshot and identify visible bugs.",...(photo?{files:[{type:"file" as const,mediaType:photo.slice(5, photo.indexOf(";")),url:photo}]}:{}) });
  }

  // Voice agent: cache (device par save) me ho to AI call nahi, warna AI se poocho.
  async function askByVoice(question: string): Promise<string> {
    const cached = studioContext ? null : readVoiceCache(question, lang, userId);
    if (cached) {
      setInput("");
      const stamp = Date.now();
      setMessages((prev) => [
        ...prev,
        { id: `vq-${stamp}`, role: "user", parts: [{ type: "text", text: question }] },
        { id: `va-${stamp}`, role: "assistant", parts: [{ type: "text", text: cached }] },
      ]);
      let id = convRef.current;
      if (!id) {
        id = await ensureConversation(question);
        if (id) convRef.current = id;
      }
      if (id) {
        const rows = [
          { conversation_id: id, user_id: userId, role: "user", content: question },
          { conversation_id: id, user_id: userId, role: "assistant", content: cached },
        ];
        backupToWorker("message", rows);
        const { data: inserted } = await supabase.from("messages").insert(rows).select("id");
        if (inserted?.length) mirrorHeavy({ table: "messages", operation: "upsert", ids: inserted.map(row => row.id) });
        onTouched(id);
      }
      return cached;
    }
    // Voice mode: Groq (fallback DeepSeek) — chhota, insaan jaisa jawab.
    setInput("");
    const history = messages.slice(-6).map((m) => ({
      role: m.role === "user" ? ("user" as const) : ("assistant" as const),
      content: m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").slice(0, 800),
    })).filter((m) => m.content.trim());
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch("/api/voice-chat", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
      body: JSON.stringify({ messages: [...history, { role: "user", content: question }], replyLang: detectSpeechLang(question) }),
    }).catch(() => null);
    const answer = res?.ok ? String(((await res.json()) as { text?: string }).text ?? "") : "";
    if (!answer) return t("aiNoReply");
    writeVoiceCache(question, lang, answer, userId);
    const stamp = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `vq-${stamp}`, role: "user", parts: [{ type: "text", text: question }] },
      { id: `va-${stamp}`, role: "assistant", parts: [{ type: "text", text: answer }] },
    ]);
    let cid = convRef.current;
    if (!cid) {
      cid = await ensureConversation(question);
      if (cid) convRef.current = cid;
    }
    if (cid) {
      const rows = [
        { conversation_id: cid, user_id: userId, role: "user", content: question },
        { conversation_id: cid, user_id: userId, role: "assistant", content: answer },
      ];
        backupToWorker("message", rows);
        const { data: inserted } = await supabase.from("messages").insert(rows).select("id");
        if (inserted?.length) mirrorHeavy({ table: "messages", operation: "upsert", ids: inserted.map(row => row.id) });
      onTouched(cid);
    }
    return answer;
  }

  function clearVoiceTimer() {
    if (voiceTimerRef.current !== null) window.clearTimeout(voiceTimerRef.current);
    voiceTimerRef.current = null;
  }

  function completeVoiceTyping(shouldSubmit: boolean) {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    clearVoiceTimer();
    recognitionRef.current = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try { recognition.abort(); } catch { /* already stopped */ }
    setVoiceListening(false);
    const typed = voiceBaseRef.current;
    const dictated = voiceTranscriptRef.current.trim();
    voiceBaseRef.current = "";
    voiceTranscriptRef.current = "";
    if (shouldSubmit && dictated) {
      const value = composeVoiceText(typed, dictated);
      setInput("");
      voiceSubmitRef.current(value);
      return;
    }
    setInput(typed);
    if (shouldSubmit && !dictated) toast.error(t("voiceTypingNoSpeech"));
  }

  function finishVoiceTyping() {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    clearVoiceTimer();
    try { recognition.stop(); } catch { completeVoiceTyping(true); }
  }

  function startVoiceTyping() {
    if (recognitionRef.current || busy || editing) return;
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      toast.error(t("voiceTypingUnsupported"));
      return;
    }
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    voiceBaseRef.current = input;
    voiceTranscriptRef.current = "";
    recognition.lang = { en: "en-US", ur: "ur-PK", hi: "hi-IN", ar: "ar-SA" }[lang] ?? "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      voiceTranscriptRef.current = finalTranscript(voiceTranscriptRef.current, event.results, event.resultIndex);
      setInput(composeVoiceText(voiceBaseRef.current, voiceTranscriptRef.current));
      clearVoiceTimer();
      voiceTimerRef.current = window.setTimeout(finishVoiceTyping, SILENCE_MS);
    };
    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition) return;
      if (event?.error === "not-allowed") toast.error(tx.chatMicBlocked);
      completeVoiceTyping(event?.error === "no-speech");
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) completeVoiceTyping(true);
    };
    setVoiceListening(true);
    try { recognition.start(); } catch {
      toast.error(t("voiceTypingUnsupported"));
      completeVoiceTyping(false);
    }
  }
  voiceStartRef.current = startVoiceTyping;

  useEffect(() => () => {
    clearVoiceTimer();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try { recognition.abort(); } catch { /* already stopped */ }
    }
  }, []);

  return (
    <div className="genesis-chat flex min-h-0 flex-1 flex-col bg-background">
      <GenesisUsage revision={usageRevision}/>
      <div className="flex-1 space-y-4 overflow-y-auto px-1 pb-4">
        {vercelOpen && <div className="min-w-0"><div className="flex items-center justify-between"><h3 className="font-semibold">Vercel API Setup</h3><Button variant="ghost" size="icon" aria-label="Close Vercel card" onClick={() => setVercelOpen(false)}><X /></Button></div><VercelApiCard /></div>}
        {githubOpen && <div className="min-w-0"><div className="flex items-center justify-between"><h3 className="font-semibold">GitHub Connect</h3><Button variant="ghost" size="icon" aria-label="Close GitHub card" onClick={() => setGithubOpen(false)}><X /></Button></div><GitHubChatAction output={{ chatAction: "github_connect" }} disabled={busy} onConnected={() => { setGithubOpen(false); void submit("GitHub repository selected in this chat. Check github_connect and tell me which project is ready. Do not make changes yet."); }} /></div>}
        {messages.length === 0 && (
          <div className="panel p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium">
               <Sparkles className="h-4 w-4 text-primary" /> {t("chatReady")}
            </div>
            <p className="text-sm text-muted-foreground">
               {t("chatIntro")}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
               {SUGGESTION_KEYS.map((key) => {
                 const suggestion = t(key);
                 const chipClass = "rounded-full border border-border bg-secondary px-3 py-1.5 text-xs text-secondary-foreground transition-colors hover:border-primary";
                 // The QR shop chip opens the tool itself instead of asking the AI.
                 if (key === "chatSuggestionQrMenu") return (
                   <Link key={key} to="/qr-shop-maker" className={chipClass}>{suggestion}</Link>
                 );
                 if (key === "chatSuggestionWhatsappOrder") return (
                   <Link key={key} to="/whatsapp-order-maker" className={chipClass}>{suggestion}</Link>
                 );
                 if (key === "chatSuggestionInvoice") return (
                   <Link key={key} to="/invoice-maker" className={chipClass}>{suggestion}</Link>
                 );
                 if (key === "chatSuggestionBusinessCard") return (
                   <Link key={key} to="/business-card-maker" className={chipClass}>{suggestion}</Link>
                 );
                 if (key === "chatSuggestionBackgroundRemover") return (
                   <Link key={key} to="/background-remover" className={chipClass}>{suggestion}</Link>
                 );
                  return (
                <button
                   key={key}
                  onClick={() => submit(suggestion)}
                  className={chipClass}
                >
                  {suggestion}
                </button>
                 );
               })}
             </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
              {GUIDE_ACTIONS.map((action) => (
                <ButtonWithGuide
                  key={action.label}
                  label={action.label}
                  tooltipText={action.tooltipText}
                  guideMessage={action.guideMessage}
                  onClickAction={() => setInput(action.prefill)}
                />
              ))}
            </div>
          </div>
        )}

        {messages.map((message, messageIndex) => {
          if (isAutoResume(message)) return null;
          const isUser = message.role === "user";
          const isLast = messageIndex === messages.length - 1;
          const tools = message.parts.filter((part) => part.type.startsWith("tool-"));
          const text = messageText(message);
          return (
            <div key={message.id} className={isUser ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  isUser
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground"
                    : "panel max-w-[92%] px-4 py-3"
                }
              >
                {!isUser && tools.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {tools.map((part, index) => {
                      const label = TOOL_LABELS[part.type];
                      return (
                      <span
                        key={`${message.id}-tool-${index}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground"
                      >
                        <Wrench className="h-3 w-3 text-accent" />
                          Step {index+1}/{tools.length} · {label ? t(label) : part.type.replace("tool-", "")} · {("state" in part && part.state==="output-available")?"done":(index<tools.length-1||!isLast)?"continued":("state" in part && part.state==="output-error")?"retrying":"running"}
                      </span>
                      );
                    })}
                  </div>
                )}
                {!isUser && isLast && (() => { const live = liveBuildCode(taskParts(messages)); return live === null ? null : <LiveBuildFeed html={live} />; })()}
                {!isUser && tools.map((part,index)=> <GenesisToolApproval key={`approval-${index}`} disabled={busy} output={(part as {output?:Record<string,unknown>}).output??{}} onPlanApproved={id=>{planRef.current=id;void submit("Approved plan — start now and follow the steps.");}} onCostApproved={(id,tool)=>{costRef.current=id;void submit(`Approved cost for ${tool}. Retry exactly the saved tool arguments; do not change them.`);}}/>)}
                {!isUser && tools.filter(part => ["tool-github_connect", "tool-github_push_to_new_branch", "tool-prepare_self_update", "tool-create_file", "tool-write_file", "tool-github_commit"].includes(part.type)).map((part, index) => <GitHubChatAction key={`github-${index}`} disabled={busy} output={(part as { output?: Record<string, unknown> }).output ?? {}} onConnected={() => { void submit("GitHub consent and own repository selection completed. Check github_connect and continue my previous GitHub request; prepare Before/After only, do not push."); }} />)}
                {!isUser && message.parts.map((part, index) => {
                  const out = part.type === "data-project" ? part.data as { memoryId?: string } : (part as { output?: { saved?: boolean; memoryId?: string } }).output;
                  if (!out?.memoryId || (part.type !== "data-project" && !("saved" in out && out.saved))) return null;
                  return <ChatProjectCard key={`project-${index}`} memoryId={out.memoryId} userId={userId} disabled={busy} />;
                })}
                {!isUser && message.parts.filter(part => part.type === "data-review").map((part, index) => <GitHubChatAction key={`saved-review-${index}`} output={(part as { data: Record<string, unknown> }).data} disabled={busy} onConnected={() => {}} />)}
                {message.parts.filter(part=>part.type==="file").map((part,index)=>part.type==="file"?<img key={`attachment-${index}`} src={part.url} alt="Attached screenshot" className="mb-2 max-h-64 rounded-md object-contain"/>:null)}
                {!isUser &&
                  tools
                    .filter((p) => p.type === "tool-generate_image_free")
                    .map((p, i) => {
                      const part = p as { state?: string; output?: { url?: string; urls?: string[]; prompt?: string; queued?: boolean; waitSeconds?: number } };
                      const out = part.output;
                      if (out?.queued)
                        return <PhotoQueueWait key={`img-${i}`} waitSeconds={out.waitSeconds ?? 45} />;
                      if (!out?.url)
                        return (
                          <p key={`img-${i}`} className="mb-2 animate-pulse text-xs text-primary">
                            {tx.chatImageCreating}
                          </p>
                        );
                      return <FreeImage key={`img-${i}`} urls={out.urls?.length ? out.urls : [out.url]} prompt={out.prompt ?? ""} />;
                    })}
                {text ? (
                  isUser ? (
                    <p className="whitespace-pre-wrap">{text}</p>
                  ) : (
                    <div className="space-y-3 text-sm leading-relaxed [&_a]:text-primary [&_code]:rounded [&_code]:bg-secondary [&_code]:px-1 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_strong]:text-foreground">
                      <ReactMarkdown>{text}</ReactMarkdown>
                      <button
                        type="button"
                        aria-label="Read aloud"
                        onClick={() => speak(message.id, text)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                          speakingId === message.id
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-secondary text-muted-foreground hover:border-primary"
                        }`}
                      >
                        <Volume2
                          className={`h-3.5 w-3.5 ${speakingId === message.id ? "node-pulse" : ""}`}
                        />
                        {speakingId === message.id ? "Speaking..." : "Listen"}
                      </button>
                      {isGuideMessageId(message.id) && (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Copy guide"
                            onClick={() => {
                              void navigator.clipboard
                                ?.writeText(text)
                                .then(() => toast.success(tx.chatGuideCopied))
                                .catch(() => toast.error(tx.chatCopyFailed));
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy
                          </button>
                          <button
                            type="button"
                            aria-label="Guide helpful"
                            onClick={() => voteGuide(message.id, "up", text)}
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                              guideVotes[message.id] === "up"
                                ? "border-primary bg-primary/15 text-primary"
                                : "border-border bg-secondary text-muted-foreground hover:border-primary"
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Guide not good"
                            onClick={() => voteGuide(message.id, "down", text)}
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                              guideVotes[message.id] === "down"
                                ? "border-destructive bg-destructive/15 text-destructive"
                                : "border-border bg-secondary text-muted-foreground hover:border-primary"
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      )}
                    </div>
                  )
                ) : (
                   <span className="text-xs text-muted-foreground">{t("thinking")}</span>
                )}
              </div>
            </div>
          );
        })}

        {edits.map((edit) => (
          <div key={edit.id} className="panel space-y-3 p-3">
             <p className="text-xs text-muted-foreground">{t("imageEdit", { prompt: edit.prompt })}</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                 <p className="text-[11px] text-muted-foreground">{t("before")}</p>
                <img src={edit.before} alt="Original image" className="w-full rounded-lg border border-border" />
              </div>
              <div className="space-y-1">
                 <p className="text-[11px] text-muted-foreground">{t("after")}</p>
                <img src={edit.after} alt="AI-edited image" className="w-full rounded-lg border border-border" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void downloadDataUrl(edit.after, `noquit-ai-image-${edit.id.slice(0, 8)}.png`, t("downloadFailed"))}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1.5 text-xs text-secondary-foreground transition-colors hover:border-primary"
            >
               <Download className="h-3.5 w-3.5" /> {t("download")}
            </button>
          </div>
        ))}

        {(busy || editing) && (
          <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
            <Brain className="h-4 w-4 text-primary node-pulse" />{" "}
             {editing ? t("imageEditing") : t("aiThinking")}
          </div>
        )}
        {resuming > 0 && !busy && (
          <p role="status" className="px-1 text-xs text-muted-foreground">
            {t("aiReconnecting")} ({resuming}/{MAX_AUTO_RESUMES})
          </p>
        )}
        {error && resuming === 0 && (
          <p className="px-1 text-xs text-destructive">
            {/credits|402|Payment Required|Not enough credits/i.test(error.message)
               ? t("aiCreditsEnded")
              : error.message}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(input);
        }}
        className="panel sticky bottom-0 flex flex-col gap-2 p-2"
        onPaste={event=>{const item=Array.from(event.clipboardData.items).find(item=>item.type.startsWith("image/"));if(item){event.preventDefault();void pickImage(item.getAsFile()??undefined);}}}
      >
        {attached && (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/60 p-2">
             <img src={attached} alt={t("attachImage")} className="h-14 w-14 rounded-md object-cover" />
            <p className="flex-1 text-xs text-muted-foreground">
               {t("imageAttached")}
            </p>
            <Button type="button" variant={imageMode==="analyze"?"secondary":"ghost"} size="sm" onClick={()=>setImageMode("analyze")}>{tx.chatAnalyze}</Button>
            <Button type="button" variant={imageMode==="edit"?"secondary":"ghost"} size="sm" onClick={()=>setImageMode("edit")}>{tx.chatEdit}</Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => setAttached(null)}
               aria-label={t("removeImage")}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              void pickImage(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="shrink-0"
             aria-label={t("attachImage")}
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
          </Button>
          <Textarea
            ref={composerRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submit(input);
              }
            }}
            placeholder={activeComposerPlaceholder}
            aria-label={activeComposerPlaceholder}
            rows={2}
            className="max-h-40 min-h-11 min-w-0 flex-1 resize-none border-0 bg-transparent leading-6 focus-visible:ring-0"
          />
          <button
            type="button"
            className={`galaxy-orb h-10 w-10 shrink-0 transition-transform hover:scale-105 ${voiceListening ? "scale-105 ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}
            aria-label={voiceListening ? t("voiceTypingStop") : t("voiceTypingStart")}
            aria-pressed={voiceListening}
            title={voiceListening ? t("voiceTypingStop") : t("voiceTypingStart")}
            disabled={busy || editing}
            onClick={() => { if (voiceListening) finishVoiceTyping(); else startVoiceTyping(); }}
          >
            <span className="galaxy-stars" />
            <Mic className={`relative z-10 mx-auto h-4 w-4 text-primary-foreground ${voiceListening ? "node-pulse" : ""}`} />
          </button>
          <Button
            type="submit"
            size="icon"
            aria-label={t("sendMessage")}
            disabled={busy || editing || (!attached && !input.trim())}
            className="glow mr-12 shrink-0"
          >
            {busy || editing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
          </Button>
        </div>
      </form>

    </div>
  );
}

/** Shows the project code as it streams in, so users can see the build is still running. */
function LiveBuildFeed({ html }: { html: string }) {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [html]);
  const lines = html ? html.split("\n").length : 0;
  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-border bg-background/80" data-testid="live-build-feed">
      <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
        <span className="min-w-0 truncate">Building your project… {lines} lines · {(html.length / 1024).toFixed(1)} KB written</span>
      </div>
      <pre ref={ref} className="max-h-40 overflow-auto whitespace-pre-wrap break-all p-3 font-mono text-[10px] leading-snug text-muted-foreground">{html.slice(-4000) || "Starting…"}</pre>
    </div>
  );
}
