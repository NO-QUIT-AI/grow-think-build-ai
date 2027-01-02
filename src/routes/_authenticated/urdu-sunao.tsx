import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Share2, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n/LanguageContext";
import { LANGUAGES, type Lang } from "@/i18n/translations";
import {
  URDU_TTS_CREDIT,
  URDU_TTS_DOWNLOAD_MB,
  sunaoPlan,
  validSunaoInput,
} from "@/lib/urdu-sunao";
import {
  browserVoiceAvailable,
  speakWithBrowserVoice,
  stopBrowserVoice,
  synthesizeUrduWav,
  urduModelCached,
} from "@/lib/urdu-sunao-client";

// Sunao: likho, awaaz suno — language hamesha user ki selected language.
// Urdu = on-device model + voice-note download; baqi = phone ki awaaz.
export const Route = createFileRoute("/_authenticated/urdu-sunao")({
  head: () => ({
    meta: [
      { title: "Urdu Sunao — NO QUIT AI" },
      { name: "description", content: "Likho aur awaaz suno: Urdu voice note phone ke andar banta hai, baqi languages phone ki awaaz se. Muft hai." },
    ],
  }),
  component: Page,
});

type Texts = {
  title: string; intro: string; language: string; write: string; placeholder: string;
  listen: string; stop: string; making: string; speaking: string; downloading: string;
  wifi: string; wifiNote: string; downloadNote: string; voiceNote: string;
  download: string; share: string; browserNote: string; noVoice: string;
  needLogin: string; empty: string; failed: string; converted: string; examples: string[];
};

