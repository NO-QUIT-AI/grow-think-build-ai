import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Eraser, ImagePlus, Loader2, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { backgroundRemoverTexts } from "@/i18n/background-remover";
import { BACKGROUND_PRESETS, compositeOver, type BackgroundChoice } from "@/lib/background-remover";
import { coverRect, drawScene, placedRect, SCENE_IDS, type SceneId } from "@/lib/background-scenes";
import { removeBackground, type CutoutResult } from "@/lib/background-remover-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/background-remover")({
  head: () => ({
    meta: [
      { title: "Background Remover — NO QUIT AI" },
      {
        name: "description",
        content:
          "Remove a photo background free on your phone: product photos, profile pictures and logos with transparent, white, colour or scene backgrounds. Your photo never leaves your device.",
      },
      { property: "og:title", content: "Background Remover — NO QUIT AI" },
      {
        property: "og:description",
        content: "Clean product photos in seconds, right on your phone. No upload, no cost.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BackgroundRemoverPage,
});

type Status = "idle" | "working" | "done" | "error";

/** What sits behind the cut-out: a plain preset, a drawn scene, or the
 *  user's own uploaded picture. Scene/custom allow drag + resize. */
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
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [cutout, setCutout] = useState<CutoutResult | null>(null);
  const [backdrop, setBackdrop] = useState<Backdrop>({
    kind: "preset",
    choice: { kind: "transparent" },
  });
  const [customColor, setCustomColor] = useState("#0ea5e9");
  const [customBg, setCustomBg] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState(0.85);
  const [offset, setOffset] = useState({ x: 0, y: 0.04 });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const runRef = useRef(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    ox: number;
    oy: number;
  } | null>(null);

  const movable = backdrop.kind !== "preset";

  /** Render the final composite at full cut-out resolution. */
  const buildComposite = useCallback((): HTMLCanvasElement | null => {
    if (!cutout) return null;
    const { canvas, width, height } = cutout;
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const outCtx = out.getContext("2d");
    if (!outCtx) return null;

    if (backdrop.kind === "preset") {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      const source = ctx.getImageData(0, 0, width, height);
      outCtx.putImageData(
        new ImageData(compositeOver(source.data, width, height, backdrop.choice), width, height),
        0,
        0,
      );
      return out;
    }

    if (backdrop.kind === "scene") {
      drawScene(outCtx, width, height, backdrop.scene);
    } else if (customBg) {
      const r = coverRect(customBg.naturalWidth, customBg.naturalHeight, width, height);
      outCtx.drawImage(customBg, r.x, r.y, r.width, r.height);
    } else {
      return null;
    }
    const placed = placedRect(width, height, width, height, scale, offset.x, offset.y);
    outCtx.drawImage(canvas, placed.x, placed.y, placed.width, placed.height);
    return out;
  }, [cutout, backdrop, customBg, scale, offset]);

  // Re-render the preview whenever anything visual changes.
  useEffect(() => {
    const out = buildComposite();
    setPreviewUrl(out ? out.toDataURL("image/png") : null);
  }, [buildComposite]);

  useEffect(
    () => () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    },
    [originalUrl],
  );

  function resetTransform() {
    setScale(0.85);
    setOffset({ x: 0, y: 0.04 });
  }

  async function onPick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(text.notImage);
      return;
    }
    const run = ++runRef.current;
    setStatus("working");
    setModelPercent(null);
    setCutout(null);
    setBackdrop({ kind: "preset", choice: { kind: "transparent" } });
    resetTransform();
    setOriginalUrl(URL.createObjectURL(file));
    try {
      const result = await removeBackground(file, (percent) => {
        if (runRef.current === run) setModelPercent(percent);
      });
      if (runRef.current !== run) return;
      setCutout(result);
      setStatus("done");
    } catch {
      if (runRef.current !== run) return;
      setStatus("error");
      toast.error(modelPercent !== null && modelPercent < 100 ? text.modelFailed : text.failed);
    } finally {
      if (runRef.current === run) setModelPercent(null);
    }
  }

  function onPickBackground(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(text.notImage);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setCustomBg(img);
      setBackdrop({ kind: "custom" });
      resetTransform();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error(text.failed);
    };
    img.src = url;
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
      a.download = "no-quit-ai-background-removed.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, "image/png");
  }

  // Touch/mouse drag to reposition the cut-out on scene/custom backdrops.
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!movable) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const clamp = (v: number) => Math.min(0.75, Math.max(-0.75, v));
    setOffset({
      x: clamp(drag.ox + (e.clientX - drag.startX) / rect.width),
      y: clamp(drag.oy + (e.clientY - drag.startY) / rect.height),
    });
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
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
            className="mt-4 w-full"
            disabled={status === "working"}
            onClick={() => fileRef.current?.click()}
          >
            {status === "working" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            {originalUrl ? text.changePhoto : text.pickPhoto}
          </Button>
          {!originalUrl ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">{text.pickHint}</p>
          ) : null}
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
                    aria-label={movable ? text.dragHint : undefined}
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
                  <input
                    ref={bgFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      onPickBackground(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  {customBg && backdrop.kind !== "custom" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => bgFileRef.current?.click()}
                    >
                      {text.uploadBg}
                    </Button>
                  ) : null}
                </div>

                {movable ? (
                  <div className="space-y-2">
                    <Label htmlFor="bg-scale">{text.sizeLabel}</Label>
                    <input
                      id="bg-scale"
                      type="range"
                      min={0.3}
                      max={1.6}
                      step={0.01}
                      value={scale}
                      onChange={(e) => setScale(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                    <p className="text-xs text-muted-foreground">{text.dragHint}</p>
                    <Button type="button" variant="outline" size="sm" onClick={resetTransform}>
                      <RotateCcw className="h-4 w-4" /> {text.resetPosition}
                    </Button>
                  </div>
                ) : null}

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
