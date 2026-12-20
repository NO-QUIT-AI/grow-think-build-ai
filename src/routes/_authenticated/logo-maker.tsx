import { useEffect, useId, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { logoMakerTexts } from "@/i18n/logo-maker";
import { cn } from "@/lib/utils";
import { takeVoicePrefill } from "@/lib/voice-command";

// On-device Logo Maker: the logo is one inline SVG built from the name,
// tagline, a drawn icon and a colour preset, rasterised to PNG in the
// browser. No AI, no server, no upload — guests can use it freely.

export const Route = createFileRoute("/_authenticated/logo-maker")({
  head: () => ({
    meta: [
      { title: "Logo Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a free logo for your shop or business on your phone: pick an icon and colours, add your name and tagline, download a transparent or background PNG. No account, no upload.",
      },
      { property: "og:title", content: "Logo Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "Free business logo in minutes, right on your phone. No coding, no account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoMakerPage,
});

const STORAGE_KEY = "nqai-logo-maker";
const SIZE = 1024;

type IconId =
  "monogram" | "star" | "bolt" | "leaf" | "shield" | "crown" | "shop" | "mountain" | "sun";
type FontId = "bold" | "serif" | "rounded";
type ShapeId = "circle" | "rounded" | "none";

type Preset = {
  id: string;
  bg: string;
  badge: string;
  icon: string;
  name: string;
  tagline: string;
  clearName: string;
  clearTagline: string;
};

const PRESETS: Preset[] = [
  {
    id: "emerald",
    bg: "#064e3b",
    badge: "#10b981",
    icon: "#ffffff",
    name: "#ffffff",
    tagline: "#a7f3d0",
    clearName: "#064e3b",
    clearTagline: "#047857",
  },
  {
    id: "midnight",
    bg: "#111827",
    badge: "#f59e0b",
    icon: "#111827",
    name: "#ffffff",
    tagline: "#fcd34d",
    clearName: "#111827",
    clearTagline: "#b45309",
  },
  {
    id: "royal",
    bg: "#4c1d95",
    badge: "#facc15",
    icon: "#4c1d95",
    name: "#ffffff",
    tagline: "#e9d5ff",
    clearName: "#4c1d95",
    clearTagline: "#7c3aed",
  },
  {
    id: "sunset",
    bg: "#7c2d12",
    badge: "#fb923c",
    icon: "#431407",
    name: "#fff7ed",
    tagline: "#fed7aa",
    clearName: "#9a3412",
    clearTagline: "#c2410c",
  },
  {
    id: "rose",
    bg: "#881337",
    badge: "#fb7185",
    icon: "#ffffff",
    name: "#fff1f2",
    tagline: "#fecdd3",
    clearName: "#881337",
    clearTagline: "#be123c",
  },
  {
    id: "sky",
    bg: "#0c4a6e",
    badge: "#38bdf8",
    icon: "#082f49",
    name: "#f0f9ff",
    tagline: "#bae6fd",
    clearName: "#0c4a6e",
    clearTagline: "#0369a1",
  },
  {
    id: "mono",
    bg: "#000000",
    badge: "#ffffff",
    icon: "#000000",
    name: "#ffffff",
    tagline: "#d4d4d4",
    clearName: "#000000",
    clearTagline: "#525252",
  },
  {
    id: "cream",
    bg: "#fef3c7",
    badge: "#92400e",
    icon: "#fffbeb",
    name: "#451a03",
    tagline: "#92400e",
    clearName: "#451a03",
    clearTagline: "#92400e",
  },
];

const FONTS: Record<FontId, string> = {
  bold: "Arial, Helvetica, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  rounded: "'Trebuchet MS', Verdana, sans-serif",
};

const ICONS: IconId[] = [
  "monogram",
  "star",
  "bolt",
  "leaf",
  "shield",
  "crown",
  "shop",
  "mountain",
  "sun",
];
const FONT_IDS: FontId[] = ["bold", "serif", "rounded"];
const SHAPES: ShapeId[] = ["circle", "rounded", "none"];

type LogoState = {
  name: string;
  tagline: string;
  icon: IconId;
  presetId: string;
  font: FontId;
  shape: ShapeId;
};

const DEFAULTS: LogoState = {
  name: "",
  tagline: "",
  icon: "monogram",
  presetId: "emerald",
  font: "bold",
  shape: "circle",
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((w) => [...w][0] ?? "");
  return (letters.join("") || "A").toUpperCase();
}

/** Drawn icon markup in a 0..100 box. `detail` cuts holes (check, door…)
 *  in the badge colour; null omits them (no badge to cut into). */
function iconMarkup(
  icon: IconId,
  color: string,
  detail: string | null,
  initials: string,
  fontFamily: string,
): string {
  const cut = detail ?? color;
  switch (icon) {
    case "monogram":
      return `<text x="50" y="54" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="${initials.length > 1 ? 52 : 66}" font-weight="800" fill="${color}">${escapeXml(initials)}</text>`;
    case "star":
      return `<polygon points="50,4 62,37 97,37 69,58 80,92 50,71 20,92 31,58 3,37 38,37" fill="${color}"/>`;
    case "bolt":
      return `<polygon points="56,2 16,58 41,58 33,98 84,39 57,39" fill="${color}"/>`;
    case "leaf":
      return `<path d="M84,10 C46,12 18,38 15,80 C15,87 18,90 24,90 C62,90 88,58 86,16 C86,12 85,10 84,10 Z" fill="${color}"/><path d="M24,84 C38,58 56,38 78,22" stroke="${cut}" stroke-width="6" stroke-linecap="round" fill="none"/>`;
    case "shield":
      return `<path d="M50,3 L87,15 V46 C87,73 71,89 50,98 C29,89 13,73 13,46 V15 Z" fill="${color}"/>${detail ? `<polyline points="33,50 46,63 69,36" stroke="${cut}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : ""}`;
    case "crown":
      return `<polygon points="8,76 3,28 32,50 50,16 68,50 97,28 92,76" fill="${color}"/><rect x="8" y="82" width="84" height="9" rx="4" fill="${color}"/>`;
    case "shop":
      return `<polygon points="12,40 22,13 78,13 88,40" fill="${color}"/><rect x="20" y="47" width="60" height="43" fill="${color}"/>${detail ? `<rect x="41" y="62" width="18" height="28" fill="${cut}"/>` : ""}`;
    case "mountain":
      return `<circle cx="76" cy="20" r="10" fill="${color}"/><polygon points="2,90 38,32 56,60 68,42 98,90" fill="${color}"/>`;
    case "sun":
      return `<circle cx="50" cy="50" r="23" fill="${color}"/><g stroke="${color}" stroke-width="9" stroke-linecap="round"><line x1="50" y1="4" x2="50" y2="16"/><line x1="50" y1="84" x2="50" y2="96"/><line x1="4" y1="50" x2="16" y2="50"/><line x1="84" y1="50" x2="96" y2="50"/><line x1="18" y1="18" x2="26" y2="26"/><line x1="74" y1="74" x2="82" y2="82"/><line x1="82" y1="18" x2="74" y2="26"/><line x1="26" y1="74" x2="18" y2="82"/></g>`;
  }
}

function fitSize(text: string, max: number, perChar: number, min: number): number {
  const len = Math.max([...text].length, 1);
  return Math.max(min, Math.min(max, Math.floor(880 / (len * perChar))));
}

function buildLogoSvg(
  logo: LogoState,
  preset: Preset,
  displayName: string,
  transparent: boolean,
): string {
  const fontFamily = FONTS[logo.font];
  const nameColor = transparent ? preset.clearName : preset.name;
  const taglineColor = transparent ? preset.clearTagline : preset.tagline;
  const badge =
    logo.shape === "circle"
      ? `<circle cx="512" cy="348" r="188" fill="${preset.badge}"/>`
      : logo.shape === "rounded"
        ? `<rect x="324" y="160" width="376" height="376" rx="96" fill="${preset.badge}"/>`
        : "";
  const iconColor = logo.shape === "none" ? preset.badge : preset.icon;
  const detail = logo.shape === "none" ? null : preset.badge;
  const iconScale = logo.shape === "none" ? 3.4 : 2.55;
  const nameSize = fitSize(displayName, 98, 0.58, 40);
  const tagline = logo.tagline.trim();
  const taglineSize = fitSize(tagline, 46, 0.52, 26);
  // Letter-spacing breaks Arabic-script joining (Urdu/Arabic taglines
  // render as disconnected letters), so only space out other scripts.
  const taglineSpacing = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(
    tagline,
  )
    ? ""
    : ' letter-spacing="2"';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">`,
    transparent ? "" : `<rect width="${SIZE}" height="${SIZE}" fill="${preset.bg}"/>`,
    badge,
    `<g transform="translate(512 348) scale(${iconScale}) translate(-50 -50)">${iconMarkup(logo.icon, iconColor, detail, initialsOf(displayName), fontFamily)}</g>`,
    `<text x="512" y="${tagline ? 672 : 700}" text-anchor="middle" font-family="${fontFamily}" font-size="${nameSize}" font-weight="800" fill="${nameColor}">${escapeXml(displayName)}</text>`,
    tagline
      ? `<rect x="452" y="706" width="120" height="9" rx="4.5" fill="${preset.badge}"/><text x="512" y="786" text-anchor="middle" font-family="${fontFamily}" font-size="${taglineSize}" font-weight="600"${taglineSpacing} fill="${taglineColor}">${escapeXml(tagline)}</text>`
      : "",
    `</svg>`,
  ].join("");
}

function LogoMakerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = logoMakerTexts(lang);
  const ids = useId();
  const [logo, setLogo] = useState<LogoState>(DEFAULTS);
  const [transparentPreview, setTransparentPreview] = useState(false);
  const [downloading, setDownloading] = useState<"solid" | "transparent" | null>(null);

  // Remembered choices (this phone only) fill the form on return visits.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<LogoState>;
      setLogo({
        name: saved.name ?? DEFAULTS.name,
        tagline: saved.tagline ?? DEFAULTS.tagline,
        icon: ICONS.includes(saved.icon as IconId) ? (saved.icon as IconId) : DEFAULTS.icon,
        presetId: PRESETS.some((p) => p.id === saved.presetId)
          ? (saved.presetId as string)
          : DEFAULTS.presetId,
        font: FONT_IDS.includes(saved.font as FontId) ? (saved.font as FontId) : DEFAULTS.font,
        shape: SHAPES.includes(saved.shape as ShapeId) ? (saved.shape as ShapeId) : DEFAULTS.shape,
      });
    } catch {
      /* first visit */
    }
  }, []);

  // Bol Kar Kaam Karo: spoken shop name arrives pre-filled, once.
  useEffect(() => {
    const prefill = takeVoicePrefill("logo");
    if (prefill?.businessName) {
      setLogo((prev) => ({ ...prev, name: prefill.businessName! }));
    }
  }, []);

  const patch = (part: Partial<LogoState>) => {
    setLogo((prev) => {
      const next = { ...prev, ...part };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  };

  const preset = PRESETS.find((p) => p.id === logo.presetId) ?? PRESETS[0]!;
  const displayName = logo.name.trim() || text.previewName;
  const previewSvg = useMemo(
    () => buildLogoSvg(logo, preset, displayName, transparentPreview),
    [logo, preset, displayName, transparentPreview],
  );
  const previewSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvg)}`;

  const download = async (transparent: boolean) => {
    if (!logo.name.trim()) {
      toast.error(text.nameNeeded);
      return;
    }
    setDownloading(transparent ? "transparent" : "solid");
    try {
      const svg = buildLogoSvg(logo, preset, logo.name.trim(), transparent);
      const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("svg load failed"));
          img.src = svgUrl;
        });
        const canvas = document.createElement("canvas");
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.drawImage(img, 0, 0, SIZE, SIZE);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png"),
        );
        if (!blob) throw new Error("png failed");
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const slug =
          logo.name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "logo";
        a.href = url;
        a.download = `${slug}-logo-${transparent ? "transparent" : "solid"}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast.success(text.downloaded);
      } finally {
        URL.revokeObjectURL(svgUrl);
      }
    } catch {
      toast.error(text.failed);
    } finally {
      setDownloading(null);
    }
  };

  const card = "rounded-2xl border border-border bg-card p-5";
  const pill = (active: boolean) =>
    cn(
      "rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border bg-background hover:border-primary/60",
    );

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section className={card}>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {text.privacy}
          </p>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-name`}>{text.name}</Label>
              <Input
                id={`${ids}-name`}
                value={logo.name}
                maxLength={40}
                placeholder={text.namePlaceholder}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-tagline`}>{text.tagline}</Label>
              <Input
                id={`${ids}-tagline`}
                value={logo.tagline}
                maxLength={60}
                placeholder={text.taglinePlaceholder}
                onChange={(e) => patch({ tagline: e.target.value })}
              />
            </div>
          </div>
        </section>

        <section className={card}>
          <h2 className="text-sm font-semibold">{text.iconLabel}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                aria-pressed={logo.icon === icon}
                onClick={() => patch({ icon })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border p-3 text-xs font-medium transition-colors",
                  logo.icon === icon
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background hover:border-primary/60",
                )}
              >
                <svg
                  viewBox="0 0 100 100"
                  className="h-9 w-9"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{
                    __html: iconMarkup(
                      icon,
                      "currentColor",
                      null,
                      initialsOf(displayName),
                      FONTS[logo.font],
                    ),
                  }}
                />
                {text.icons[icon]}
              </button>
            ))}
          </div>

          <h2 className="mt-5 text-sm font-semibold">{text.colorLabel}</h2>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={p.id}
                aria-pressed={logo.presetId === p.id}
                onClick={() => patch({ presetId: p.id })}
                className={cn(
                  "relative h-11 w-11 rounded-full border border-border transition-transform",
                  logo.presetId === p.id &&
                    "ring-2 ring-primary ring-offset-2 ring-offset-background",
                )}
                style={{ backgroundColor: p.bg }}
              >
                <span
                  className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ backgroundColor: p.badge }}
                />
              </button>
            ))}
          </div>

          <h2 className="mt-5 text-sm font-semibold">{text.shapeLabel}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {SHAPES.map((shape) => (
              <button
                key={shape}
                type="button"
                aria-pressed={logo.shape === shape}
                onClick={() => patch({ shape })}
                className={pill(logo.shape === shape)}
              >
                {text.shapes[shape]}
              </button>
            ))}
          </div>

          <h2 className="mt-5 text-sm font-semibold">{text.fontLabel}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {FONT_IDS.map((font) => (
              <button
                key={font}
                type="button"
                aria-pressed={logo.font === font}
                onClick={() => patch({ font })}
                className={pill(logo.font === font)}
                style={{ fontFamily: FONTS[font] }}
              >
                {text.fonts[font]}
              </button>
            ))}
          </div>
        </section>

        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{text.previewTitle}</h2>
            <div className="flex gap-2">
              <button
                type="button"
                aria-pressed={!transparentPreview}
                onClick={() => setTransparentPreview(false)}
                className={pill(!transparentPreview)}
              >
                {text.previewSolid}
              </button>
              <button
                type="button"
                aria-pressed={transparentPreview}
                onClick={() => setTransparentPreview(true)}
                className={pill(transparentPreview)}
              >
                {text.previewTransparent}
              </button>
            </div>
          </div>
          <div
            className="mx-auto mt-4 aspect-square w-full max-w-sm overflow-hidden rounded-2xl border border-border"
            style={
              transparentPreview
                ? {
                    backgroundImage: "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%)",
                    backgroundSize: "24px 24px",
                  }
                : undefined
            }
          >
            <img src={previewSrc} alt={text.previewTitle} className="h-full w-full" />
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button
              type="button"
              disabled={downloading !== null}
              onClick={() => void download(true)}
            >
              <Download className="h-4 w-4" />
              {text.downloadTransparent}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={downloading !== null}
              onClick={() => void download(false)}
            >
              <Download className="h-4 w-4" />
              {text.downloadSolid}
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{text.downloadHint}</p>
          <p className="mt-1 text-xs text-muted-foreground">{text.rememberedNote}</p>
        </section>
      </div>
    </CommunityShell>
  );
}
