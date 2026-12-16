import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Eraser, ImagePlus, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { backgroundRemoverTexts } from "@/i18n/background-remover";
import { BACKGROUND_PRESETS, compositeOver, type BackgroundChoice } from "@/lib/background-remover";
import { removeBackground, type CutoutResult } from "@/lib/background-remover-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/background-remover")({
  head: () => ({
    meta: [
      { title: "Background Remover — NO QUIT AI" },
      {
        name: "description",
        content:
          "Remove a photo background free on your phone: product photos, profile pictures and logos with transparent, white or colour backgrounds. Your photo never leaves your device.",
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

function BackgroundRemoverPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = backgroundRemoverTexts(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [modelPercent, setModelPercent] = useState<number | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [cutout, setCutout] = useState<CutoutResult | null>(null);
  const [choice, setChoice] = useState<BackgroundChoice>({ kind: "transparent" });
  const [customColor, setCustomColor] = useState("#0ea5e9");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const runRef = useRef(0);

  // Re-render the preview whenever the background choice changes.
  useEffect(() => {
    if (!cutout) {
      setPreviewUrl(null);
      return;
    }
    const { canvas, width, height } = cutout;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const source = ctx.getImageData(0, 0, width, height);
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const outCtx = out.getContext("2d");
    if (!outCtx) return;
    outCtx.putImageData(
      new ImageData(compositeOver(source.data, width, height, choice), width, height),
      0,
      0,
    );
    setPreviewUrl(out.toDataURL("image/png"));
  }, [cutout, choice]);

  useEffect(
    () => () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    },
    [originalUrl],
  );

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
    setChoice({ kind: "transparent" });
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

  function download() {
    if (!cutout) return;
    const { canvas, width, height } = cutout;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const source = ctx.getImageData(0, 0, width, height);
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const outCtx = out.getContext("2d");
    if (!outCtx) return;
    outCtx.putImageData(
      new ImageData(compositeOver(source.data, width, height, choice), width, height),
      0,
      0,
    );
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

  const card = "rounded-2xl border border-border bg-card p-5";
  const checkerboard: React.CSSProperties = {
    backgroundImage: "conic-gradient(#e4e4e7 25%, #fafafa 0 50%, #e4e4e7 0 75%, #fafafa 0)",
    backgroundSize: "20px 20px",
  };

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
                  <img
                    src={previewUrl}
                    alt={text.after}
                    style={choice.kind === "transparent" ? checkerboard : undefined}
                    className="max-h-80 w-full rounded-xl border border-border object-contain"
                  />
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
                      const active = JSON.stringify(choice) === JSON.stringify(preset.choice);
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
                          onClick={() => setChoice(preset.choice)}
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
                        choice.kind === "color" &&
                          !BACKGROUND_PRESETS.some(
                            (p) => JSON.stringify(p.choice) === JSON.stringify(choice),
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
                          setChoice({ kind: "color", hex: e.target.value });
                        }}
                      />
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {choice.kind === "transparent"
                      ? text.bgTransparent
                      : choice.kind === "gradient"
                        ? text.bgLabel
                        : text.bgCustom}
                  </p>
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
