import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Captions, Download, Mic, ShieldCheck, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/i18n/LanguageContext";
import { videoVoiceCleanerTexts } from "@/i18n/video-voice-cleaner";
import {
  activeCue,
  clampCue,
  cleanSettings,
  cuesToSrt,
  exportSize,
  extensionForMime,
  gateGainStep,
  newCueId,
  pickExportMime,
  rmsOf,
  sortCues,
  transcriptToCues,
  validateVideoFile,
  wrapCaption,
  roundedRectPath,
  clampExportDuration,
  exportBitrate,
  MAX_EXPORT_DURATION_S,
  type CaptionCue,
} from "@/lib/video-voice-cleaner";
import { getSpeechRecognition, type SpeechRecognitionLike } from "@/lib/voice-turn";

// Video Voice Cleaner + Captions — fully on-device, guest-open.
//
// Cleaning: WebAudio chain (high-pass -> low-shelf cut -> presence lift ->
// compressor -> analyser-driven noise gate -> makeup gain). It cuts rumble
// and pause noise; it is NOT AI denoising and the UI says so.
//
// Captions: browser SpeechRecognition where available (it hears the mic,
// or an audio track on browsers that support start(track)); otherwise the
// user types/pastes the words and lines are auto-timed + editable.
//
// Export: canvas (video frame + burned captions) + cleaned audio stream ->
// MediaRecorder, realtime. MP4 where the browser supports it, else WebM.

