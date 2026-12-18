import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, ImageIcon, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { reportHealth } from "@/lib/health-client";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageContext";
import { videoBackgroundChangerTexts } from "@/i18n/video-background-changer";
import {
  BG_CHOICES,
  EXPORT_AUDIO_BITRATE,
  EXPORT_VIDEO_BITRATE,
  MAX_DURATION_S,
  clampExportEnd,
  coverRect,
  drawSolid,
  exportSize720,
  maskToRgbaWithBounds,
  validatePhoto,
  validateVideo,
  personGrade,
  bgBlurPx,
  contactShadow,
  maskBlurPx,
  shouldAbortSegmentation,
  LIGHT_WRAP_ALPHA,
  lightWrapGrowPx,
  type BgChoice,
} from "@/lib/video-background-changer";
import { extensionForMime, pickExportMime } from "@/lib/video-voice-cleaner";

// Video Background Changer — on-device MediaPipe Selfie Segmenter.
// Library + model lazy-load from CDN on first use (like Background
// Remover's ORT), video itself never leaves the device. Guest-open.
// Export: canvas composite + original audio -> MediaRecorder, realtime,
// max 30s / 720p in v1.

export const Route = createFileRoute("/_authenticated/video-background-changer")({
  head: () => ({
    meta: [
      { title: "Video Background Changer — NO QUIT AI" },
      {
        name: "description",
        content: "Change your video background to office, desk, blur or your photo — free on your phone, no account, nothing uploaded.",
      },
      { property: "og:title", content: "Video Background Changer — NO QUIT AI" },
      { property: "og:description", content: "Car se office ek click mein. No coding, no account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VideoBackgroundChangerPage,
});

const TASKS_VERSION = "0.10.14";
const TASKS_CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

type SegmentResult = {
  categoryMask?: { getAsUint8Array(): Uint8Array; width: number; height: number; close?: () => void };
  confidenceMasks?: { getAsFloat32Array(): Float32Array; width: number; height: number; close?: () => void }[];
  close?: () => void;
};
type Segmenter = {
  segmentForVideo(video: HTMLVideoElement, ts: number, cb: (r: SegmentResult) => void): void;
  close?: () => void;
};

let segmenterPromise: Promise<Segmenter> | null = null;
function loadSegmenter(): Promise<Segmenter> {
  segmenterPromise ??= (async () => {
    const vision = (await import(/* @vite-ignore */ `${TASKS_CDN}/vision_bundle.mjs`)) as {
      FilesetResolver: { forVisionTasks(wasm: string): Promise<unknown> };
      ImageSegmenter: {
        createFromOptions(fileset: unknown, opts: unknown): Promise<Segmenter>;
      };
    };
    const fileset = await vision.FilesetResolver.forVisionTasks(`${TASKS_CDN}/wasm`);
    const opts = (delegate: string) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      outputCategoryMask: true,
      outputConfidenceMasks: true,
    });
    try {
      return await vision.ImageSegmenter.createFromOptions(fileset, opts("GPU"));
    } catch {
      return vision.ImageSegmenter.createFromOptions(fileset, opts("CPU"));
    }
  })().catch((e) => {
    segmenterPromise = null;
    throw e;
  });
  return segmenterPromise;
}

function VideoBackgroundChangerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = videoBackgroundChangerTexts(lang);

  const [fileName, setFileName] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [bg, setBg] = useState<BgChoice>("office");
  const [customUrl, setCustomUrl] = useState<string | null>(null);
  const [modelState, setModelState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const segmenterRef = useRef<Segmenter | null>(null);
  const bgRef = useRef<BgChoice>("office");
  bgRef.current = bg;
  const customImgRef = useRef<HTMLImageElement | null>(null);
  const bgImgRef = useRef<Partial<Record<BgChoice, HTMLImageElement>>>({});
  const rafRef = useRef(0);
  const cancelRef = useRef(false);
  const lastTsRef = useRef(-1);
  const lastFrameTimeRef = useRef(-1);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const personCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskBufRef = useRef<Uint8ClampedArray<ArrayBuffer> | undefined>(undefined);
  const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const exportingRef = useRef(false);
  const videoUrlRef = useRef<string | null>(null);
  const customUrlRef = useRef<string | null>(null);
  const segmentFailuresRef = useRef(0);
  const segmentFailedRef = useRef(false);
  const smallCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    cancelRef.current = true;
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    if (customUrlRef.current) URL.revokeObjectURL(customUrlRef.current);
  }, []);

  async function ensureModel() {
    if (segmenterRef.current) return segmenterRef.current;
    setModelState("loading");
    try {
      const seg = await loadSegmenter();
      segmenterRef.current = seg;
      setModelState("ready");
      return seg;
    } catch {
      setModelState("failed");
      reportHealth("tool_failure", "video-background-changer", "tool failed"); toast.error(text.modelFailed);
      return null;
    }
  }

  // ctx.filter is silently ignored on some Safari/WebViews: probe once by
  // setting a filter and reading it back.
  const filterOkRef = useRef<boolean | null>(null);
  function canvasFilterOk(ctx: CanvasRenderingContext2D): boolean {
    if (filterOkRef.current !== null) return filterOkRef.current;
    try {
      ctx.save();
      ctx.filter = "blur(2px)";
      filterOkRef.current = ctx.filter !== "none" && ctx.filter !== "";
      ctx.restore();
    } catch { filterOkRef.current = false; }
    return filterOkRef.current;
  }
  /** Blur by downscaling to a tiny canvas and upscaling (smoothing on) —
   *  used when ctx.filter is unsupported so we never show the sharp original. */
  function drawPreblurred(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number) {
    const small = smallCanvasRef.current ?? document.createElement("canvas");
    smallCanvasRef.current = small;
    small.width = Math.max(8, Math.round(w / 24));
    small.height = Math.max(8, Math.round(h / 24));
    const sctx = small.getContext("2d");
    if (!sctx) { ctx.drawImage(src, 0, 0, w, h); return; }
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(src, 0, 0, sw, sh, 0, 0, small.width, small.height);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, w, h);
    ctx.restore();
  }

  // Photo backgrounds are static: pre-render blur+vignette once per
  // choice/size instead of a full-frame blur filter every frame.
  function photoBgCanvas(choice: BgChoice, img: HTMLImageElement, w: number, h: number) {
    const key = `${choice}:${img.src.slice(-24)}:${w}x${h}`;
    if (bgCacheRef.current?.key === key) return bgCacheRef.current.canvas;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const cx = c.getContext("2d");
    if (!cx) return c;
    if (canvasFilterOk(cx)) {
      const r = coverRect(img.naturalWidth, img.naturalHeight, w * 1.03, h * 1.03);
      cx.save();
      cx.filter = `blur(${bgBlurPx(choice, w)}px) saturate(0.98) contrast(1.0) brightness(0.99)`;
      cx.drawImage(img, r.x - w * 0.015, r.y - h * 0.015, r.width, r.height);
      cx.restore();
    } else {
      drawPreblurred(cx, img, img.naturalWidth, img.naturalHeight, w, h);
    }
    const vg = cx.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0, "rgba(255,255,255,0.04)");
    vg.addColorStop(1, "rgba(0,0,0,0.16)");
    cx.fillStyle = vg;
    cx.fillRect(0, 0, w, h);
    bgCacheRef.current = { key, canvas: c };
    return c;
  }

  function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, video: HTMLVideoElement) {
    const choice = bgRef.current;
    if (choice === "office" || choice === "desk") {
      let img = bgImgRef.current[choice];
      if (!img) {
        img = new Image();
        img.onload = () => { bgCacheRef.current = null; void renderStillFrame(); };
        bgImgRef.current[choice] = img;
        void import("@/lib/bg-images").then((m) => {
          img!.src = choice === "office" ? m.OFFICE_BG : m.DESK_BG;
        });
      }
      if (img.complete && img.naturalWidth) {
        ctx.drawImage(photoBgCanvas(choice, img, w, h), 0, 0);
      } else {
        // Neutral gradient while the HD photo loads — no cartoon flash.
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "#334155"); g.addColorStop(1, "#0f172a");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
    }
    else if (choice === "blur") {
      if (canvasFilterOk(ctx)) {
        ctx.save();
        ctx.filter = `blur(${Math.max(8, w * 0.02)}px)`;
        const r = coverRect(video.videoWidth, video.videoHeight, w * 1.08, h * 1.08);
        ctx.drawImage(video, r.x - w * 0.04, r.y - h * 0.04, r.width, r.height);
        ctx.restore();
      } else {
        // No ctx.filter: preblur via tiny canvas, never the sharp original.
        drawPreblurred(ctx, video, video.videoWidth, video.videoHeight, w, h);
      }
    } else if (choice === "custom" && customImgRef.current) {
      ctx.drawImage(photoBgCanvas(choice, customImgRef.current, w, h), 0, 0);
    } else if (choice === "custom") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#334155"); g.addColorStop(1, "#0f172a");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    else drawSolid(ctx, w, h, choice);
  }

  function composite(result: SegmentResult) {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;
    const { width: w, height: h } = exportSize720(video.videoWidth, video.videoHeight);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawBackground(ctx, w, h, video);

    // Person layer: video frame masked by segmentation.
    const mask = result.confidenceMasks?.[result.confidenceMasks.length - 1] ?? null;
    const cat = result.categoryMask ?? null;
    const mw = mask?.width ?? cat?.width ?? 0;
    const mh = mask?.height ?? cat?.height ?? 0;
    if (!mw || !mh) return;
    const rawMask = mask ? mask.getAsFloat32Array() : cat!.getAsUint8Array();
    const { rgba, bounds } = maskToRgbaWithBounds(rawMask, mw, mh, mask ? "confidence" : "category", maskBufRef.current);
    maskBufRef.current = rgba;
    const maskCanvas = maskCanvasRef.current ?? document.createElement("canvas");
    maskCanvasRef.current = maskCanvas;
    if (maskCanvas.width !== mw || maskCanvas.height !== mh) { maskCanvas.width = mw; maskCanvas.height = mh; }
    const mctx = maskCanvas.getContext("2d");
    if (!mctx) return;
    mctx.putImageData(new ImageData(rgba, mw, mh), 0, 0);

    const person = personCanvasRef.current ?? document.createElement("canvas");
    personCanvasRef.current = person;
    if (person.width !== w || person.height !== h) { person.width = w; person.height = h; }
    else person.getContext("2d")?.clearRect(0, 0, w, h);
    const pctx = person.getContext("2d");
    if (!pctx) return;
    // CRITICAL: previous frame left destination-in set; without this reset
    // the person is masked away from frame 2 onward (disappearing person).
    pctx.globalCompositeOperation = "source-over";
    pctx.globalAlpha = 1;
    pctx.filter = "none";
    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = "high";
    // Colour-grade the person into the background light (office = cool daylight).
    pctx.save();
    pctx.filter = personGrade(bgRef.current);
    pctx.drawImage(video, 0, 0, w, h);
    pctx.restore();
    pctx.globalCompositeOperation = "destination-in";
    pctx.save();
    // Tighter feather: cut the original-room fringe that made it look pasted.
    pctx.filter = `blur(${maskBlurPx(w, h)}px)`;
    pctx.drawImage(maskCanvas, 0, 0, w, h);
    pctx.restore();
    pctx.globalCompositeOperation = "source-over";

    const photoBg = bgRef.current === "office" || bgRef.current === "desk" || bgRef.current === "custom";
    if (photoBg) {
      // Contact shadow: soft dark pool under the person grounds them in the room.
      if (bounds) {
        const sh = contactShadow(bounds, w, h);
        ctx.save();
        ctx.translate(sh.cx, sh.cy);
        ctx.scale(1, sh.ry / sh.rx);
        const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, sh.rx);
        sg.addColorStop(0, "rgba(10,15,25,0.42)");
        sg.addColorStop(0.65, "rgba(10,15,25,0.20)");
        sg.addColorStop(1, "rgba(10,15,25,0)");
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(0, 0, sh.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // Drop shadow + light wrap need ctx.filter; without it they would
      // draw a sharp ghost of the person, so skip them entirely.
      if (canvasFilterOk(ctx)) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.filter = `blur(${Math.max(6, Math.min(w, h) * 0.018)}px) brightness(0)`;
      ctx.drawImage(person, 0, Math.max(4, h * 0.014));
      ctx.restore();
      // Light wrap: faint background light bleeding around the silhouette.
      ctx.save();
      ctx.globalAlpha = LIGHT_WRAP_ALPHA;
      ctx.globalCompositeOperation = "screen";
      ctx.filter = `blur(${Math.max(3, Math.min(w, h) * 0.008)}px) brightness(1.6) saturate(0.6)`;
      const grow = lightWrapGrowPx(w);
      ctx.drawImage(person, -grow, -grow, w + grow * 2, h + grow * 2);
      ctx.restore();
      }
    }
    ctx.drawImage(person, 0, 0);
    if (photoBg) {
      // Gentle vignette ties foreground + background into one photo.
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.78);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(8,12,20,0.20)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Render one segmented frame while paused (load / seek / bg change),
  // otherwise preview at 0:00 is just the empty background.
  function noteSegmentFailure() {
    segmentFailuresRef.current += 1;
    if (exportingRef.current && shouldAbortSegmentation(segmentFailuresRef.current)) {
      segmentFailedRef.current = true;
      cancelRef.current = true; // abort export rather than record empty bg
    }
  }

  async function renderStillFrame(): Promise<void> {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return;
    const seg = await ensureModel();
    if (!seg || videoRef.current !== video) return;
    const ts = Math.max(performance.now(), lastTsRef.current + 1);
    lastTsRef.current = ts;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 1500);
      try {
        seg.segmentForVideo(video, ts, (r) => {
          clearTimeout(timer);
          segmentFailuresRef.current = 0;
          composite(r); closeResult(r); resolve();
        });
      } catch {
        clearTimeout(timer);
        noteSegmentFailure();
        resolve();
      }
    });
  }

  useEffect(() => {
    if (videoUrl) void renderStillFrame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bg, customUrl]);

  function startPreviewLoop() {
    cancelAnimationFrame(rafRef.current);
    const tick = () => {
      const video = videoRef.current;
      const seg = segmenterRef.current;
      if (!video || video.paused || video.ended) return; // onPlay restarts
      if (seg && video.readyState >= 2 && video.currentTime !== lastFrameTimeRef.current) {
        lastFrameTimeRef.current = video.currentTime;
        const ts = Math.max(performance.now(), lastTsRef.current + 1);
        lastTsRef.current = ts;
        try {
          seg.segmentForVideo(video, ts, (r) => {
            segmentFailuresRef.current = 0;
            composite(r); closeResult(r);
          });
        } catch { noteSegmentFailure(); }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
  }

  function closeResult(r: SegmentResult) {
    r.categoryMask?.close?.();
    r.confidenceMasks?.forEach((m) => m.close?.());
    r.close?.();
  }

  function onPick(file: File | undefined) {
    if (!file || exportingRef.current) return;
    const verdict = validateVideo(file);
    if (verdict === "not-video") { toast.error(text.notVideo); return; }
    if (verdict === "too-big") { toast.error(text.tooBig); return; }
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setDuration(0);
    setProgress(0);
    lastFrameTimeRef.current = -1;
    segmentFailuresRef.current = 0;
    maskBufRef.current = undefined;
    setVideoUrl(url);
    setFileName(file.name);
    void ensureModel().then((seg) => seg && startPreviewLoop());
  }

  function onPickPhoto(file: File | undefined) {
    if (!file || exportingRef.current) return;
    const verdict = validatePhoto(file);
    if (verdict !== "ok") { toast.error(verdict === "too-big" ? text.tooBig : text.notVideo); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (customUrlRef.current) URL.revokeObjectURL(customUrlRef.current);
      customUrlRef.current = url;
      customImgRef.current = img;
      bgCacheRef.current = null;
      setCustomUrl(url);
      setBg("custom");
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast.error(text.failed); };
    img.src = url;
  }

  async function exportVideo() {
    // Synchronous guard before any await: double-taps cannot start two exports.
    if (exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    setProgress(0);
    cancelRef.current = false;
    segmentFailedRef.current = false;
    segmentFailuresRef.current = 0;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let wakeLock: WakeLockSentinel | null = null;
    const prev = video ? { volume: video.volume, muted: video.muted, rate: video.playbackRate } : null;
    try {
      if (!video || !canvas || !videoUrl) { toast.error(text.needVideo); return; }
      if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
        toast.error(text.noRecorder);
        return;
      }
      const mime = pickExportMime((m) => MediaRecorder.isTypeSupported(m));
      if (!mime) { toast.error(text.noRecorder); return; }
      const seg = await ensureModel();
      if (!seg) return;
      const endAt = clampExportEnd(duration || video.duration || MAX_DURATION_S);
      let audioTracks: MediaStreamTrack[] = [];
      try {
        const captured = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
        // Clone so stopping our tracks in cleanup cannot kill the element's.
        audioTracks = (captured?.getAudioTracks() ?? []).map((t) => t.clone());
      } catch {
        audioTracks = [];
      }
      if (!audioTracks.length) toast(text.noAudio);
      stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...audioTracks]);
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: EXPORT_VIDEO_BITRATE, audioBitsPerSecond: EXPORT_AUDIO_BITRATE });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      let recorderError: Error | null = null;
      const finished = new Promise<void>((resolve, reject) => {
        recorder!.onstop = () => resolve();
        recorder!.onerror = () => { recorderError = new Error("recorder"); reject(recorderError); };
      });
      finished.catch(() => undefined); // handled below / in finally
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
      // Render the first segmented frame before recording starts.
      await renderStillFrame();
      startPreviewLoop();
      recorder.start(250);
      await video.play();
      startPreviewLoop();
      const deadline = Date.now() + endAt * 1000 + 20_000;
      await new Promise<void>((resolve, reject) => {
        let lastPct = -1;
        const check = () => {
          if (recorderError) return reject(recorderError);
          const pct = endAt ? Math.min(100, Math.round((video.currentTime / endAt) * 100)) : 0;
          if (pct !== lastPct) { lastPct = pct; setProgress(pct); }
          if (cancelRef.current || video.ended || video.currentTime >= endAt) return resolve();
          if (Date.now() > deadline) return reject(new Error("export timeout"));
          requestAnimationFrame(check);
        };
        check();
      });
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
      await finished;
      if (segmentFailedRef.current) { toast.error(text.failed); return; }
      if (cancelRef.current) return;
      const blob = new Blob(chunks, { type: mime });
      if (!blob.size) throw new Error("empty");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `noquit-background.${extensionForMime(mime)}`;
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

  const labels: Record<BgChoice, string> = {
    office: text.office, desk: text.desk, blur: text.blur,
    white: text.white, black: text.black, green: text.green, custom: text.custom,
  };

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
          <input type="file" accept="video/*" className="hidden" disabled={exporting} onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>

        {videoUrl ? (
          <>
            {modelState === "loading" ? <p className="text-sm text-muted-foreground">{text.loadingModel}</p> : null}
            {modelState === "ready" ? <p className="text-sm text-muted-foreground">{text.ready}</p> : null}

            <div className="overflow-hidden rounded-2xl bg-black">
              <canvas ref={canvasRef} className="mx-auto block h-auto max-h-[60vh] w-auto max-w-full" />
              <video
                ref={videoRef}
                src={videoUrl}
                controls={!exporting}
                playsInline
                onError={() => toast.error(text.failed)}
                className="h-14 w-full"
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setDuration(v.duration || 0);
                  if ((v.duration || 0) > MAX_DURATION_S) toast(text.tooLong);
                  const { width, height } = exportSize720(v.videoWidth, v.videoHeight);
                  if (canvasRef.current) {
                    canvasRef.current.width = width;
                    canvasRef.current.height = height;
                    const ctx = canvasRef.current.getContext("2d");
                    if (ctx) drawBackground(ctx, width, height, v);
                  }
                }}
                onLoadedData={() => void renderStillFrame()}
                onSeeked={() => { if (videoRef.current?.paused) void renderStillFrame(); }}
                onPause={() => void renderStillFrame()}
                onPlay={() => {
                  void ensureModel().then((seg) => seg && startPreviewLoop());
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">{text.previewNote}</p>

            <div className="grid gap-3 rounded-2xl border border-border bg-card/60 p-4">
              <h2 className="font-semibold">{text.chooseBg}</h2>
              <div className="flex flex-wrap gap-2">
                {BG_CHOICES.map((choice) => (
                  <Button
                    key={choice}
                    type="button"
                    variant={bg === choice ? "default" : "outline"}
                    size="sm"
                    disabled={exporting}
                    onClick={() => setBg(choice)}
                  >
                    {labels[choice]}
                  </Button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <ImageIcon className="h-4 w-4 text-primary" />
                {text.choosePhoto}
                <input type="file" accept="image/*" className="hidden" disabled={exporting} onChange={(e) => { onPickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">{text.honestNote}</p>
            </div>

            <div className="grid gap-2">
              {exporting ? (
                <>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="text-sm text-muted-foreground">{text.exporting} {progress}%</p>
                  <Button type="button" variant="destructive" onClick={() => { cancelRef.current = true; }}>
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