const TEXTS: Record<Lang, Texts> = {
  en: {
    title: "Listen (Text to Voice)",
    intro: "Write something and hear it spoken in your selected language. Urdu voice is made inside your phone and you can download the voice note for WhatsApp. Other languages use your phone's own voice. Free.",
    language: "Language (your selected language)",
    write: "Write here",
    placeholder: "Assalam o alaikum, the shop opens at 9 in the morning.",
    listen: "Listen", stop: "Stop", making: "Making voice…", speaking: "Speaking…",
    downloading: "Downloading Urdu voice",
    wifi: "I am on WiFi, download is fine",
    wifiNote: `First time only: about ${URDU_TTS_DOWNLOAD_MB} MB Urdu voice download, then it stays saved on your phone and works offline. Your text never leaves the phone.`,
    downloadNote: "Urdu voice note can be downloaded and sent on WhatsApp.",
    voiceNote: "Your voice note", download: "Download voice note", share: "Share",
    browserNote: "This language uses your phone's built-in voice, so a voice-note file cannot be downloaded. Quality depends on your phone.",
    noVoice: "Your phone has no voice for this language. Try Urdu, or add the language voice in phone settings.",
    needLogin: "Roman Urdu first becomes Urdu script with AI — please sign in for that, or write directly in Urdu script.",
    empty: "Write something first", failed: "Something stopped, please try again",
    converted: "Urdu script:",
    examples: ["Assalam o alaikum, the shop opens at 9 in the morning.", "Brother, my bike was broken yesterday, I need one day off."],
  },
  ur: {
    title: "Urdu Sunao",
    intro: "Likho aur awaaz suno — language wahi jo tum ne select ki hai. Urdu awaaz phone ke andar banti hai aur voice note download karke WhatsApp par bhej sakte ho. Baqi languages phone ki apni awaaz se bolti hain. Muft hai.",
    language: "Language (tumhari selected language)",
    write: "Yahan likho",
    placeholder: "Assalam o alaikum, aaj dukaan subah 9 baje khulegi.",
    listen: "Awaaz suno", stop: "Roko", making: "Awaaz ban rahi hai…", speaking: "Bol raha hai…",
    downloading: "Urdu awaaz download ho rahi hai",
    wifi: "Main WiFi par hun, download theek hai",
    wifiNote: `Sirf pehli dafa: takreeban ${URDU_TTS_DOWNLOAD_MB} MB Urdu awaaz download hogi, phir phone mein save rahegi aur offline chalegi. Tumhara likha phone se bahar nahi jata.`,
    downloadNote: "Urdu voice note download karke WhatsApp par bhej sakte ho.",
    voiceNote: "Tumhara voice note", download: "Voice note download karo", share: "Share karo",
    browserNote: "Is language mein phone ki apni awaaz bolti hai, is liye voice-note file download nahi hoti. Quality phone par depend karti hai.",
    noVoice: "Tumhare phone mein is language ki awaaz nahi hai. Urdu try karo, ya phone settings mein language voice add karo.",
    needLogin: "Roman Urdu pehle AI se Urdu script banta hai — us ke liye sign in karo, ya seedha Urdu script mein likho.",
    empty: "Pehle kuch likho", failed: "Kuch ruk gaya, dobara try karo",
    converted: "Urdu script:",
    examples: ["Assalam o alaikum, aaj dukaan subah 9 baje khulegi.", "Bhai, kal meri bike kharab thi, ek din ki chutti chahiye.", "السلام علیکم، آج دکان صبح نو بجے کھلے گی۔"],
  },
  hi: {
    title: "सुनाओ (लिखो, आवाज़ सुनो)",
    intro: "लिखें और अपनी चुनी हुई भाषा में आवाज़ सुनें। उर्दू आवाज़ फोन के अंदर बनती है और वॉइस नोट डाउनलोड करके WhatsApp पर भेज सकते हैं। बाकी भाषाएँ फोन की अपनी आवाज़ से बोलती हैं। मुफ़्त है।",
    language: "भाषा (आपकी चुनी हुई भाषा)",
    write: "यहाँ लिखें",
    placeholder: "नमस्ते, दुकान सुबह 9 बजे खुलेगी।",
    listen: "आवाज़ सुनें", stop: "रोकें", making: "आवाज़ बन रही है…", speaking: "बोल रहा है…",
    downloading: "उर्दू आवाज़ डाउनलोड हो रही है",
    wifi: "मैं WiFi पर हूँ, डाउनलोड ठीक है",
    wifiNote: `सिर्फ़ पहली बार: लगभग ${URDU_TTS_DOWNLOAD_MB} MB उर्दू आवाज़ डाउनलोड होगी, फिर फोन में सेव रहेगी और ऑफ़लाइन चलेगी।`,
    downloadNote: "उर्दू वॉइस नोट डाउनलोड करके WhatsApp पर भेज सकते हैं।",
    voiceNote: "आपका वॉइस नोट", download: "वॉइस नोट डाउनलोड करें", share: "शेयर करें",
    browserNote: "इस भाषा में फोन की अपनी आवाज़ बोलती है, इसलिए वॉइस-नोट फ़ाइल डाउनलोड नहीं होती।",
    noVoice: "आपके फोन में इस भाषा की आवाज़ नहीं है। उर्दू आज़माएँ।",
    needLogin: "Roman Urdu पहले AI से उर्दू स्क्रिप्ट बनता है — उसके लिए sign in करें।",
    empty: "पहले कुछ लिखें", failed: "कुछ रुक गया, दोबारा कोशिश करें",
    converted: "उर्दू स्क्रिप्ट:",
    examples: ["नमस्ते, दुकान सुबह 9 बजे खुलेगी।", "भाई, कल मेरी बाइक खराब थी, एक दिन की छुट्टी चाहिए।"],
  },
  ar: {
    title: "اسمع (اكتب واسمع الصوت)",
    intro: "اكتب واسمع الصوت بلغتك المختارة. صوت الأردية يُصنع داخل هاتفك ويمكنك تنزيل الرسالة الصوتية وإرسالها عبر WhatsApp. اللغات الأخرى تستخدم صوت هاتفك. مجاناً.",
    language: "اللغة (لغتك المختارة)",
    write: "اكتب هنا",
    placeholder: "السلام عليكم، يفتح المتجر الساعة 9 صباحاً.",
    listen: "اسمع الصوت", stop: "إيقاف", making: "جارٍ صنع الصوت…", speaking: "يتحدث الآن…",
    downloading: "جارٍ تنزيل صوت الأردية",
    wifi: "أنا على WiFi، التنزيل مقبول",
    wifiNote: `مرة واحدة فقط: تنزيل صوت الأردية حوالي ${URDU_TTS_DOWNLOAD_MB} MB، ثم يبقى محفوظاً في هاتفك ويعمل دون إنترنت.`,
    downloadNote: "يمكن تنزيل الرسالة الصوتية بالأردية وإرسالها عبر WhatsApp.",
    voiceNote: "رسالتك الصوتية", download: "تنزيل الرسالة الصوتية", share: "مشاركة",
    browserNote: "هذه اللغة تستخدم صوت هاتفك المدمج، لذلك لا يمكن تنزيل ملف صوتي.",
    noVoice: "هاتفك لا يحتوي على صوت لهذه اللغة. جرّب الأردية.",
    needLogin: "Roman Urdu يتحول أولاً إلى خط الأردية بالذكاء الاصطناعي — سجّل الدخول لذلك.",
    empty: "اكتب شيئاً أولاً", failed: "توقف شيء ما، حاول مرة أخرى",
    converted: "خط الأردية:",
    examples: ["السلام عليكم، يفتح المتجر الساعة 9 صباحاً.", "أخي، كانت دراجتي معطلة أمس، أحتاج يوم إجازة."],
  },
};