export const Route = createFileRoute("/_authenticated/video-voice-cleaner")({
  head: () => ({
    meta: [
      { title: "Video Voice Cleaner + Captions — NO QUIT AI" },
      {
        name: "description",
        content:
          "Clean background noise from a video, add captions at the bottom and download — free on your phone, no account, nothing uploaded.",
      },
      { property: "og:title", content: "Video Voice Cleaner + Captions — NO QUIT AI" },
      {
        property: "og:description",
        content: "Shor saaf karo, captions lagao, video download karo. No coding, no account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VideoVoiceCleanerPage,
});

type AudioGraph = {
  ctx: AudioContext;
  highpass: BiquadFilterNode;
  lowShelf: BiquadFilterNode;
  presence: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  analyser: AnalyserNode;
  gate: GainNode;
  makeup: GainNode;
  dest: MediaStreamAudioDestinationNode;
};

const SPEECH_LANGS = [
  { code: "en-US", label: "English" },
  { code: "ur-PK", label: "Urdu" },
  { code: "hi-IN", label: "Hindi" },
  { code: "ar-SA", label: "Arabic" },
] as const;

function VideoVoiceCleanerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = videoVoiceCleanerTexts(lang);

  const [fileName, setFileName] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [strength, setStrength] = useState(70);
  const [boost, setBoost] = useState(60);
  const [captionScale, setCaptionScale] = useState(100);
  const [transcript, setTranscript] = useState("");
  const [cues, setCues] = useState<CaptionCue[]>([]);
  const [speechLang, setSpeechLang] = useState<string>("en-US");
  const [listening, setListening] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const nowRef = useRef(0);
  const [activeId, setActiveId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const graphRef = useRef<AudioGraph | null>(null);
  const gateRafRef = useRef<number>(0);
  const gateGainRef = useRef(1);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelExportRef = useRef(false);
  const exportingRef = useRef(false);
  const videoUrlRef = useRef<string | null>(null);
  const listeningRef = useRef(false);
  const stopListeningRef = useRef(false);
  const settingsRef = useRef(cleanSettings(strength, boost));
  settingsRef.current = cleanSettings(strength, boost);

  const recognitionSupported = typeof window !== "undefined" && getSpeechRecognition() !== null;
  const currentCue = cues.find((c) => c.id === activeId) ?? null;

  useEffect(() => {
    return () => {
      cancelAnimationFrame(gateRafRef.current);
      stopListeningRef.current = true;
      listeningRef.current = false;
      recognitionRef.current?.abort();
      // Ref, not state: cleanup closure would capture the initial null URL.
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      void graphRef.current?.ctx.close().catch(() => undefined);
    };
  }, []);

  // Keep filter values live as sliders move.
  useEffect(() => {
    const g = graphRef.current;
    if (!g) return;
    const s = settingsRef.current;
    const t = g.ctx.currentTime;
    g.highpass.frequency.setTargetAtTime(s.highpassHz, t, 0.05);
    g.lowShelf.gain.setTargetAtTime(s.lowShelfDb, t, 0.05);
    g.presence.gain.setTargetAtTime(s.presenceDb, t, 0.05);
    g.compressor.threshold.setTargetAtTime(s.compressorThresholdDb, t, 0.05);
    g.makeup.gain.setTargetAtTime(s.makeupGain, t, 0.05);
  }, [strength, boost]);

  function ensureGraph(): AudioGraph | null {
    if (graphRef.current) return graphRef.current;
    const video = videoRef.current;
    if (!video) return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    const source = ctx.createMediaElementSource(video);
    const s = settingsRef.current;
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = s.highpassHz;
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 250;
    lowShelf.gain.value = s.lowShelfDb;
    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = s.presenceHz;
    presence.Q.value = 0.9;
    presence.gain.value = s.presenceDb;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = s.compressorThresholdDb;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const gate = ctx.createGain();
    const makeup = ctx.createGain();
    makeup.gain.value = s.makeupGain;
    const dest = ctx.createMediaStreamDestination();
    source
      .connect(highpass)
      .connect(lowShelf)
      .connect(presence)
      .connect(compressor)
      .connect(analyser)
      .connect(gate)
      .connect(makeup);
    makeup.connect(ctx.destination); // cleaned preview
    makeup.connect(dest); // cleaned export track
    const graph: AudioGraph = {
      ctx, highpass, lowShelf, presence, compressor, analyser, gate, makeup, dest,
    };
    graphRef.current = graph;
    return graph;
  }

  // Noise-gate loop runs only while the video plays (battery/CPU on phones).
  function startGateLoop() {
    cancelAnimationFrame(gateRafRef.current);
    const g = graphRef.current;
    const video = videoRef.current;
    if (!g || !video) return;
    const samples = new Float32Array(g.analyser.fftSize);
    const tick = () => {
      if (video.paused || video.ended) return; // onPlay restarts
      g.analyser.getFloatTimeDomainData(samples);
      gateGainRef.current = gateGainStep(gateGainRef.current, rmsOf(samples), settingsRef.current);
      g.gate.gain.setTargetAtTime(gateGainRef.current, g.ctx.currentTime, 0.015);
      gateRafRef.current = requestAnimationFrame(tick);
    };
    tick();
  }

  function onPick(file: File | undefined) {
    if (!file || exportingRef.current) return;
    const verdict = validateVideoFile(file);
    if (verdict === "not-video") { toast.error(text.notVideo); return; }
    if (verdict === "too-big") { toast.error(text.tooBig); return; }
    stopAutoCaptions();
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setVideoUrl(url);
    setFileName(file.name);
    setDuration(0);
    setProgress(0);
    setCues([]);
    setTranscript("");
    nowRef.current = 0; setActiveId(null);
  }

  function makeCuesFromTranscript() {
    if (!duration) { toast.error(text.needVideo); return; }
    setCues(transcriptToCues(transcript, duration));
  }

  function startAutoCaptions() {
    if (listeningRef.current || exportingRef.current) return; // re-entry guard
    const Recognition = getSpeechRecognition();
    const video = videoRef.current;
    if (!Recognition || !video) { toast.error(text.autoUnsupported); return; }
    ensureGraph();
    const rec = new Recognition();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;
    const startRecognition = () => {
      try {
        // Newer Chrome can recognise an audio track directly; older browsers
        // throw and we fall back to the microphone (UI warns about this).
        const stream = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
        const track = stream?.getAudioTracks()[0];
        const startWithTrack = rec.start as (track?: MediaStreamTrack) => void;
        if (track) startWithTrack.call(rec, track);
        else rec.start();
      } catch {
        rec.start();
      }
    };
    const startedAt = video.currentTime;
    let finalText = "";
    rec.onresult = (event: {
      resultIndex: number;
      results: ArrayLike<{ isFinal: boolean; [i: number]: { transcript: string } }>;
    }) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result?.isFinal) finalText = `${finalText} ${result[0]?.transcript ?? ""}`.trim();
      }
      if (finalText) {
        setTranscript(finalText);
        const span = Math.max(1, (duration || video.duration || 0) - startedAt);
        setCues(
          transcriptToCues(finalText, span).map((c) =>
            clampCue({ ...c, start: c.start + startedAt, end: c.end + startedAt }, duration),
          ),
        );
      }
    };
    rec.onerror = (e?: { error?: string }) => {
      if (e?.error === "no-speech" || e?.error === "aborted") return; // onend restarts
      stopListeningRef.current = true;
      listeningRef.current = false;
      setListening(false);
      toast.error(text.autoUnsupported);
    };
    rec.onend = () => {
      // Browsers stop recognition after pauses; restart while user wants it.
      if (listeningRef.current && !stopListeningRef.current && !video.ended && !video.paused && !exportingRef.current) {
        try { startRecognition(); return; } catch { /* fall through */ }
      }
      listeningRef.current = false;
      setListening(false);
    };
    recognitionRef.current = rec;
    stopListeningRef.current = false;
    try {
      startRecognition();
    } catch {
      toast.error(text.autoUnsupported); return;
    }
    listeningRef.current = true;
    setListening(true);
    void video.play().catch(() => undefined);
  }

  function stopAutoCaptions() {
    stopListeningRef.current = true;
    listeningRef.current = false;
    try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    videoRef.current?.pause();
    setListening(false);
  }

  function drawCaption(ctx2d: CanvasRenderingContext2D, width: number, height: number, cue: CaptionCue | null) {
    if (!cue?.text.trim()) return;
    const fontPx = Math.round((width * 0.045 * captionScale) / 100);
    ctx2d.font = `700 ${fontPx}px system-ui, sans-serif`;
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "bottom";
    const lines = wrapCaption(cue.text, Math.max(18, Math.floor(width / (fontPx * 0.52))), 2);
    const lineH = fontPx * 1.25;
    const pad = fontPx * 0.45;
    const boxH = lines.length * lineH + pad * 1.2;
    const boxW = Math.min(width * 0.94, Math.max(...lines.map((l) => ctx2d.measureText(l).width)) + pad * 2);
    const x = (width - boxW) / 2;
    const y = height - boxH - height * 0.045;
    ctx2d.fillStyle = "rgba(0,0,0,0.72)";
    roundedRectPath(ctx2d, x, y, boxW, boxH, fontPx * 0.35);
    ctx2d.fill();
    ctx2d.fillStyle = "#ffffff";
    lines.forEach((line, i) => {
      ctx2d.fillText(line, width / 2, y + pad * 0.6 + lineH * (i + 1) - fontPx * 0.18);
    });
  }

  async function exportVideo() {
    // Synchronous guard before any await: double-taps cannot start two exports.
    if (exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    setProgress(0);
    cancelExportRef.current = false;
    stopAutoCaptions();
    const video = videoRef.current;
    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let wakeLock: WakeLockSentinel | null = null;
    const prev = video ? { volume: video.volume, muted: video.muted, rate: video.playbackRate } : null;
    try {
      if (!video || !videoUrl) { toast.error(text.needVideo); return; }
      if (typeof MediaRecorder === "undefined") { toast.error(text.noRecorder); return; }
      const mime = pickExportMime((m) => MediaRecorder.isTypeSupported(m));
      if (!mime) { toast.error(text.noRecorder); return; }
      const graph = ensureGraph();
      if (!graph) { toast.error(text.failed); return; }
      await graph.ctx.resume().catch(() => undefined);
      const fullDuration = duration || (Number.isFinite(video.duration) ? video.duration : 0);
      const endAt = clampExportDuration(fullDuration);
      if (fullDuration > MAX_EXPORT_DURATION_S) toast(text.exportCapped);
      const { width, height } = exportSize(video.videoWidth, video.videoHeight);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d || typeof canvas.captureStream !== "function") { toast.error(text.noRecorder); return; }
      // Clone the graph's audio track so cleanup stopping tracks cannot
      // kill the destination track needed by future exports.
      stream = new MediaStream([
        ...canvas.captureStream(30).getVideoTracks(),
        ...graph.dest.stream.getAudioTracks().map((t) => t.clone()),
      ]);
      recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: exportBitrate(width, height, endAt),
        audioBitsPerSecond: 128_000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      let recorderError: Error | null = null;
      const finished = new Promise<void>((resolve, reject) => {
        recorder!.onstop = () => resolve();
        recorder!.onerror = () => { recorderError = new Error("recorder"); reject(recorderError); };
      });
      finished.catch(() => undefined);
      wakeLock = await navigator.wakeLock?.request("screen").catch(() => null);
      // Force full-volume realtime playback for capture; restored in finally.
      video.volume = 1;
      video.muted = false;
      video.playbackRate = 1;
      video.pause();
      video.currentTime = 0;
      await new Promise<void>((resolve) => {
        const onSeeked = () => { video.removeEventListener("seeked", onSeeked); resolve(); };
        video.addEventListener("seeked", onSeeked);
        setTimeout(resolve, 800);
      });
      const drawFrame = () => {
        ctx2d.drawImage(video, 0, 0, width, height);
        drawCaption(ctx2d, width, height, activeCue(cues, video.currentTime));
      };
      drawFrame(); // first frame rendered before recording starts
      recorder.start(250);
      await video.play();
      startGateLoop();
      const deadline = Date.now() + endAt * 1000 + 20_000;
      await new Promise<void>((resolve, reject) => {
        let lastPct = -1;
        const frame = () => {
          if (recorderError) return reject(recorderError);
          drawFrame();
          const pct = endAt ? Math.min(100, Math.round((video.currentTime / endAt) * 100)) : 0;
          if (pct !== lastPct) { lastPct = pct; setProgress(pct); }
          if (cancelExportRef.current || video.ended || (endAt > 0 && video.currentTime >= endAt)) return resolve();
          if (Date.now() > deadline) return reject(new Error("export timeout"));
          requestAnimationFrame(frame);
        };
        frame();
      });
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
      await finished;
      if (cancelExportRef.current) return;
      const blob = new Blob(chunks, { type: mime });
      if (!blob.size) throw new Error("empty export");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `noquit-cleaned.${extensionForMime(mime)}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast.success(text.done);
    } catch {
      toast.error(text.failed);
    } finally {
      try { if (recorder && recorder.state !== "inactive") recorder.stop(); } catch { /* already stopped */ }
      stream?.getTracks().forEach((t) => t.stop());
      if (video && prev) {
        video.pause();
        video.volume = prev.volume;
        video.muted = prev.muted;
        video.playbackRate = prev.rate;
      }
      void wakeLock?.release().catch(() => undefined);
      exportingRef.current = false;
      setExporting(false);
      setProgress(0);
    }
  }

  function downloadSrt() {
    const blob = new Blob([cuesToSrt(cues)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "noquit-captions.srt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  const patchCue = (id: string, part: Partial<CaptionCue>) =>
    setCues((prev) => prev.map((c) => (c.id === id ? clampCue({ ...c, ...part }, duration) : c)));

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="mx-auto grid w-full max-w-3xl gap-5 px-1 pb-10">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          {text.privacy}
        </p>

        <label className="grid cursor-pointer place-items-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center">
          <Upload className="h-6 w-6 text-primary" />
          <span className="font-medium">{videoUrl ? text.change : text.choose}</span>
          {fileName ? <span className="max-w-full truncate text-xs text-muted-foreground">{fileName}</span> : null}
          <input
            type="file"
            accept="video/*"
            className="hidden"
            disabled={exporting}
            onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }}
          />
        </label>

        {videoUrl ? (
          <>
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <video
                ref={videoRef}
                src={videoUrl}
                controls={!exporting}
                playsInline
                onError={() => toast.error(text.failed)}
                className="max-h-[60vh] w-full"
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  const d = Number.isFinite(v.duration) ? v.duration : 0;
                  setDuration(d);
                  if (d > MAX_EXPORT_DURATION_S) toast(text.exportCapped);
                }}
                onPlay={() => {
                  const g = ensureGraph();
                  void g?.ctx.resume().catch(() => undefined);
                  startGateLoop();
                }}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  nowRef.current = t;
                  const id = activeCue(cues, t)?.id ?? null;
                  if (id !== activeId) setActiveId(id);
                }}
              />
              {currentCue ? (
                <div className="pointer-events-none absolute inset-x-3 bottom-12 flex justify-center">
                  <span
                    className="rounded-lg bg-black/75 px-3 py-1.5 text-center font-bold leading-snug text-white"
                    style={{ fontSize: `${(captionScale / 100) * 1.05}rem` }}
                  >
                    {currentCue.text}
                  </span>
                </div>
              ) : null}
            </div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Volume2 className="h-4 w-4 text-primary" /> {text.cleanedPreview}
            </p>

            <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4">
              <div className="grid gap-2">
                <Label>
                  {text.strength}: {strength}%
                </Label>
                <Slider disabled={exporting} value={[strength]} min={0} max={100} step={1} onValueChange={([v]) => setStrength(v ?? 70)} />
              </div>
              <div className="grid gap-2">
                <Label>
                  {text.boost}: {boost}%
                </Label>
                <Slider disabled={exporting} value={[boost]} min={0} max={100} step={1} onValueChange={([v]) => setBoost(v ?? 60)} />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{text.honestNote}</p>
            </div>

            <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4">
              <h2 className="flex items-center gap-2 font-semibold">
                <Captions className="h-5 w-5 text-primary" /> {text.captionsTitle}
              </h2>
              {recognitionSupported ? (
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor="speech-lang">{text.langLabel}</Label>
                    <select
                      id="speech-lang"
                      value={speechLang}
                      disabled={exporting || listening}
                      onChange={(e) => setSpeechLang(e.target.value)}
                      className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                    >
                      {SPEECH_LANGS.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                    {listening ? (
                      <Button type="button" variant="destructive" onClick={stopAutoCaptions}>
                        {text.autoStop}
                      </Button>
                    ) : (
                      <Button type="button" disabled={exporting} onClick={startAutoCaptions}>
                        <Mic className="mr-2 h-4 w-4" /> {text.autoCaptions}
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {listening ? text.autoListening : text.autoMicNote}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{text.autoUnsupported}</p>
              )}

              <div className="grid gap-2">
                <Label htmlFor="transcript">{text.transcript}</Label>
                <Textarea
                  id="transcript"
                  value={transcript}
                  placeholder={text.transcriptPlaceholder}
                  rows={3}
                  disabled={exporting}
                  onChange={(e) => setTranscript(e.target.value)}
                />
                <Button type="button" variant="outline" onClick={makeCuesFromTranscript} disabled={exporting || !transcript.trim()}>
                  {text.makeCues}
                </Button>
              </div>

              <div className="grid gap-2">
                <Label>
                  {text.captionSize}: {captionScale}%
                </Label>
                <Slider
                  disabled={exporting}
                  value={[captionScale]}
                  min={70}
                  max={150}
                  step={5}
                  onValueChange={([v]) => setCaptionScale(v ?? 100)}
                />
              </div>

              {sortCues(cues).map((cue) => (
                <div key={cue.id} className="grid gap-2 rounded-xl border border-border/70 p-3">
                  <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                    <label className="grid gap-1 text-xs text-muted-foreground">
                      {text.cueStart}
                      <Input
                        type="number"
                        min={0}
                        step={0.1}
                        value={cue.start}
                        disabled={exporting}
                        onChange={(e) => patchCue(cue.id, { start: Number(e.target.value) })}
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">
                      {text.cueEnd}
                      <Input
                        type="number"
                        min={0}
                        step={0.1}
                        value={cue.end}
                        disabled={exporting}
                        onChange={(e) => patchCue(cue.id, { end: Number(e.target.value) })}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCues((prev) => prev.filter((c) => c.id !== cue.id))}
                    >
                      {text.removeCue}
                    </Button>
                  </div>
                  <Input
                    aria-label={text.cueText}
                    value={cue.text}
                    disabled={exporting}
                    onChange={(e) =>
                      setCues((prev) => prev.map((c) => (c.id === cue.id ? { ...c, text: e.target.value } : c)))
                    }
                  />
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCues((prev) => [
                      ...prev,
                      clampCue(
                        { id: newCueId(), start: nowRef.current, end: nowRef.current + 2, text: "" },
                        duration || nowRef.current + 2,
                      ),
                    ])
                  }
                >
                  {text.addCue}
                </Button>
                {cues.length ? (
                  <Button type="button" variant="outline" size="sm" disabled={exporting} onClick={downloadSrt}>
                    {text.downloadSrt}
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="grid gap-2">
              {exporting ? (
                <>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {text.exporting} {progress}%
                  </p>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      cancelExportRef.current = true;
                    }}
                  >
                    {text.cancel}
                  </Button>
                </>
              ) : (
                <Button type="button" size="lg" className="btn-green" onClick={() => void exportVideo()}>
                  <Download className="mr-2 h-5 w-5" /> {text.export}
                </Button>
              )}
              <p className="text-xs text-muted-foreground">{text.exportNote}</p>
            </div>
          </>
        ) : null}
      </div>
    </CommunityShell>
  );
}
