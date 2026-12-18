import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  IdCard,
  ImagePlus,
  Link2,
  Loader2,
  MessageCircle,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { liveUrls } from "@/components/nova/BuildDomain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { businessCardTexts } from "@/i18n/business-card";
import { supabase } from "@/integrations/supabase/client";
import { compressToJpeg } from "@/lib/image-compress";
import {
  CARD_DESIGNS,
  cardProblems,
  cardQrTarget,
  cardShareLink,
  cardTheme,
  normalizeCard,
  renderCardPreviewHtml,
  type CardDesignId,
} from "@/lib/business-card";
import { isGuestUserId } from "@/lib/guest-tools";
import { publishCardFn } from "@/lib/business-card.functions";
import { renderCardPng } from "@/lib/business-card-png";
import { cn } from "@/lib/utils";
import { ORDER_COUNTRIES, type OrderCountryCode } from "@/lib/whatsapp-order";

export const Route = createFileRoute("/_authenticated/business-card-maker")({
  head: () => ({
    meta: [
      { title: "Business Card Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a business card in minutes: pick a design, add your WhatsApp number, download the picture or share a digital card link with a QR code.",
      },
      { property: "og:title", content: "Business Card Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "Business card with WhatsApp QR, logo and digital link. No coding.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BusinessCardMakerPage,
});

const STORAGE_KEY = "nqai-business-card";

type SavedCard = {
  name?: string;
  title?: string;
  phone?: string;
  email?: string;
  address?: string;
  website?: string;
  instagram?: string;
  tiktok?: string;
  tagline?: string;
  logoUrl?: string;
  photoUrl?: string;
  country?: OrderCountryCode;
  design?: CardDesignId;
};

type Upload = { state: "empty" | "busy" } | { state: "own"; url: string };

async function uploadImage(file: File): Promise<string> {
  const dataUrl = await compressToJpeg(file, 600);
  const blob = await (await fetch(dataUrl)).blob();
  const { data } = await supabase.auth.getSession();
  const response = await fetch("/api/r2-upload", {
    method: "POST",
    body: blob,
    headers: {
      "content-type": "image/jpeg",
      authorization: `Bearer ${data.session?.access_token ?? ""}`,
    },
  });
  if (!response.ok) throw new Error("upload failed");
  return ((await response.json()) as { url: string }).url;
}

function BusinessCardMakerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = businessCardTexts(lang);
  const ids = useId();
  const logoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const publishCard = useServerFn(publishCardFn);

  const [form, setForm] = useState({
    name: "",
    title: "",
    phone: "",
    email: "",
    address: "",
    website: "",
    instagram: "",
    tiktok: "",
    tagline: "",
  });
  const [country, setCountry] = useState<OrderCountryCode>("971");
  const [design, setDesign] = useState<CardDesignId>("classic-left");
  const [logo, setLogo] = useState<Upload>({ state: "empty" });
  const [photo, setPhoto] = useState<Upload>({ state: "empty" });
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [published, setPublished] = useState<{ memoryId: string; subdomain: string | null } | null>(
    null,
  );
  const [downloading, setDownloading] = useState<"front" | "back" | null>(null);
  const publishedSnapshot = useRef<string | null>(null);

  // Remembered details (this phone only) fill the form on return visits.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as SavedCard;
      setForm((f) => ({
        name: saved.name ?? f.name,
        title: saved.title ?? f.title,
        phone: saved.phone ?? f.phone,
        email: saved.email ?? f.email,
        address: saved.address ?? f.address,
        website: saved.website ?? f.website,
        instagram: saved.instagram ?? f.instagram,
        tiktok: saved.tiktok ?? f.tiktok,
        tagline: saved.tagline ?? f.tagline,
      }));
      if (saved.country) setCountry(saved.country);
      if (saved.design) setDesign(saved.design);
      if (saved.logoUrl) setLogo({ state: "own", url: saved.logoUrl });
      if (saved.photoUrl) setPhoto({ state: "own", url: saved.photoUrl });
    } catch {
      /* first visit */
    }
  }, []);

  const card = useMemo(
    () =>
      normalizeCard({
        ...form,
        country,
        design,
        ...(logo.state === "own" ? { logoUrl: logo.url } : {}),
        ...(photo.state === "own" ? { photoUrl: photo.url } : {}),
      }),
    [form, country, design, logo, photo],
  );
  const qrTarget = cardQrTarget(card);

  // QR for the card back: WhatsApp chat link (or website), made in-browser.
  useEffect(() => {
    if (!qrTarget) {
      setQrDataUrl(null);
      return;
    }
    let live = true;
    void QRCode.toDataURL(qrTarget, { width: 880, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (live) setQrDataUrl(url);
      })
      .catch(() => {
        if (live) {
          setQrDataUrl(null);
          toast.error(text.qrFailed);
        }
      });
    return () => {
      live = false;
    };
  }, [qrTarget, text.qrFailed]);

  const previewHtml = useMemo(() => renderCardPreviewHtml(card, qrDataUrl), [card, qrDataUrl]);
  const pageLink = published?.subdomain ? liveUrls(published.subdomain).share : null;
  const shareLink = cardShareLink(card, pageLink);

  useEffect(() => {
    if (
      published &&
      publishedSnapshot.current &&
      publishedSnapshot.current !== JSON.stringify(card)
    ) {
      publishedSnapshot.current = null;
      setPublished(null);
    }
  }, [published, card]);

  const remember = () => {
    try {
      const saved: SavedCard = {
        ...form,
        country,
        design,
        ...(logo.state === "own" ? { logoUrl: logo.url } : {}),
        ...(photo.state === "own" ? { photoUrl: photo.url } : {}),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* storage unavailable */
    }
  };

  const removeImage = (
    set: React.Dispatch<React.SetStateAction<Upload>>,
    key: "logoUrl" | "photoUrl",
  ) => {
    set({ state: "empty" });
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as SavedCard;
      delete saved[key];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* storage unavailable */
    }
  };

  const pickImage = async (
    file: File | undefined,
    set: React.Dispatch<React.SetStateAction<Upload>>,
  ) => {
    if (!file) return;
    if (isGuestUserId(user.id)) {
      toast.error(text.loginNeeded);
      return;
    }
    set({ state: "busy" });
    try {
      set({ state: "own", url: await uploadImage(file) });
    } catch {
      set({ state: "empty" });
      toast.error(text.uploadFailed);
    }
  };

  const checkReady = (): boolean => {
    const problems = cardProblems(card);
    if (problems.includes("name")) {
      toast.error(text.nameNeeded);
      return false;
    }
    if (problems.includes("phone")) {
      toast.error(text.phoneNeeded);
      return false;
    }
    if (form.email.trim() && !card.email) {
      toast.error(text.emailInvalid);
      return false;
    }
    if (form.website.trim() && !card.website) {
      toast.error(text.websiteInvalid);
      return false;
    }
    return true;
  };

  const downloadPng = async (side: "front" | "back") => {
    if (!checkReady()) return;
    setDownloading(side);
    try {
      const blob = await renderCardPng(card, side, qrDataUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${card.name || "business-card"}-card-${side}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      remember();
    } catch {
      toast.error(text.pngFailed);
    } finally {
      setDownloading(null);
    }
  };

  const publishing = useMutation({
    mutationFn: async () => {
      const result = await publishCard({
        data: {
          name: card.name,
          ...(card.title ? { title: card.title } : {}),
          country: card.country,
          phone: card.phone,
          ...(card.email ? { email: card.email } : {}),
          ...(card.address ? { address: card.address } : {}),
          ...(card.website ? { website: card.website } : {}),
          ...(card.instagram ? { instagram: card.instagram } : {}),
          ...(card.tiktok ? { tiktok: card.tiktok } : {}),
          ...(card.tagline ? { tagline: card.tagline } : {}),
          ...(card.logoUrl ? { logoUrl: card.logoUrl } : {}),
          ...(card.photoUrl ? { photoUrl: card.photoUrl } : {}),
          design: card.design,
        },
      });
      if (!result.saved) throw new Error("not saved");
      return result;
    },
    onSuccess: (result) => {
      remember();
      publishedSnapshot.current = JSON.stringify(card);
      setPublished({ memoryId: result.memoryId, subdomain: result.subdomain });
    },
    onError: () => toast.error(text.failed),
  });

  const retryPublish = async () => {
    if (!published) return;
    const { data, error } = await supabase.rpc("publish_build", { _build_id: published.memoryId });
    if (!error && typeof data === "string" && data) setPublished({ ...published, subdomain: data });
    else toast.error(text.failed);
  };

  const copy = async (link: string) => {
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(link);
      toast.success(text.copied);
    } catch {
      toast.error(text.copyFailed);
    }
  };

  const cardBox = "rounded-2xl border border-border bg-card p-5";
  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    props: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {},
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  );

  const imagePicker = (
    label: string,
    upload: Upload,
    inputRef: React.RefObject<HTMLInputElement | null>,
    set: React.Dispatch<React.SetStateAction<Upload>>,
    addLabel: string,
    changeLabel: string,
    removeLabel: string,
    storageKey: "logoUrl" | "photoUrl",
  ) => (
    <div className="flex items-center gap-3">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-secondary text-muted-foreground">
        {upload.state === "own" ? (
          <img src={upload.url} alt="" className="h-full w-full object-cover" />
        ) : upload.state === "busy" ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <ImagePlus className="h-5 w-5" />
        )}
      </div>
      <div>
        <p className="text-sm font-medium">{label}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={label}
          onChange={(e) => {
            void pickImage(e.target.files?.[0], set);
            e.target.value = "";
          }}
        />
        <div className="mt-1.5 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={upload.state === "busy"}
            onClick={() => inputRef.current?.click()}
          >
            {upload.state === "busy"
              ? text.uploading
              : upload.state === "own"
                ? changeLabel
                : addLabel}
          </Button>
          {upload.state === "own" ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => removeImage(set, storageKey)}
            >
              <Trash2 className="h-4 w-4" /> {removeLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (published) {
    return (
      <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
        <section className={cardBox}>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Check className="h-5 w-5 text-primary" /> {text.readyTitle}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{text.readyText}</p>
          {pageLink ? (
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor={`${ids}-link`}>{text.yourLink}</Label>
                <div className="flex gap-2">
                  <Input
                    id={`${ids}-link`}
                    readOnly
                    dir="ltr"
                    value={pageLink}
                    onFocus={(e) => e.target.select()}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={text.copyLink}
                    onClick={() => void copy(pageLink)}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <a href={shareLink} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-4 w-4" /> {text.shareWhatsapp}
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={downloading !== null || logo.state === "busy" || photo.state === "busy"}
                  onClick={() => void downloadPng("front")}
                >
                  <Download className="h-4 w-4" /> {text.downloadFront}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={downloading !== null || logo.state === "busy" || photo.state === "busy"}
                  onClick={() => void downloadPng("back")}
                >
                  <Download className="h-4 w-4" /> {text.downloadBack}
                </Button>
                <Button asChild variant="outline">
                  <a href={pageLink} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" /> {text.openPage}
                  </a>
                </Button>
                <Button type="button" variant="ghost" onClick={() => setPublished(null)}>
                  {text.again}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{text.savedNote}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-destructive">{text.failed}</p>
              <Button type="button" onClick={() => void retryPublish()}>
                {text.publish}
              </Button>
            </div>
          )}
        </section>
      </CommunityShell>
    );
  }

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section className={cardBox}>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <IdCard className="h-4 w-4 text-primary" /> {text.detailsTitle}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field(`${ids}-name`, text.name, form.name, (v) => setForm({ ...form, name: v }), {
              maxLength: 80,
              placeholder: text.namePlaceholder,
            })}
            {field(`${ids}-title`, text.trade, form.title, (v) => setForm({ ...form, title: v }), {
              maxLength: 80,
              placeholder: text.tradePlaceholder,
            })}
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-country`}>{text.countryLabel}</Label>
              <select
                id={`${ids}-country`}
                value={country}
                onChange={(e) => setCountry(e.target.value as OrderCountryCode)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {ORDER_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} (+{c.code})
                  </option>
                ))}
              </select>
            </div>
            {field(`${ids}-phone`, text.phone, form.phone, (v) => setForm({ ...form, phone: v }), {
              type: "tel",
              dir: "ltr",
              maxLength: 24,
              placeholder: "050 123 4567",
            })}
            {field(`${ids}-email`, text.email, form.email, (v) => setForm({ ...form, email: v }), {
              type: "email",
              dir: "ltr",
              maxLength: 120,
              placeholder: "name@example.com",
            })}
            {field(
              `${ids}-address`,
              text.address,
              form.address,
              (v) => setForm({ ...form, address: v }),
              { maxLength: 200 },
            )}
            {field(
              `${ids}-website`,
              text.website,
              form.website,
              (v) => setForm({ ...form, website: v }),
              { dir: "ltr", maxLength: 200, placeholder: text.websitePlaceholder },
            )}
            {field(
              `${ids}-tagline`,
              text.tagline,
              form.tagline,
              (v) => setForm({ ...form, tagline: v }),
              { maxLength: 140, placeholder: text.taglinePlaceholder },
            )}
            {field(
              `${ids}-instagram`,
              text.instagram,
              form.instagram,
              (v) => setForm({ ...form, instagram: v }),
              { dir: "ltr", maxLength: 120, placeholder: text.handlePlaceholder },
            )}
            {field(
              `${ids}-tiktok`,
              text.tiktok,
              form.tiktok,
              (v) => setForm({ ...form, tiktok: v }),
              { dir: "ltr", maxLength: 120, placeholder: text.handlePlaceholder },
            )}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {imagePicker(
              text.logoLabel,
              logo,
              logoInput,
              setLogo,
              text.addLogo,
              text.changeLogo,
              text.removeLogo,
              "logoUrl",
            )}
            {imagePicker(
              text.photoLabel,
              photo,
              photoInput,
              setPhoto,
              text.addPhoto,
              text.changePhoto,
              text.removePhoto,
              "photoUrl",
            )}
          </div>

          <fieldset className="mt-5">
            <legend className="text-sm font-medium">{text.designLabel}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CARD_DESIGNS.map((d) => {
                const theme = cardTheme({ ...card, design: d.id });
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={design === d.id}
                    onClick={() => setDesign(d.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm transition-colors",
                      design === d.id
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/50",
                    )}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.accent }}
                    />
                    {d.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="mt-3 text-xs text-muted-foreground">{text.rememberedNote}</p>
        </section>

        <section className={cardBox}>
          <h2 className="font-display text-base font-semibold">{text.previewTitle}</h2>
          <iframe
            title={text.previewTitle}
            data-testid="business-card-preview"
            sandbox="allow-same-origin"
            srcDoc={previewHtml}
            className="mx-auto mt-3 h-[430px] w-full max-w-[560px] rounded-[1.2rem] border border-border bg-white"
          />
          <p className="mt-2 text-xs text-muted-foreground">{text.previewHint}</p>
        </section>

        <div className="space-y-3">
          <Button
            size="lg"
            className="w-full"
            disabled={downloading !== null || logo.state === "busy" || photo.state === "busy"}
            onClick={() => void downloadPng("front")}
          >
            {downloading === "front" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}{" "}
            {text.downloadFront}
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={downloading !== null || logo.state === "busy" || photo.state === "busy"}
              onClick={() => void downloadPng("back")}
            >
              {downloading === "back" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}{" "}
              {text.downloadBack}
            </Button>
            <Button asChild size="lg" variant="outline">
              <a
                href={shareLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!checkReady()) {
                    e.preventDefault();
                    return;
                  }
                  remember();
                }}
              >
                <MessageCircle className="h-4 w-4" /> {text.shareWhatsapp}
              </a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{text.shareHint}</p>
          <Button
            size="lg"
            variant="secondary"
            className="w-full"
            disabled={publishing.isPending || logo.state === "busy" || photo.state === "busy"}
            onClick={() => {
              if (isGuestUserId(user.id)) {
                toast.error(text.loginNeeded);
                return;
              }
              if (checkReady()) publishing.mutate();
            }}
          >
            {publishing.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> {text.publishing}
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4" /> {text.publish}
              </>
            )}
          </Button>
        </div>
      </div>
    </CommunityShell>
  );
}
