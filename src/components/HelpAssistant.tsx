import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  MessageCircle,
  Hammer,
  FileText,
  Globe,
  Phone,
  Radio,
  Sparkles,
  Brain,
  Code,
  Users,
  Coins,
  Mail,
  BookOpen,
  ReceiptText,
  Palette,
  IdCard,
  Eraser,
  QrCode,
  Mic,
  Clapperboard,
  ShieldCheck,
  Gamepad2,
  Trophy,
  User,
  X,
  Send,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import { HELP_ENTRIES, matchHelpEntry, type HelpEntry } from "@/lib/help-guide";
import { useLanguage } from "@/i18n/LanguageContext";
import { helpAssistantTexts, helpEntryTexts } from "@/i18n/help-assistant";

const ICONS: Record<string, LucideIcon> = {
  message: MessageCircle,
  hammer: Hammer,
  file: FileText,
  globe: Globe,
  phone: Phone,
  radio: Radio,
  sparkles: Sparkles,
  brain: Brain,
  code: Code,
  users: Users,
  coins: Coins,
  mail: Mail,
  book: BookOpen,
  receipt: ReceiptText,
  palette: Palette,
  card: IdCard,
  eraser: Eraser,
  qr: QrCode,
  mic: Mic,
  video: Clapperboard,
  shield: ShieldCheck,
  game: Gamepad2,
  trophy: Trophy,
  user: User,
};

/** Small HD robot avatar with blinking eyes (crisp vector, reduced-motion safe). */
export function RobotAvatar({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="NO QUIT robot assistant" className="shrink-0 drop-shadow">
      <style>{`@keyframes nqai-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}.nqai-eye{transform-box:fill-box;transform-origin:center;animation:nqai-blink 3.6s infinite}@media (prefers-reduced-motion:reduce){.nqai-eye{animation:none}}`}</style>
      <defs>
        <linearGradient id="nqai-bot" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5eead4" /><stop offset="55%" stopColor="#14b8a6" /><stop offset="100%" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <line x1="32" y1="6" x2="32" y2="14" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5" r="3.5" fill="#fbbf24" stroke="#fff" strokeWidth="1.2" />
      <rect x="8" y="24" width="6" height="14" rx="3" fill="#0f766e" />
      <rect x="50" y="24" width="6" height="14" rx="3" fill="#0f766e" />
      <rect x="12" y="13" width="40" height="38" rx="12" fill="url(#nqai-bot)" stroke="#ffffff" strokeOpacity=".65" strokeWidth="1.5" />
      <rect x="17" y="19" width="30" height="24" rx="9" fill="#042f2e" />
      <ellipse className="nqai-eye" cx="26" cy="30" rx="3.4" ry="4.6" fill="#5eead4" />
      <ellipse className="nqai-eye" cx="38" cy="30" rx="3.4" ry="4.6" fill="#5eead4" />
      <circle cx="27.2" cy="28.4" r="1.1" fill="#fff" />
      <circle cx="39.2" cy="28.4" r="1.1" fill="#fff" />
      <path d="M27 38.5 Q32 41.5 37 38.5" fill="none" stroke="#5eead4" strokeWidth="2" strokeLinecap="round" />
      <circle cx="21" cy="36" r="2" fill="#fda4af" opacity=".8" />
      <circle cx="43" cy="36" r="2" fill="#fda4af" opacity=".8" />
      <rect x="24" y="53" width="16" height="5" rx="2.5" fill="#0f766e" />
    </svg>
  );
}

type ChatMsg =
  | { kind: "user"; text: string }
  | { kind: "guide"; entry: HelpEntry }
  | { kind: "fallback"; text: string };


/**
 * Floating help assistant: the user types what they want to do; the assistant
 * navigates to that page and shows a step-by-step guide.
 */
