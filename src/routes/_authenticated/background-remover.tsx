import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Download,
  Eraser,
  FlipHorizontal2,
  ImagePlus,
  Loader2,
  Mountain,
  RotateCcw,
  Sun,
  Sunset,
  Moon,
  Undo2,
  Wand2,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { reportHealth } from "@/lib/health-client";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { backgroundRemoverTexts } from "@/i18n/background-remover";
import {
  BACKGROUND_PRESETS,
  MAX_WORKING_DIMENSION,
  PREVIEW_MAX_DIMENSION,
  capDimensions,
  compositeOver,
  isImageFileTooLarge,
  type BackgroundChoice,
} from "@/lib/background-remover";
import {
  alphaBounds,
  autoFitTransform,
  drawSoftShadow,
  lightFilterCss,
  mirroredBounds,
  shadowEllipse,
  type LightFilter,
} from "@/lib/background-merge";
import { coverRect, drawScene, placedRect, SCENE_IDS, type SceneId } from "@/lib/background-scenes";
import {
  decodeImageCapped,
  removeBackground,
  type CutoutResult,
} from "@/lib/background-remover-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/background-remover")({
  head: () => ({
    meta: [
      { title: "Background Remover — NO QUIT AI" },
      {
        name: "description",
        content:
          "Remove a photo background free on your phone, or merge your photo onto a sunrise, mountain or beach background. Your photo never leaves your device.",
      },
      { property: "og:title", content: "Background Remover — NO QUIT AI" },
      {
        property: "og:description",
        content:
          "Clean product photos and photo merges in seconds, right on your phone. No upload, no cost.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BackgroundRemoverPage,
});

type Status = "idle" | "working" | "done" | "error";

/** What sits behind the cut-out: a plain preset, a drawn scene, or the
 *  user's own uploaded background picture. Scene/custom allow drag,
 *  pinch-resize, flip and a soft ground shadow. */
type Backdrop =
  | { kind: "preset"; choice: BackgroundChoice }
  | { kind: "scene"; scene: SceneId }
  | { kind: "custom" };

const PRESET_LABEL_KEYS = {
  transparent: "bgTransparent",
  white: "bgWhite",
  black: "bgBlack",
  sky: "bgSky",
  rose: "bgRose",
  mint: "bgMint",
  sand: "bgSand",
  "gradient-blue": "bgGradientBlue",
  "gradient-sunset": "bgGradientSunset",
  "gradient-green": "bgGradientGreen",
  "gradient-night": "bgGradientNight",
} as const;

const SCENE_LABEL_KEYS = {
  mountain: "sceneMountain",
  city: "sceneCity",
  beach: "sceneBeach",
  forest: "sceneForest",
  sunset: "sceneSunset",
} as const;

const TOO_LARGE_TEXT: Record<string, string> = {
  ur: "Photo bohat bari hai (30 MB se zyada). Choti photo chuno.",
  en: "This photo is too large (over 30 MB). Choose a smaller photo.",
  hi: "यह फ़ोटो बहुत बड़ी है (30 MB से अधिक)। छोटी फ़ोटो चुनें।",
  ar: "هذه الصورة كبيرة جداً (أكثر من 30 MB). اختر صورة أصغر.",
};

const MIN_SCALE = 0.3;
const MAX_SCALE = 1.6;
const clampScale = (v: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
const clampOffset = (v: number) => Math.min(0.75, Math.max(-0.75, v));

function presetSwatch(choice: BackgroundChoice): React.CSSProperties {
  if (choice.kind === "transparent") {
    return {
      backgroundImage: "conic-gradient(#d4d4d8 25%, #ffffff 0 50%, #d4d4d8 0 75%, #ffffff 0)",
      backgroundSize: "12px 12px",
    };
  }
  if (choice.kind === "color") return { backgroundColor: choice.hex };
  return { backgroundImage: `linear-gradient(180deg, ${choice.from}, ${choice.to})` };
}

/** Small live-drawn thumbnail for a procedural scene (no image assets). */
function SceneThumb({ scene }: { scene: SceneId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) drawScene(ctx, canvas.width, canvas.height, scene);
  }, [scene]);
  return <canvas ref={ref} width={96} height={72} className="h-full w-full object-cover" />;
}

function BackgroundRemoverPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = backgroundRemoverTexts(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [modelPercent, setModelPercent] = useState<number | null>(null);
  // Ref mirror: onPick's catch reads the latest percent, not the stale
  // closure value from before the pick started.
  const modelPercentRef = useRef<number | null>(null);
  const updateModelPercent = (percent: number | null) => {
    modelPercentRef.current = percent;
    setModelPercent(percent);
  };
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [cutout, setCutout] = useState<CutoutResult | null>(null);
  const [backdrop, setBackdrop] = useState<Backdrop>({
    kind: "preset",
    choice: { kind: "transparent" },
  });
  const [customColor, setCustomColor] = useState("#0ea5e9");
  // Downscaled (<=2048px) canvas, never the full-res original.
  const [customBg, setCustomBg] = useState<HTMLCanvasElement | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [scale, setScale] = useState(0.85);
  const [offset, setOffset] = useState({ x: 0, y: 0.04 });
  const [flipped, setFlipped] = useState(false);
  const [shadowOn, setShadowOn] = useState(true);
  const [light, setLight] = useState<LightFilter>("din");
  const [brightness, setBrightness] = useState(1);
  type Snapshot = {
    scale: number;
    offset: { x: number; y: number };
    flipped: boolean;
    shadowOn: boolean;
    light: LightFilter;
    brightness: number;
    backdrop: Backdrop;
  };
  const [history, setHistory] = useState<Snapshot[]>([]);
  const snapshot = (): Snapshot => ({
    scale,
    offset,
    flipped,
    shadowOn,
    light,
    brightness,
    backdrop,
  });
  const pushHistory = () => setHistory((h) => [...h.slice(-19), snapshot()]);
  function undo() {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    setScale(prev.scale);
    setOffset(prev.offset);
    setFlipped(prev.flipped);
    setShadowOn(prev.shadowOn);
    setLight(prev.light);
    setBrightness(prev.brightness);
    setBackdrop(prev.backdrop);
  }
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const runRef = useRef(0);
  const bgRunRef = useRef(0);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{
    startDist: number;
    startScale: number;
    startMid: { x: number; y: number };
    startOffset: { x: number; y: number };
  } | null>(null);

  const movable = backdrop.kind !== "preset";

  // Visible box of the person, for placing the ground shadow at the feet.
  const bounds = useMemo(() => {
    if (!cutout) return null;
    const ctx = cutout.canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    const data = ctx.getImageData(0, 0, cutout.width, cutout.height);
    return alphaBounds(data.data, cutout.width, cutout.height);
  }, [cutout]);

  function autoFit() {
    pushHistory();
    const t = autoFitTransform(flipped ? mirroredBounds(bounds) : bounds);
    setScale(t.scale);
    setOffset(t.offset);
  }

  /**
   * Render the composite. With no cap this is full cut-out
   * resolution (download); the on-screen preview passes
   * PREVIEW_MAX_DIMENSION so drag/pinch/slider re-renders work on a
   * ~720px canvas instead of a 2048px one. All placement math is
   * fractional, so preview and download framing match exactly.
   */
  const buildBase = useCallback(
    (maxDimension?: number): HTMLCanvasElement | null => {
      if (!cutout) return null;
      const { canvas } = cutout;
      const { width, height } = maxDimension
        ? capDimensions(cutout.width, cutout.height, maxDimension)
        : cutout;
      const out = document.createElement("canvas");
      out.width = width;
      out.height = height;
      const outCtx = out.getContext("2d");
      if (!outCtx) return null;

      // Source cut-out at output size, flipped horizontally when asked.
      const source = document.createElement("canvas");
      source.width = width;
      source.height = height;
      const sourceCtx = source.getContext("2d", { willReadFrequently: true });
      if (!sourceCtx) return null;
      if (flipped) {
        sourceCtx.translate(width, 0);
        sourceCtx.scale(-1, 1);
      }
      sourceCtx.drawImage(canvas, 0, 0, width, height);

      if (backdrop.kind === "preset") {
        const pixels = sourceCtx.getImageData(0, 0, width, height);
        outCtx.putImageData(
          new ImageData(compositeOver(pixels.data, width, height, backdrop.choice), width, height),
          0,
          0,
        );
        return out;
      }

      if (backdrop.kind === "scene") {
        drawScene(outCtx, width, height, backdrop.scene);
      } else if (customBg) {
        const r = coverRect(customBg.width, customBg.height, width, height);
        outCtx.drawImage(customBg, r.x, r.y, r.width, r.height);
      } else {
        return null;
      }
      const placed = placedRect(width, height, width, height, scale, offset.x, offset.y);
      if (shadowOn)
        drawSoftShadow(outCtx, shadowEllipse(placed, flipped ? mirroredBounds(bounds) : bounds));
      outCtx.drawImage(source, placed.x, placed.y, placed.width, placed.height);
      return out;
    },
    [cutout, backdrop, customBg, scale, offset, flipped, shadowOn, bounds],
  );

  /** Apply Din/Sunset/Raat light + brightness to the whole composite
   *  so preview and downloaded PNG always match. */
  const buildComposite = useCallback(
    (maxDimension?: number): HTMLCanvasElement | null => {
      const base = buildBase(maxDimension);
      if (!base) return null;
      if (light === "din" && brightness === 1) return base;
      const out = document.createElement("canvas");
      out.width = base.width;
      out.height = base.height;
      const ctx = out.getContext("2d");
      if (!ctx) return base;
      ctx.filter = lightFilterCss(light, brightness);
      ctx.drawImage(base, 0, 0);
      return out;
    },
    [buildBase, light, brightness],
  );

  // Re-render the capped preview whenever anything visual changes,
  // throttled to animation frames so a drag/pinch/slider burst
  // coalesces into at most one render per frame. Download still
  // renders at full resolution via buildComposite() with no cap.
  useEffect(() => {
    let raf = 0;
    raf = requestAnimationFrame(() => {
      const out = buildComposite(PREVIEW_MAX_DIMENSION);
      setPreviewUrl(out ? out.toDataURL("image/png") : null);
    });
    return () => cancelAnimationFrame(raf);
  }, [buildComposite]);

  useEffect(
    () => () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    },
    [originalUrl],
  );
  useEffect(
    () => () => {
      if (customBgUrl) URL.revokeObjectURL(customBgUrl);
    },
    [customBgUrl],
  );

  function resetTransform() {
    setScale(0.85);
    setOffset({ x: 0, y: 0.04 });
    setFlipped(false);
  }

  /** Step 2: the person's photo — background is cut automatically. */
  async function onPick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(text.notImage);
      return;
    }
    if (isImageFileTooLarge(file)) {
      toast.error(TOO_LARGE_TEXT[lang] ?? TOO_LARGE_TEXT["en"]);
      return;
    }
    const run = ++runRef.current;
    setStatus("working");
    updateModelPercent(null);
    setCutout(null);
    // New photo: no stale undo/light state from the previous photo.
    setHistory([]);
    setLight("din");
    setBrightness(1);
    // Keep a background photo chosen in Step 1; otherwise start transparent
    // so the tool still works as a plain background remover.
    if (!customBg) setBackdrop({ kind: "preset", choice: { kind: "transparent" } });
    resetTransform();
    setOriginalUrl(URL.createObjectURL(file));
    try {
      const result = await removeBackground(file, (percent) => {
        if (runRef.current === run) updateModelPercent(percent);
      });
      if (runRef.current !== run) return;
      setCutout(result);
      setStatus("done");
    } catch (error) {
      if (runRef.current !== run) return;
      setStatus("error");
      const percent = modelPercentRef.current;
      // Wajah wali line: sirf "tool failed" se cause kabhi nahi milta tha.
      reportHealth("tool_failure", "background-remover", error instanceof Error ? error.message : "tool failed", error instanceof Error ? error.stack : undefined); toast.error(percent !== null && percent < 100 ? text.modelFailed : text.tryAnotherPhoto);
    } finally {
      if (runRef.current === run) updateModelPercent(null);
    }
  }

  /** Step 1: the background photo (sunrise/sunset/mountain/beach/any place). */
  async function onPickBackground(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(text.notImage);
      return;
    }
    if (isImageFileTooLarge(file)) {
      toast.error(TOO_LARGE_TEXT[lang] ?? TOO_LARGE_TEXT["en"]);
      return;
    }
    const bgRun = ++bgRunRef.current;
    const url = URL.createObjectURL(file);
    try {
      // Decode capped and keep only a <=2048px canvas: compositing
      // never needs more (the cut-out itself is capped the same),
      // and a full-res background photo would sit in memory and be
      // re-drawn on every preview frame.
      const bitmap = await decodeImageCapped(file, MAX_WORKING_DIMENSION);
      try {
        const { width, height } = capDimensions(bitmap.width, bitmap.height, MAX_WORKING_DIMENSION);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas unavailable");
        ctx.drawImage(bitmap, 0, 0, width, height);
        if (bgRunRef.current !== bgRun) {
          URL.revokeObjectURL(url);
          return;
        }
        setCustomBg(canvas);
        setCustomBgUrl(url);
        setBackdrop({ kind: "custom" });
        resetTransform();
      } finally {
        bitmap.close();
      }
    } catch {
      URL.revokeObjectURL(url);
      toast.error(text.failed);
    }
  }

  function download() {
    const out = buildComposite();
    if (!out) return;
    out.toBlob((blob) => {
      if (!blob) {
        toast.error(text.failed);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        backdrop.kind === "preset"
          ? "no-quit-ai-background-removed.png"
          : "no-quit-ai-photo-merge.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, "image/png");
  }

  // Drag with one finger, pinch-resize with two, on scene/custom backdrops.
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!movable) return;
    if (pointersRef.current.size === 0) pushHistory();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    const pts = [...pointersRef.current.values()];
    if (pts.length === 1 && pts[0]) {
      gestureRef.current = {
        startDist: 0,
        startScale: scale,
        startMid: pts[0],
        startOffset: offset,
      };
    } else if (pts.length === 2 && pts[0] && pts[1]) {
      gestureRef.current = {
        startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        startScale: scale,
        startMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
        startOffset: offset,
      };
    }
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || !pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const pts = [...pointersRef.current.values()];
    if (pts.length === 2 && pts[0] && pts[1] && gesture.startDist > 0) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setScale(clampScale(gesture.startScale * (dist / gesture.startDist)));
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      setOffset({
        x: clampOffset(gesture.startOffset.x + (mid.x - gesture.startMid.x) / rect.width),
        y: clampOffset(gesture.startOffset.y + (mid.y - gesture.startMid.y) / rect.height),
      });
    } else if (pts.length === 1 && pts[0]) {
      setOffset({
        x: clampOffset(gesture.startOffset.x + (pts[0].x - gesture.startMid.x) / rect.width),
        y: clampOffset(gesture.startOffset.y + (pts[0].y - gesture.startMid.y) / rect.height),
      });
    }
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(e.pointerId);
    const pts = [...pointersRef.current.values()];
    if (pts.length === 1 && pts[0]) {
      // Pinch ended, one finger remains: restart as a plain drag.
      gestureRef.current = {
        startDist: 0,
        startScale: scale,
        startMid: pts[0],
        startOffset: offset,
      };
    } else if (pts.length === 0) {
      gestureRef.current = null;
    }
  }

  const card = "rounded-2xl border border-border bg-card p-5";
  const checkerboard: React.CSSProperties = {
    backgroundImage: "conic-gradient(#e4e4e7 25%, #fafafa 0 50%, #e4e4e7 0 75%, #fafafa 0)",
    backgroundSize: "20px 20px",
  };
  const isTransparent = backdrop.kind === "preset" && backdrop.choice.kind === "transparent";

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section className={card}>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {text.privacy}
          </p>

          {/* Step 1: background photo first (merge flow). Optional —
              skipping it keeps the plain background-remover flow. */}
          <div className="mt-4 space-y-2">
            <Label>{text.step1Title}</Label>
            <input
              ref={bgFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void onPickBackground(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant={customBg ? "outline" : "default"}
              className="w-full"
              onClick={() => bgFileRef.current?.click()}
            >
              <Mountain className="h-4 w-4" />
              {customBg ? text.changeBg : text.uploadBg}
            </Button>
            {customBgUrl ? (
              <img
                src={customBgUrl}
                alt={text.ownBg}
                className="max-h-40 w-full rounded-xl border border-border object-cover"
              />
            ) : (
              <p className="text-center text-xs text-muted-foreground">{text.step1Hint}</p>
            )}
          </div>

          {/* Step 2: the person's photo. */}
          <div className="mt-5 space-y-2">
            <Label>{text.step2Title}</Label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void onPick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              className="w-full"
              disabled={status === "working"}
              onClick={() => fileRef.current?.click()}
            >
              {status === "working" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserRound className="h-4 w-4" />
              )}
              {originalUrl ? text.changePhoto : text.pickPhoto}
            </Button>
            {!originalUrl ? (
              <p className="text-center text-xs text-muted-foreground">{text.step2Hint}</p>
            ) : null}
          </div>

          {status === "working" ? (
            <div className="mt-4 space-y-2">
              <p className="flex items-center gap-2 text-sm">
                <Eraser className="h-4 w-4 text-primary" />
                {modelPercent !== null && modelPercent < 100
                  ? `${text.downloadingModel} ${modelPercent}%`
                  : text.removing}
              </p>
              {modelPercent !== null && modelPercent < 100 ? (
                <>
                  <div className="h-2 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${modelPercent}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">{text.downloadingNote}</p>
                </>
              ) : null}
            </div>
          ) : null}
        </section>

        {originalUrl ? (
          <section className={card}>
            <div className="grid grid-cols-2 gap-3">
              <figure className="space-y-1.5">
                <figcaption className="text-xs font-medium text-muted-foreground">
                  {text.before}
                </figcaption>
                <img
                  src={originalUrl}
                  alt={text.before}
                  className="max-h-80 w-full rounded-xl border border-border object-contain"
                />
              </figure>
              <figure className="space-y-1.5">
                <figcaption className="text-xs font-medium text-muted-foreground">
                  {text.after}
                </figcaption>
                {previewUrl ? (
                  <div
                    role={movable ? "application" : undefined}
                    aria-label={movable ? text.mergeHint : undefined}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    className={cn(movable && "cursor-grab touch-none active:cursor-grabbing")}
                  >
                    <img
                      src={previewUrl}
                      alt={text.after}
                      draggable={false}
                      style={isTransparent ? checkerboard : undefined}
                      className="max-h-80 w-full select-none rounded-xl border border-border object-contain"
                    />
                  </div>
                ) : (
                  <div
                    style={checkerboard}
                    className="flex min-h-40 items-center justify-center rounded-xl border border-border"
                  >
                    {status === "working" ? (
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    ) : null}
                  </div>
                )}
              </figure>
            </div>

            {status === "done" && cutout ? (
              <div className="mt-5 space-y-4">
                <div className="space-y-2">
                  <Label>{text.bgLabel}</Label>
                  <div className="flex flex-wrap gap-2">
                    {BACKGROUND_PRESETS.map((preset) => {
                      const active =
                        backdrop.kind === "preset" &&
                        JSON.stringify(backdrop.choice) === JSON.stringify(preset.choice);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={
                            text[PRESET_LABEL_KEYS[preset.id as keyof typeof PRESET_LABEL_KEYS]]
                          }
                          aria-label={
                            text[PRESET_LABEL_KEYS[preset.id as keyof typeof PRESET_LABEL_KEYS]]
                          }
                          aria-pressed={active}
                          onClick={() => setBackdrop({ kind: "preset", choice: preset.choice })}
                          style={presetSwatch(preset.choice)}
                          className={cn(
                            "h-10 w-10 rounded-full border border-border transition-transform",
                            active && "ring-2 ring-primary ring-offset-2 ring-offset-card",
                          )}
                        />
                      );
                    })}
                    <label
                      title={text.bgCustom}
                      aria-label={text.bgCustom}
                      className={cn(
                        "relative flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-border",
                        backdrop.kind === "preset" &&
                          backdrop.choice.kind === "color" &&
                          !BACKGROUND_PRESETS.some(
                            (p) => JSON.stringify(p.choice) === JSON.stringify(backdrop.choice),
                          ) &&
                          "ring-2 ring-primary ring-offset-2 ring-offset-card",
                      )}
                      style={{
                        backgroundImage:
                          "conic-gradient(#f87171, #fbbf24, #4ade80, #38bdf8, #a78bfa, #f87171)",
                      }}
                    >
                      <input
                        type="color"
                        value={customColor}
                        className="absolute inset-0 cursor-pointer opacity-0"
                        onChange={(e) => {
                          setCustomColor(e.target.value);
                          setBackdrop({
                            kind: "preset",
                            choice: { kind: "color", hex: e.target.value },
                          });
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{text.sceneLabel}</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {SCENE_IDS.map((scene) => {
                      const active = backdrop.kind === "scene" && backdrop.scene === scene;
                      return (
                        <button
                          key={scene}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setBackdrop({ kind: "scene", scene });
                            resetTransform();
                          }}
                          className={cn(
                            "overflow-hidden rounded-xl border border-border text-left",
                            active && "ring-2 ring-primary ring-offset-2 ring-offset-card",
                          )}
                        >
                          <span className="block aspect-[4/3]">
                            <SceneThumb scene={scene} />
                          </span>
                          <span className="block px-2 py-1 text-xs font-medium">
                            {text[SCENE_LABEL_KEYS[scene]]}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-pressed={backdrop.kind === "custom"}
                      onClick={() =>
                        customBg ? setBackdrop({ kind: "custom" }) : bgFileRef.current?.click()
                      }
                      className={cn(
                        "flex aspect-auto min-h-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border px-2 py-3 text-center",
                        backdrop.kind === "custom" &&
                          "ring-2 ring-primary ring-offset-2 ring-offset-card",
                      )}
                    >
                      <ImagePlus className="h-5 w-5 text-primary" />
                      <span className="text-xs font-medium">
                        {customBg ? text.ownBg : text.uploadBg}
                      </span>
                    </button>
                  </div>
                </div>

                {movable ? (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label htmlFor="bg-scale">{text.sizeLabel}</Label>
                      <input
                        id="bg-scale"
                        type="range"
                        min={MIN_SCALE}
                        max={MAX_SCALE}
                        step={0.01}
                        value={scale}
                        onPointerDown={pushHistory}
                        onChange={(e) => setScale(Number(e.target.value))}
                        className="w-full accent-primary"
                      />
                      <p className="text-xs text-muted-foreground">{text.mergeHint}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={flipped ? "default" : "outline"}
                        size="sm"
                        aria-pressed={flipped}
                        onClick={() => {
                          pushHistory();
                          setFlipped((v) => !v);
                        }}
                      >
                        <FlipHorizontal2 className="h-4 w-4" /> {text.flip}
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={resetTransform}>
                        <RotateCcw className="h-4 w-4" /> {text.resetPosition}
                      </Button>
                      <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={shadowOn}
                          onChange={(e) => {
                            pushHistory();
                            setShadowOn(e.target.checked);
                          }}
                          className="h-4 w-4 accent-primary"
                        />
                        {text.shadowLabel}
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant={flipped ? "default" : "outline"}
                      size="sm"
                      aria-pressed={flipped}
                      onClick={() => {
                        pushHistory();
                        setFlipped((v) => !v);
                      }}
                    >
                      <FlipHorizontal2 className="h-4 w-4" /> {text.flip}
                    </Button>
                  </div>
                )}

                <div className="space-y-2">
                  <Label>{text.lightLabel}</Label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["din", Sun, text.lightDin],
                        ["sunset", Sunset, text.lightSunset],
                        ["raat", Moon, text.lightRaat],
                      ] as const
                    ).map(([id, Icon, label]) => (
                      <Button
                        key={id}
                        type="button"
                        size="sm"
                        variant={light === id ? "default" : "outline"}
                        aria-pressed={light === id}
                        onClick={() => {
                          pushHistory();
                          setLight(id);
                        }}
                      >
                        <Icon className="h-4 w-4" /> {label}
                      </Button>
                    ))}
                    {movable ? (
                      <Button type="button" size="sm" variant="outline" onClick={autoFit}>
                        <Wand2 className="h-4 w-4" /> {text.autoFit}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={history.length === 0}
                      onClick={undo}
                    >
                      <Undo2 className="h-4 w-4" /> {text.undo}
                    </Button>
                  </div>
                  <Label htmlFor="bg-brightness">{text.brightnessLabel}</Label>
                  <input
                    id="bg-brightness"
                    type="range"
                    min={0.6}
                    max={1.4}
                    step={0.01}
                    value={brightness}
                    onPointerDown={pushHistory}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </div>

                <Button type="button" className="w-full" onClick={download}>
                  <Download className="h-4 w-4" /> {text.download}
                </Button>
                <p className="text-xs text-muted-foreground">{text.downloadHint}</p>
                <p className="text-xs text-muted-foreground">{text.catalogHint}</p>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </CommunityShell>
  );
}
