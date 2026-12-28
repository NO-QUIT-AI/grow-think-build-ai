import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Mic, ShieldCheck, Square } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/i18n/LanguageContext";
import { voiceCommandTexts } from "@/i18n/voice-command";
import {
  TINYASR_DOWNLOAD_MB,
  TINYASR_GPL_NOTICE,
  recordUrduOnce,
  tinyAsrEnabled,
  type TinyAsrStatus,
} from "@/lib/tinyasr-urdu";
import {
  VOICE_TOOL_ROUTES,
  parseVoiceCommand,
  storeVoicePrefill,
} from "@/lib/voice-command";

// Bol Kar Kaam Karo: say (or type) one Roman Urdu sentence and the right
// free tool opens with the details already filled. Parsing is on-device
// (src/lib/voice-command.ts); speech uses the browser's own recognizer
// when available, with typing as an equal fallback. Guest-safe.
export const Route = createFileRoute("/_authenticated/bol-kar-kaam")({
  head: () => ({
    meta: [
      { title: "Bol Kar Kaam Karo — NO QUIT AI" },
      {
        name: "description",
        content:
          "Bas bolo: invoice, WhatsApp order link, logo ya CV tayyar bhara hua khul jayega. No typing, no account.",
      },
      { property: "og:title", content: "Bol Kar Kaam Karo — NO QUIT AI" },
      {
        property: "og:description",
        content: "Say it in Roman Urdu and the right tool opens ready-filled.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BolKarKaamPage,
});

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechResultEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechResultEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w['SpeechRecognition'] ?? w['webkitSpeechRecognition'];
  return typeof ctor === "function" ? (ctor as new () => SpeechRecognitionLike) : null;
}

function BolKarKaamPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = voiceCommandTexts(lang);
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const supported = useMemo(() => speechRecognitionCtor() !== null, []);
  const tinyEnabled = useMemo(
    () => tinyAsrEnabled(typeof window === "undefined" ? "" : window.location.search),
    [],
  );
  const [wifiOk, setWifiOk] = useState(false);
  const [tinyStatus, setTinyStatus] = useState<TinyAsrStatus | "idle">("idle");
  const tinyStopRef = useRef<(() => Promise<string>) | null>(null);

  const toggleTiny = async () => {
    if (tinyStopRef.current) {
      const stop = tinyStopRef.current;
      tinyStopRef.current = null;
      try {
        const transcript = await stop();
        if (transcript) setValue(transcript);
        else toast.error(text.unknown);
      } catch {
        toast.error(text.micUnsupported);
      } finally {
        setTinyStatus("idle");
      }
      return;
    }
    try {
      const rec = await recordUrduOnce(setTinyStatus);
      tinyStopRef.current = rec.stop;
    } catch {
      setTinyStatus("idle");
      toast.error(text.micDenied);
    }
  };

  const parsed = useMemo(() => parseVoiceCommand(value), [value]);
  const examples = [text.example1, text.example2, text.example3, text.example4];

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      toast.error(text.micUnsupported);
      return;
    }
    const recognition = new Ctor();
    recognition.lang = lang === "ar" ? "ar-AE" : lang === "hi" ? "hi-IN" : "ur-PK";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i]?.[0]?.transcript ?? "";
      }
      if (transcript.trim()) setValue(transcript.trim());
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast.error(text.micDenied);
      }
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      toast.error(text.micUnsupported);
    }
  };

  const openTool = () => {
    if (!parsed.tool || !parsed.prefill) {
      toast.error(text.unknown);
      return;
    }
    storeVoicePrefill(parsed.prefill);
    void navigate({ to: VOICE_TOOL_ROUTES[parsed.tool] });
  };

  const card = "rounded-2xl border border-border bg-card p-5";

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section className={card}>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {text.privacy}
          </p>

          <div className="mt-5 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={toggleListening}
              aria-pressed={listening}
              className={`flex h-24 w-24 items-center justify-center rounded-full text-primary-foreground shadow-lg transition-transform active:scale-95 ${
                listening ? "animate-pulse bg-destructive" : "bg-primary"
              }`}
            >
              {listening ? <Square className="h-9 w-9" /> : <Mic className="h-10 w-10" />}
            </button>
            <p className="text-sm font-medium">{listening ? text.listening : text.speak}</p>
            {!supported && (
              <p className="text-center text-xs text-muted-foreground">{text.micUnsupported}</p>
            )}
          </div>

          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={text.placeholder}
            rows={3}
            maxLength={300}
            className="mt-4"
          />

          {value.trim().length >= 3 &&
            (parsed.tool ? (
              <div className="mt-4 rounded-2xl border border-primary/40 bg-primary/5 p-4">
                <p className="text-sm">
                  {text.understood}{" "}
                  <span className="font-semibold">{text.tools[parsed.tool]}</span>
                </p>
                <Button onClick={openTool} className="btn-green mt-3 w-full" size="lg">
                  {text.openTool}
                </Button>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">{text.unknown}</p>
            ))}
        </section>

        {tinyEnabled && (
          <section className={card}>
            <h2 className="text-sm font-semibold">Urdu awaaz (phone ke andar)</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pehli dafa takreeban {TINYASR_DOWNLOAD_MB} MB download hoga, sirf WiFi par karein.
              Phir awaaz phone ke andar hi text banegi, bahar nahi jayegi.
            </p>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={wifiOk}
                onChange={(e) => setWifiOk(e.target.checked)}
              />
              Main WiFi par hun, download theek hai
            </label>
            <Button
              onClick={() => void toggleTiny()}
              disabled={!wifiOk || tinyStatus === "downloading" || tinyStatus === "thinking"}
              className="btn-green mt-3 w-full"
              size="lg"
            >
              {tinyStatus === "downloading"
                ? "Download ho raha hai…"
                : tinyStatus === "listening"
                  ? "Sun raha hun — rokne ke liye dabayein"
                  : tinyStatus === "thinking"
                    ? "Text bana raha hun…"
                    : "Urdu mein bolo"}
            </Button>
            <p className="mt-3 text-xs text-muted-foreground">{TINYASR_GPL_NOTICE}</p>
          </section>
        )}

        <section className={card}>
          <h2 className="text-sm font-semibold">{text.examplesTitle}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setValue(example)}
                className="rounded-full border border-border bg-background px-3.5 py-2 text-left text-sm transition-colors hover:border-primary/60"
              >
                {example}
              </button>
            ))}
          </div>
        </section>
      </div>
    </CommunityShell>
  );
}
