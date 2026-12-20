import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Camera, ChevronRight, LayoutTemplate, FileText, Flashlight, Globe, Hammer, History, ImageIcon, Instagram,
  Link2, MessageCircle, Mic, ReceiptText, IdCard, Eraser, Music, Phone, Plus, QrCode, Radio, Search, FileSearch, Clapperboard, Radar, ShieldCheck, Github, Palette, AudioLines, MonitorPlay,
} from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useJalsaMode } from "@/hooks/useJalsaMode";
import { useLanguage } from "@/i18n/LanguageContext";
import { toolsMenuTexts, type ToolId, type ToolSection } from "@/i18n/tools-menu";

type Tool = { id: ToolId; icon: typeof Plus; section: ToolSection };

const TOOLS: Tool[] = [
  { id: "new", icon: Plus, section: "quick" },
  { id: "history", icon: History, section: "quick" },
  { id: "builds", icon: Hammer, section: "creations" },
  { id: "cvs", icon: FileText, section: "creations" },
  { id: "templates", icon: LayoutTemplate, section: "creations" },
  { id: "website-maker", icon: Globe, section: "creations" },
  { id: "qr-menu", icon: QrCode, section: "creations" },
  { id: "whatsapp-order", icon: MessageCircle, section: "creations" },
  { id: "invoice", icon: ReceiptText, section: "creations" },
  { id: "business-card", icon: IdCard, section: "creations" },
  { id: "bol-kar-kaam", icon: Mic, section: "creations" },
  { id: "logo-maker", icon: Palette, section: "creations" },
  { id: "video-voice-cleaner", icon: AudioLines, section: "creations" },
  { id: "video-background-changer", icon: MonitorPlay, section: "creations" },
  { id: "background-remover", icon: Eraser, section: "creations" },
  { id: "passport-photo", icon: IdCard, section: "creations" },
  { id: "websites", icon: Globe, section: "creations" },
  { id: "domains", icon: Link2, section: "creations" },
  { id: "whatsapp", icon: MessageCircle, section: "phone" },
  { id: "call", icon: Phone, section: "phone" },
  { id: "music", icon: Music, section: "phone" },
  { id: "flash", icon: Flashlight, section: "phone" },
  { id: "camera", icon: Camera, section: "phone" },
  { id: "instagram", icon: Instagram, section: "phone" },
  { id: "jalsa", icon: Radio, section: "phone" },
  { id: "security", icon: ShieldCheck, section: "phone" },
  { id: "t2i", icon: ImageIcon, section: "ai" },
  { id: "auto-video", icon: Clapperboard, section: "ai" },
  { id: "byok-video", icon: Clapperboard, section: "ai" },
  { id: "pdf", icon: FileSearch, section: "ai" },
  { id: "voice", icon: Mic, section: "ai" },
  { id: "scout", icon: Radar, section: "ai" },
  { id: "github", icon: Github, section: "ai" },
  { id: "survival", icon: ShieldCheck, section: "ai" },
  { id: "space", icon: ImageIcon, section: "ai" },
];

/** Ask home page to switch its middle tab. */
export const OPEN_TAB_EVT = "nqai-open-tab";
/** Ask chat to prefill input / open voice. */
export const CHAT_ACTION_EVT = "nqai-chat-action";

export function ToolsMenu({ onNewChat, onClose, history }: { onNewChat: () => void; onClose: () => void; history: ReactNode }) {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const tx = toolsMenuTexts(lang);
  const enNames = toolsMenuTexts("en").tools;
  const [q, setQ] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [modal, setModal] = useState<"whatsapp" | "call" | null>(null);
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const { enabled: jalsa, setEnabled: setJalsa } = useJalsaMode();
  const [torch, setTorch] = useState<MediaStreamTrack | null>(null);

  const list = useMemo(() => { const needle = q.toLowerCase().trim(); return TOOLS.filter((t) => tx.tools[t.id].toLowerCase().includes(needle) || enNames[t.id].toLowerCase().includes(needle)); }, [q, tx, enNames]);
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
      case "bol-kar-kaam": onClose(); void navigate({ to: "/bol-kar-kaam" }); return;
      case "logo-maker": onClose(); void navigate({ to: "/logo-maker" }); return;
      case "video-voice-cleaner": onClose(); void navigate({ to: "/video-voice-cleaner" }); return;
      case "video-background-changer": onClose(); void navigate({ to: "/video-background-changer" }); return;
      case "background-remover": onClose(); void navigate({ to: "/background-remover" }); return;
      case "passport-photo": onClose(); void navigate({ to: "/passport-photo" }); return;
      case "survival": onClose(); void navigate({ to: "/survival-game" }); return;
      case "space": onClose(); void navigate({ to: "/space" }); return;
      case "auto-video": onClose(); void navigate({ to: "/auto-video" }); return;
      case "byok-video": onClose(); void navigate({ to: "/byok-video" }); return;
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
        {sections.map((s) => (
          <div key={s} className="mb-3">
            <p className="px-2 pb-1 pt-2 text-[10px] font-semibold tracking-widest text-muted-foreground">{tx.sections[s]}</p>
            {list.filter((t) => t.section === s).map((t) => (
              <div key={t.id}>
                {t.id === "jalsa" ? (
                  <div className="px-2 py-2.5">
                    <div className="flex items-center gap-3 text-sm">
                      <Radio className="h-4 w-4 text-primary" />
                      <span className="flex-1">{tx.tools[t.id]}</span>
                      <Switch aria-label="Jalsa Mode" checked={jalsa} onCheckedChange={setJalsa} />
                    </div>
                    {jalsa && <Button asChild size="sm" variant="outline" className="mt-3 w-full"><Link to="/jalsa-chat" onClick={onClose}>{tx.goJalsa}</Link></Button>}
                  </div>
                ) : (
                <Button variant="ghost" onClick={() => run(t.id)} className="h-11 w-full justify-start gap-3 rounded-lg px-2 text-left text-sm font-normal transition-colors hover:bg-secondary/70">
                  <t.icon className="h-4 w-4 text-primary" />
                  <span className="flex-1">{tx.tools[t.id]}</span>
                    <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${t.id === "history" && showHistory ? "rotate-90" : ""}`} />
                </Button>
                )}
                {t.id === "history" && showHistory && <div className="ml-4 border-l border-border/50 pl-1">{history}</div>}
              </div>
            ))}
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
