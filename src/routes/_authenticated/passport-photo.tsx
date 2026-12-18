import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, ImagePlus, Loader2, Printer, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { passportPhotoTexts } from "@/i18n/passport-photo";
import { alphaBounds } from "@/lib/background-merge";
import { removeBackground, type CutoutResult } from "@/lib/background-remover-client";
import {
  PASSPORT_BACKGROUNDS,
  PASSPORT_PRESETS,
  autoFitCrop,
  presetPixels,
  printSheetLayout,
  straightenAngle,
  type Box,
  type PassportBackgroundId,
  type PassportPreset,
} from "@/lib/passport-photo";

// Shape Detection API (Chrome/Android); absent elsewhere -> fallback crop.
type DetectedFace = {
  boundingBox: { x: number; y: number; width: number; height: number };
  landmarks?: { type: string; locations: { x: number; y: number }[] }[];
};
type FaceDetectorCtor = new (opts?: object) => {
  detect: (source: ImageBitmap) => Promise<DetectedFace[]>;
};
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/passport-photo")({
  head: () => ({
    meta: [
      { title: "Passport Photo Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a free passport-size photo at home: Pakistan 35x45, UAE visa/Emirates ID, UAE passport 40x60 and 2x2 inch, with a 4x6 print sheet. Your photo never leaves your device.",
      },
      { property: "og:title", content: "Passport Photo Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "Passport photo in seconds, right on your phone. No upload, no cost.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PassportPhotoPage,
});

type Status = "idle" | "working" | "done" | "error";

const PRESET_LABEL_KEYS = {
  pakistan: "presetPakistan",
  "uae-visa": "presetUaeVisa",
  "uae-passport": "presetUaePassport",
  "two-by-two": "presetTwoByTwo",
} as const;

const BG_LABEL_KEYS = {
  white: "bgWhite",
  blue: "bgBlue",
  "light-blue": "bgLightBlue",
  red: "bgRed",
} as const;

function downloadCanvas(canvas: HTMLCanvasElement, filename: string, type: "image/png" | "image/jpeg", failedMessage: string) {
  canvas.toBlob(
    (blob) => {
      if (!blob) {
        toast.error(failedMessage);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    },
    type,
    0.95,
  );
}

function PassportPhotoPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = passportPhotoTexts(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [modelPercent, setModelPercent] = useState<number | null>(null);
  const [cutout, setCutout] = useState<CutoutResult | null>(null);
  const [faceBox, setFaceBox] = useState<Box | null>(null);
  const [preset, setPreset] = useState<PassportPreset>(PASSPORT_PRESETS[0]!);
  const [bg, setBg] = useState<PassportBackgroundId>("white");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const runRef = useRef(0);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{
    startDist: number;
    startZoom: number;
    startMid: { x: number; y: number };
    startOffset: { x: number; y: number };
  } | null>(null);

  const bounds = useMemo(() => {
    if (!cutout) return null;
    const ctx = cutout.canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    const data = ctx.getImageData(0, 0, cutout.width, cutout.height);
    return alphaBounds(data.data, cutout.width, cutout.height);
  }, [cutout]);

  /** Render the passport photo at exact 300 DPI pixel size. */
  const buildPhoto = useCallback((): HTMLCanvasElement | null => {
    if (!cutout || !bounds) return null;
    const frame = presetPixels(preset);
    const out = document.createElement("canvas");
    out.width = frame.width;
    out.height = frame.height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = PASSPORT_BACKGROUNDS.find((b) => b.id === bg)?.hex ?? "#ffffff";
    ctx.fillRect(0, 0, frame.width, frame.height);
    // Auto-fit: face (or person bounds) -> head/shoulders passport crop,
    // whatever the original photo (full/half body, person anywhere).
    const person: Box = {
      x: bounds.left * cutout.width,
      y: bounds.top * cutout.height,
      width: (bounds.right - bounds.left) * cutout.width,
      height: (bounds.bottom - bounds.top) * cutout.height,
    };
    if (person.width <= 0 || person.height <= 0) return null;
    const crop = autoFitCrop({ width: cutout.width, height: cutout.height }, frame, person, faceBox);
    const dw = frame.width * zoom;
    const dh = frame.height * zoom;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      cutout.canvas,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      (frame.width - dw) / 2 + offset.x * frame.width,
      (frame.height - dh) / 2 + offset.y * frame.height,
      dw,
      dh,
    );
    return out;
  }, [cutout, bounds, preset, bg, zoom, offset, faceBox]);

  useEffect(() => {
    const canvas = buildPhoto();
    setPreviewUrl(canvas ? canvas.toDataURL("image/png") : null);
  }, [buildPhoto]);

  async function onPick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(text.notImage);
      return;
    }
    const run = ++runRef.current;
    setStatus("working");
    setModelPercent(null);
    try {
      const result = await removeBackground(file, (percent) => {
        if (runRef.current === run) setModelPercent(percent);
      });
      if (runRef.current !== run) return;
      // Empty cut-out (no person found): error state, not dead downloads.
      const cutCtx = result.canvas.getContext("2d", { willReadFrequently: true });
      const found = cutCtx
        ? alphaBounds(cutCtx.getImageData(0, 0, result.width, result.height).data, result.width, result.height)
        : null;
      if (!found) {
        setStatus("error");
        toast.error(text.noPerson);
        return;
      }
      // Face detection on the EXIF-oriented original, on-device.
      // Coordinates are scaled into cut-out canvas pixels.
      let face: Box | null = null;
      let angle = 0;
      try {
        const Ctor = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector;
        if (Ctor) {
          const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
          const faces = await new Ctor({ fastMode: true, maxDetectedFaces: 5 }).detect(bitmap);
          const best = faces.sort(
            (a, b) => b.boundingBox.width * b.boundingBox.height - a.boundingBox.width * a.boundingBox.height,
          )[0];
          if (best) {
            const kx = result.width / bitmap.width;
            const ky = result.height / bitmap.height;
            face = {
              x: best.boundingBox.x * kx,
              y: best.boundingBox.y * ky,
              width: best.boundingBox.width * kx,
              height: best.boundingBox.height * ky,
            };
            const eye = (t: string) =>
              best.landmarks?.find((l) => l.type === t)?.locations[0] ?? null;
            angle = straightenAngle(eye("eye"), eye("eye"));
            const eyes = best.landmarks?.filter((l) => l.type === "eye") ?? [];
            if (eyes.length >= 2) {
              const [a, b] = [eyes[0]!.locations[0]!, eyes[1]!.locations[0]!];
              angle = straightenAngle(
                a.x < b.x ? a : b,
                a.x < b.x ? b : a,
              );
            }
          }
          bitmap.close();
        }
      } catch {
        face = null; // fallback: person-bounds crop
      }
      if (runRef.current !== run) return;
      if (angle !== 0 && face) {
        // Straighten a gentle tilt around the face centre.
        const rad = (angle * Math.PI) / 180;
        const cx = face.x + face.width / 2;
        const cy = face.y + face.height / 2;
        const out = document.createElement("canvas");
        out.width = result.width;
        out.height = result.height;
        const octx = out.getContext("2d");
        if (octx) {
          octx.translate(cx, cy);
          octx.rotate(rad);
          octx.drawImage(result.canvas, -cx, -cy);
          result.canvas = out;
        }
      }
      setFaceBox(face);
      setBg("white"); // every new photo starts on white, never leftover red/blue
      setCutout(result);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setStatus("done");
    } catch {
      if (runRef.current !== run) return;
      setStatus("error");
      toast.error(text.failed);
    }
  }

  function downloadPhoto(type: "image/png" | "image/jpeg") {
    const canvas = buildPhoto();
    if (!canvas) {
      toast.error(text.noPerson);
      return;
    }
    downloadCanvas(canvas, `passport-photo-${preset.id}.${type === "image/png" ? "png" : "jpg"}`, type, text.failed);
  }

  function downloadSheet() {
    const photo = buildPhoto();
    if (!photo) {
      toast.error(text.noPerson);
      return;
    }
    const layout = printSheetLayout(photo.width, photo.height);
    const sheet = document.createElement("canvas");
    sheet.width = layout.sheetWidth;
    sheet.height = layout.sheetHeight;
    const ctx = sheet.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    for (const pos of layout.positions) {
      ctx.drawImage(photo, pos.x, pos.y);
      ctx.strokeStyle = "#d4d4d8";
      ctx.lineWidth = 2;
      ctx.strokeRect(pos.x, pos.y, photo.width, photo.height);
    }
    downloadCanvas(sheet, `passport-print-sheet-${preset.id}.png`, "image/png", text.failed);
  }

  const clampZoom = (v: number) => Math.min(1.8, Math.max(0.5, v));
  const clampOffset = (v: number) => Math.min(0.6, Math.max(-0.6, v));

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointersRef.current.values()];
    if (pts.length === 2 && pts[0] && pts[1]) {
      gestureRef.current = {
        startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        startZoom: zoom,
        startMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
        startOffset: offset,
      };
    } else if (pts[0]) {
      gestureRef.current = { startDist: 0, startZoom: zoom, startMid: pts[0], startOffset: offset };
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
      setZoom(clampZoom(gesture.startZoom * (dist / gesture.startDist)));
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
      gestureRef.current = { startDist: 0, startZoom: zoom, startMid: pts[0], startOffset: offset };
    } else if (pts.length === 0) {
      gestureRef.current = null;
    }
  }

  const card = "rounded-2xl border border-border bg-card p-5";
  const frame = presetPixels(preset);

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section className={card}>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {text.privacy}
          </p>
          <div className="mt-4 space-y-2">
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
                <ImagePlus className="h-4 w-4" />
              )}
              {cutout ? text.changePhoto : text.pickPhoto}
            </Button>
            <p className="text-center text-xs text-muted-foreground">{text.pickHint}</p>
          </div>
          {status === "working" ? (
            <p className="mt-4 text-sm">
              {modelPercent !== null && modelPercent < 100
                ? `${text.downloadingModel} ${modelPercent}%`
                : text.removing}
            </p>
          ) : null}
        </section>

        {status === "done" && cutout ? (
          <section className={card}>
            <div
              role="application"
              aria-label={text.dragHint}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="mx-auto w-fit cursor-grab touch-none active:cursor-grabbing"
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={text.title}
                  draggable={false}
                  className="h-auto w-full max-w-sm select-none rounded-xl border border-border"
                  style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
                />
              ) : null}
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {frame.width}×{frame.height}px · {text.dragHint}
            </p>

            <div className="mt-5 space-y-4">
              <div className="space-y-2">
                <Label>{text.sizeLabel}</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PASSPORT_PRESETS.map((p) => (
                    <Button
                      key={p.id}
                      type="button"
                      size="sm"
                      variant={preset.id === p.id ? "default" : "outline"}
                      aria-pressed={preset.id === p.id}
                      onClick={() => setPreset(p)}
                    >
                      {text[PRESET_LABEL_KEYS[p.id]]}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>{text.bgLabel}</Label>
                <div className="flex flex-wrap gap-2">
                  {PASSPORT_BACKGROUNDS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      title={text[BG_LABEL_KEYS[b.id]]}
                      aria-label={text[BG_LABEL_KEYS[b.id]]}
                      aria-pressed={bg === b.id}
                      onClick={() => setBg(b.id)}
                      style={{ backgroundColor: b.hex }}
                      className={cn(
                        "h-10 w-10 rounded-full border border-border",
                        bg === b.id && "ring-2 ring-primary ring-offset-2 ring-offset-card",
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="passport-zoom">{text.zoomLabel}</Label>
                <input
                  id="passport-zoom"
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                >
                  <RotateCcw className="h-4 w-4" /> {text.resetPosition}
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button type="button" onClick={() => downloadPhoto("image/png")}>
                  <Download className="h-4 w-4" /> {text.downloadPng}
                </Button>
                <Button type="button" variant="outline" onClick={() => downloadPhoto("image/jpeg")}>
                  <Download className="h-4 w-4" /> {text.downloadJpg}
                </Button>
              </div>
              <Button type="button" className="w-full" variant="secondary" onClick={downloadSheet}>
                <Printer className="h-4 w-4" /> {text.downloadSheet}
              </Button>
              <p className="text-xs text-muted-foreground">{text.sheetHint}</p>
              <p className="text-xs text-muted-foreground">{text.sizeWarning}</p>
            </div>
          </section>
        ) : null}
      </div>
    </CommunityShell>
  );
}