function Page() {
  const { lang: selectedLang } = useLanguage();
  const [lang, setLang] = useState<Lang>(selectedLang);
  const [touchedLang, setTouchedLang] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [wifiOk, setWifiOk] = useState(false);
  const [cached, setCached] = useState(false);
  const [msg, setMsg] = useState("");
  const [converted, setConverted] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const audioBlobRef = useRef<Blob | null>(null);
  const tx = TEXTS[lang];
  const plan = sunaoPlan(lang, text || "x");

  // Selected app language hi default hai; user tool mein badal sakta hai.
  useEffect(() => {
    if (!touchedLang) setLang(selectedLang);
  }, [selectedLang, touchedLang]);

  useEffect(() => {
    void urduModelCached().then(setCached);
    return () => {
      stopBrowserVoice();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function convertRoman(input: string): Promise<string> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error(tx.needLogin);
    const r = await fetch("/api/urdu-sunao", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: input }),
    });
    if (!r.ok) throw new Error(await r.text());
    const out = (await r.json()) as { urdu: string };
    return out.urdu;
  }

  async function run() {
    const input = validSunaoInput(text);
    if (!input) {
      setMsg(tx.empty);
      return;
    }
    setMsg("");
    setConverted("");
    if (plan.engine === "browser-voice") {
      if (!browserVoiceAvailable(plan.speechLang)) {
        setMsg(tx.noVoice);
        return;
      }
      setSpeaking(true);
      try {
        await speakWithBrowserVoice(input, plan.speechLang);
      } catch {
        setMsg(tx.failed);
      } finally {
        setSpeaking(false);
      }
      return;
    }
    if (!cached && !wifiOk) {
      setMsg(tx.wifiNote);
      return;
    }
    setBusy(true);
    setProgress(cached ? null : 0);
    try {
      let script = input;
      if (plan.needsScriptConversion) {
        script = await convertRoman(input);
        setConverted(script);
      }
      const blob = await synthesizeUrduWav(script, (percent) => setProgress(percent));
      audioBlobRef.current = blob;
      setCached(true);
      setAudioUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
    } catch (e) {
      setMsg(e instanceof Error && e.message === tx.needLogin ? e.message : tx.failed);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function shareVoiceNote() {
    const blob = audioBlobRef.current;
    if (!blob) return;
    const file = new File([blob], "urdu-sunao-voice-note.wav", { type: "audio/wav" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => undefined);
    } else if (audioUrl) {
      window.open(audioUrl, "_blank");
    }
  }

  return (
    <main className="light-tool-page mx-auto max-w-3xl space-y-5 p-4 text-slate-900">
      <h1 className="flex items-center gap-2 rounded-2xl bg-white p-4 text-2xl font-bold text-slate-900 shadow"><Volume2 /> {tx.title}</h1>
      <p className="rounded-2xl bg-white p-4 shadow">{tx.intro}</p>
      <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
        <Label>{tx.language}</Label>
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((l) => (
            <Button
              key={l.code}
              variant={lang === l.code ? "default" : "outline"}
              size="sm"
              className={lang === l.code ? "" : "bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900"}
              aria-pressed={lang === l.code}
              onClick={() => {
                setTouchedLang(true);
                setLang(l.code);
                stopBrowserVoice();
                setSpeaking(false);
              }}
            >
              {l.code === "ur" ? "اردو / Roman Urdu" : l.label}
            </Button>
          ))}
        </div>
        <Label>{tx.write}</Label>
        <textarea
          className="min-h-28 w-full rounded-md border bg-white p-3 text-slate-900"
          value={text}
          maxLength={1000}
          dir={lang === "ar" ? "rtl" : "ltr"}
          onChange={(e) => setText(e.target.value)}
          placeholder={tx.placeholder}
        />
        <div className="flex flex-wrap gap-2">
          {tx.examples.map((x) => (
            <Button key={x} variant="outline" size="sm" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={() => setText(x)}>{x.slice(0, 42)}…</Button>
          ))}
        </div>
        {plan.engine === "urdu-model" && !cached && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm">
            <p>{tx.wifiNote}</p>
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" checked={wifiOk} onChange={(e) => setWifiOk(e.target.checked)} />
              {tx.wifi}
            </label>
          </div>
        )}
        {plan.engine === "urdu-model" ? (
          <p className="text-sm text-slate-600">{tx.downloadNote}</p>
        ) : (
          <p className="text-sm text-slate-600">{tx.browserNote}</p>
        )}
        {speaking ? (
          <Button className="w-full" variant="destructive" onClick={() => { stopBrowserVoice(); setSpeaking(false); }}>
            <Square /> {tx.stop}
          </Button>
        ) : (
          <Button className="w-full" disabled={busy} onClick={() => void run()}>
            <Volume2 /> {busy ? (progress !== null && progress < 100 ? `${tx.downloading} ${progress}%` : tx.making) : tx.listen}
          </Button>
        )}
        {converted && <p className="rounded-lg bg-emerald-50 p-3" dir="rtl">{tx.converted} {converted}</p>}
        {msg && <p className="rounded-lg bg-rose-50 p-3 text-sm">{msg}</p>}
      </section>
      {audioUrl && (
        <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
          <h2 className="font-bold">{tx.voiceNote}</h2>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio className="w-full" controls src={audioUrl} />
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900">
              <a href={audioUrl} download="urdu-sunao-voice-note.wav"><Download /> {tx.download}</a>
            </Button>
            <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={() => void shareVoiceNote()}><Share2 /> {tx.share}</Button>
          </div>
        </section>
      )}
      <p className="rounded-lg bg-white p-2 text-xs text-slate-600">{URDU_TTS_CREDIT}</p>
    </main>
  );
}
