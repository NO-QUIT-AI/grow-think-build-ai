import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Camera, ChevronRight, LayoutTemplate, FileText, Flashlight, Globe, Hammer, History, ImageIcon, Instagram,
  Link2, MessageCircle, Mic, ReceiptText, IdCard, Eraser, Music, Phone, Plus, QrCode, Radio, Search, FileSearch, Clapperboard, Radar, ShieldCheck, Github, Palette, AudioLines, MonitorPlay, Inbox, Dices, PackageCheck, Table2, MessageSquareText, GraduationCap, Volume2,
} from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useJalsaMode } from "@/hooks/useJalsaMode";
import { useLanguage } from "@/i18n/LanguageContext";
import { toolsMenuTexts, type ToolId, type ToolSection } from "@/i18n/tools-menu";

type Tool = { id: ToolId; icon: typeof Plus; section: ToolSection };

/** Mobile-app style tile colours, cycled by position in the grid. */
const TILE_COLORS = [
  "bg-emerald-500/15 text-emerald-500",
  "bg-sky-500/15 text-sky-500",
  "bg-violet-500/15 text-violet-500",
  "bg-amber-500/15 text-amber-500",
  "bg-rose-500/15 text-rose-500",
  "bg-teal-500/15 text-teal-500",
  "bg-indigo-500/15 text-indigo-500",
  "bg-orange-500/15 text-orange-500",
];

const TOOLS: Tool[] = [
  { id: "new", icon: Plus, section: "builder" },
  { id: "history", icon: History, section: "builder" },
  { id: "builds", icon: Hammer, section: "builder" },
  { id: "cvs", icon: FileText, section: "daily" },
  { id: "templates", icon: LayoutTemplate, section: "builder" },
  { id: "website-maker", icon: Globe, section: "builder" },
  { id: "qr-menu", icon: QrCode, section: "daily" },
  { id: "whatsapp-order", icon: MessageCircle, section: "daily" },
  { id: "invoice", icon: ReceiptText, section: "daily" },
  { id: "business-card", icon: IdCard, section: "daily" },
  { id: "play-store-aab", icon: PackageCheck, section: "builder" },
  { id: "data-table", icon: Table2, section: "daily" },
  { id: "boss-message", icon: MessageSquareText, section: "daily" },
  { id: "learn-from-ai", icon: GraduationCap, section: "daily" },
  { id: "bol-kar-kaam", icon: Mic, section: "daily" },
  { id: "urdu-sunao", icon: Volume2, section: "daily" },
  { id: "logo-maker", icon: Palette, section: "daily" },
  { id: "video-voice-cleaner", icon: AudioLines, section: "daily" },
  { id: "video-background-changer", icon: MonitorPlay, section: "daily" },
  { id: "background-remover", icon: Eraser, section: "daily" },
  { id: "passport-photo", icon: IdCard, section: "daily" },
  { id: "websites", icon: Globe, section: "builder" },
  { id: "domains", icon: Link2, section: "builder" },
  { id: "whatsapp", icon: MessageCircle, section: "daily" },
  { id: "call", icon: Phone, section: "daily" },
  { id: "music", icon: Music, section: "daily" },
  { id: "flash", icon: Flashlight, section: "daily" },
  { id: "camera", icon: Camera, section: "daily" },
  { id: "instagram", icon: Instagram, section: "daily" },
  { id: "jalsa", icon: Radio, section: "daily" },
  { id: "security", icon: ShieldCheck, section: "daily" },
  { id: "t2i", icon: ImageIcon, section: "daily" },
  { id: "auto-video", icon: Clapperboard, section: "daily" },
  { id: "pdf", icon: FileSearch, section: "daily" },
  { id: "voice", icon: Mic, section: "daily" },
  { id: "scout", icon: Radar, section: "daily" },
  { id: "github", icon: Github, section: "builder" },
  { id: "site-inbox", icon: Inbox, section: "builder" },
  { id: "ludo-dost", icon: Dices, section: "daily" },
];

/** Ask home page to switch its middle tab. */
export const OPEN_TAB_EVT = "nqai-open-tab";
/** Ask chat to prefill input / open voice. */
export const CHAT_ACTION_EVT = "nqai-chat-action";
/** Ask chat panel to open the tools sidebar (bottom Tools tab). */
export const OPEN_TOOLS_EVT = "nqai-open-tools";