export function HelpAssistant() {
  const { lang } = useLanguage();
  const tx = helpAssistantTexts(lang);
  const entryText = (e: HelpEntry) =>
    lang === "en" ? e : (helpEntryTexts[lang][e.id] ?? e);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  function openEntry(entry: HelpEntry) {
    if (entry.tab) {
      window.dispatchEvent(new CustomEvent("nqai-open-tab", { detail: entry.tab }));
    }
    void navigate({ to: entry.route });
  }

  function ask(raw: string) {
    const text = raw.trim();
    if (!text) return;
    setInput("");
    const entry = matchHelpEntry(text);
    setMsgs((prev) => [
      ...prev,
      { kind: "user", text },
      entry
        ? { kind: "guide", entry }
        : { kind: "fallback", text: tx.fallback },
    ]);
    if (entry) {
      // Small delay so the user can read the guide, then the page opens.
      window.setTimeout(() => openEntry(entry), 900);
    }
  }

  // Shortcut tiles open their guide directly, in any language.
  function showEntry(entry: HelpEntry) {
    setMsgs((prev) => [
      ...prev,
      { kind: "user", text: entryText(entry).title },
      { kind: "guide", entry },
    ]);
    window.setTimeout(() => openEntry(entry), 900);
  }

  return (
    <>
      {/* Floating launcher */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={tx.title}
        aria-expanded={open}
        className="fixed right-4 top-4 z-50 flex h-12 w-12 items-center justify-center rounded-full border border-primary/40 bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:scale-105"
      >
        {open ? <X className="h-5 w-5" /> : <RobotAvatar size={36} />}
      </button>

      {open && (
        <div className="fixed right-4 top-20 z-50 flex h-[min(28rem,calc(100dvh-6rem))] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
          <header className="flex items-center gap-2 border-b border-border bg-primary/10 px-4 py-3">
            <RobotAvatar size={34} />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{tx.title}</p>
              <p className="truncate text-[11px] text-muted-foreground">{tx.subtitle}</p>
            </div>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{tx.greeting}</p>
                <div className="flex flex-wrap gap-1.5">
                  {tx.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => ask(s)}
                      className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-foreground hover:border-primary/50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {HELP_ENTRIES.slice(0, 8).map((e) => {
                    const Icon = ICONS[e.icon] ?? Sparkles;
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => showEntry(e)}
                        className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1.5 text-left text-[11px] text-foreground hover:border-primary/50"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate">{entryText(e).title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {msgs.map((m, i) => {
              if (m.kind === "user") {
                return (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-xs text-primary-foreground">
                      {m.text}
                    </div>
                  </div>
                );
              }
              if (m.kind === "fallback") {
                return (
                  <div key={i} className="flex">
                    <div className="max-w-[90%] rounded-2xl rounded-bl-sm border border-border bg-background px-3 py-2 text-xs text-foreground">
                      {m.text}
                    </div>
                  </div>
                );
              }
              const Icon = ICONS[m.entry.icon] ?? Sparkles;
              return (
                <div key={i} className="flex">
                  <div className="w-full max-w-[95%] rounded-2xl rounded-bl-sm border border-primary/30 bg-background px-3 py-2.5">
                    <div className="mb-1 flex items-center gap-1.5">
                      <Icon className="h-4 w-4 text-primary" />
                      <p className="text-xs font-semibold text-foreground">{entryText(m.entry).title}</p>
                    </div>
                    <p className="mb-2 text-[11px] text-muted-foreground">{entryText(m.entry).what}</p>
                    <ol className="space-y-1.5">
                      {entryText(m.entry).steps.map((step, si) => (
                        <li key={si} className="flex gap-2 text-[11px] text-foreground">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
                            {si + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                    <p className="mt-2 rounded-lg bg-primary/10 px-2 py-1.5 text-[10px] text-foreground">
                      <span className="font-semibold text-primary">{tx.proTip}</span>
                      {entryText(m.entry).tip}
                    </p>
                    <button
                      type="button"
                      onClick={() => openEntry(m.entry)}
                      className="mt-2 inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {tx.openPage}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            className="flex items-center gap-2 border-t border-border px-3 py-2"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tx.placeholder}
              className="h-9 flex-1 rounded-full border border-border bg-background px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60"
            />
            <button
              type="submit"
              aria-label={tx.send}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