export function ToolsMenu({ onNewChat, onClose, history }: { onNewChat: () => void; onClose: () => void; history: ReactNode }) {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const tx = toolsMenuTexts(lang);
  const enNames = toolsMenuTexts("en").tools;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"all" | ToolSection>("all");
  const [showHistory, setShowHistory] = useState(false);
  const [modal, setModal] = useState<"whatsapp" | "call" | null>(null);
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const { enabled: jalsa, setEnabled: setJalsa } = useJalsaMode();
  const [torch, setTorch] = useState<MediaStreamTrack | null>(null);

  const list = useMemo(() => { const needle = q.toLowerCase().trim(); return TOOLS.filter((t) => (cat === "all" || t.section === cat) && (tx.tools[t.id].toLowerCase().includes(needle) || enNames[t.id].toLowerCase().includes(needle))); }, [q, cat, tx, enNames]);
  const sections = [...new Set(list.map((t) => t.section))];

  const tab = (v: string) => { window.dispatchEvent(new CustomEvent(OPEN_TAB_EVT, { detail: v })); onClose(); };
  const chat = (detail: { prefill?: string; voice?: boolean; github?: boolean }) => { window.dispatchEvent(new CustomEvent(OPEN_TAB_EVT, { detail: "chat" })); window.dispatchEvent(new CustomEvent(CHAT_ACTION_EVT, { detail })); onClose(); };
  const open = (url: string) => window.open(url, "_blank", "noopener,noreferrer");

  async function toggleTorch() {
    if (torch) { torch.stop(); setTorch(null); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      const track = s.getVideoTracks()[0]; if (!track) throw new Error("no cam");
      await track.applyConstraints({ advanced: [{ torch: true } as MediaTrackConstraintSet] });
      setTorch(track);
      toast.success(tx.flashOn);
    } catch {
      toast.error(tx.flashUnsupported);
    }
  }

  function run(id: string) {
    switch (id) {
      case "new": onNewChat(); onClose(); return;
      case "history": setShowHistory((v) => !v); return;
      case "builds": case "websites": case "domains": tab("builds"); return;
      case "cvs": onClose(); void navigate({ to: "/cv" }); return;
      case "templates": onClose(); void navigate({ to: "/template-studio" }); return;
      case "website-maker": onClose(); void navigate({ to: "/website-maker" }); return;
      case "qr-menu": onClose(); void navigate({ to: "/qr-shop-maker" }); return;
      case "whatsapp-order": onClose(); void navigate({ to: "/whatsapp-order-maker" }); return;
      case "invoice": onClose(); void navigate({ to: "/invoice-maker" }); return;
      case "business-card": onClose(); void navigate({ to: "/business-card-maker" }); return;
      case "play-store-aab": onClose(); void navigate({ to: "/play-store-aab" }); return;
      case "data-table": onClose(); void navigate({ to: "/data-table" }); return;
      case "boss-message": onClose(); void navigate({ to: "/boss-message" }); return;
      case "learn-from-ai": onClose(); void navigate({ to: "/learn-from-ai" }); return;
      case "bol-kar-kaam": onClose(); void navigate({ to: "/bol-kar-kaam" }); return;
      case "urdu-sunao": onClose(); void navigate({ to: "/urdu-sunao" }); return;
      case "logo-maker": onClose(); void navigate({ to: "/logo-maker" }); return;
      case "video-voice-cleaner": onClose(); void navigate({ to: "/video-voice-cleaner" }); return;
      case "video-background-changer": onClose(); void navigate({ to: "/video-background-changer" }); return;
      case "background-remover": onClose(); void navigate({ to: "/background-remover" }); return;
      case "passport-photo": onClose(); void navigate({ to: "/passport-photo" }); return;
      case "auto-video": onClose(); void navigate({ to: "/auto-video" }); return;
      case "site-inbox": onClose(); void navigate({ to: "/site-inbox" }); return;
      case "ludo-dost": onClose(); void navigate({ to: "/ludo-dost", search: { room: undefined } }); return;
      case "scout": onClose(); void navigate({ to: "/scout" }); return;
      case "github": chat({ github: true }); return;
      case "security": onClose(); void navigate({ to: "/security-center" }); return;
      case "whatsapp": case "call": setModal(id); return;
      case "music": open("https://music.youtube.com"); return;
      case "flash": void toggleTorch(); return;
      case "camera": {
        const i = document.createElement("input");
        i.type = "file"; i.accept = "image/*"; i.setAttribute("capture", "environment"); i.click();
        return;
      }
      case "instagram": open("https://instagram.com"); return;
      case "jalsa": {
        const v = !jalsa; setJalsa(v);
        toast(v ? tx.jalsaOn : tx.jalsaOff);
        return;
      }
      case "t2i": chat({ prefill: tx.createImagePrefill }); return;
      case "pdf": {
        const i = document.createElement("input");
        i.type = "file"; i.accept = "application/pdf";
        i.onchange = () => { const f = i.files?.[0]; if (f) open(URL.createObjectURL(f)); };
        i.click();
        return;
      }
      case "voice": chat({ voice: true }); return;
    }
  }

  const digits = phone.replace(/[^\d+]/g, "");

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border/50 p-3 pt-12">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx.searchPlaceholder} className="pl-9" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <Link to="/how-to-use" onClick={onClose} className="mb-2 flex items-center gap-3 rounded-xl border border-primary/40 px-2 py-2.5 text-sm text-primary hover:bg-secondary/70">
          <FileSearch className="h-4 w-4" />
          <span className="flex-1">{tx.guide}</span>
          <ChevronRight className="h-4 w-4" />
        </Link>
        <div className="mb-2 flex gap-1.5 px-1">
          {(["all", "builder", "daily"] as const).map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${cat === c ? "bg-primary text-primary-foreground" : "bg-secondary/70 text-muted-foreground hover:text-foreground"}`}>
              {c === "all" ? tx.allTools : tx.sections[c]}
            </button>
          ))}
        </div>
        {sections.map((s) => (
          <div key={s} className="mb-3">
            <p className="px-2 pb-2 pt-2 text-[10px] font-semibold tracking-widest text-muted-foreground">{tx.sections[s]}</p>
            <div className="grid grid-cols-4 gap-x-1 gap-y-3 px-1">
              {list.filter((t) => t.section === s).map((t, i) => (
                <button key={t.id} onClick={() => { if (t.id === "jalsa") { const v = !jalsa; setJalsa(v); toast(v ? tx.jalsaOn : tx.jalsaOff); } else run(t.id); }}
                  aria-label={tx.tools[t.id]} aria-pressed={t.id === "jalsa" ? jalsa : undefined}
                  className="group flex flex-col items-center gap-1.5 rounded-2xl px-0.5 py-1 transition-transform active:scale-95">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm transition-shadow group-hover:shadow ${TILE_COLORS[i % TILE_COLORS.length]} ${t.id === "jalsa" && jalsa ? "ring-2 ring-primary" : ""} ${t.id === "history" && showHistory ? "ring-2 ring-primary" : ""}`}>
                    <t.icon className="h-5 w-5" />
                  </span>
                  <span className="line-clamp-2 min-h-6 text-center text-[10px] leading-tight text-foreground/90">{tx.tools[t.id]}{t.id === "jalsa" ? (jalsa ? " · ON" : " · OFF") : ""}</span>
                </button>
              ))}
            </div>
            {s === "builder" && showHistory && <div className="ml-2 mt-2 border-l border-border/50 pl-1">{history}</div>}
            {s === "daily" && jalsa && (
              <Button asChild size="sm" variant="outline" className="mx-1 mt-2 w-[calc(100%-0.5rem)]">
                <Link to="/jalsa-chat" onClick={onClose}>{tx.goJalsa}</Link>
              </Button>
            )}
          </div>
        ))}
        {list.length === 0 && <p className="px-2 py-4 text-xs text-muted-foreground">{tx.noTools}</p>}
      </div>

      <Dialog open={!!modal} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{modal === "call" ? tx.tools.call : tx.tools.whatsapp}</DialogTitle></DialogHeader>
          <Input inputMode="tel" placeholder="+92 300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {modal === "whatsapp" && <Input placeholder={tx.messagePlaceholder} value={msg} onChange={(e) => setMsg(e.target.value)} />}
          <Button
            disabled={digits.length < 5}
            className="btn-green h-10 rounded-xl text-sm disabled:opacity-50"
            onClick={() => {
              if (modal === "call") window.location.href = `tel:${digits}`;
              else open(`https://wa.me/${digits.replace("+", "")}?text=${encodeURIComponent(msg)}`);
              setModal(null);
            }}
          >
            {modal === "call" ? tx.call : tx.sendWhatsapp}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
