import { useEffect, useId, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ImagePlus, Loader2, Palette, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { websiteMakerTexts } from "@/i18n/website-maker";
import { supabase } from "@/integrations/supabase/client";
import { GUEST_USER_ID, isGuestUserId } from "@/lib/guest-tools";
import { compressToJpeg } from "@/lib/image-compress";
import { MAX_ITEMS, normalizeDesign, readableOn, type DesignSpec } from "@/lib/site-design";
import { makeSiteFn, readDesignFn } from "@/lib/site-maker.functions";
import { COLOR_CHOICES, DEFAULT_COLOR } from "@/lib/template-studio";
import { cn } from "@/lib/utils";
import { SITE_TYPES, type SiteType } from "@/lib/website-library";

export const Route = createFileRoute("/_authenticated/website-maker")({
  head: () => ({
    meta: [
      { title: "Website Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a website with our design or your own: upload a design picture, add your items, prices and photos.",
      },
      { property: "og:title", content: "Website Maker — NO QUIT AI" },
      {
        property: "og:description",
        content:
          "Let us design your website, or upload a design you like and we build yours the same way.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WebsiteMakerPage,
});

type Photo = { state: "empty" | "busy" | "skip" } | { state: "own"; url: string };
type Item = { id: number; name: string; price: string; photo: Photo };
type Texts = ReturnType<typeof websiteMakerTexts>;

const draftKey = (userId: string) => `nqai-website-maker-draft-${userId}`;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const restorePhoto = (v: unknown): Photo => {
  const photo = (v && typeof v === "object" ? v : {}) as { state?: unknown; url?: unknown };
  if (photo.state === "own" && typeof photo.url === "string" && /^https:\/\//.test(photo.url))
    return { state: "own", url: photo.url.slice(0, 500) };
  return photo.state === "skip" ? { state: "skip" } : { state: "empty" };
};

async function uploadPhoto(file: File): Promise<string> {
  const dataUrl = await compressToJpeg(file, 1000);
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

/** One photo place: the person adds their own photo, or presses Skip and we add one for them. */
function PhotoSlot({
  label,
  photo,
  onChange,
  text,
}: {
  label: string;
  photo: Photo;
  onChange: (next: Photo) => void;
  text: Texts;
}) {
  const input = useRef<HTMLInputElement>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 30 * 1024 * 1024) {
      toast.error(text.photoFailed);
      return;
    }
    onChange({ state: "busy" });
    try {
      onChange({ state: "own", url: await uploadPhoto(file) });
    } catch {
      onChange({ state: "empty" });
      toast.error(text.photoFailed);
    }
  };
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3">
      <div className="flex h-18 w-18 items-center justify-center overflow-hidden rounded-xl border border-border bg-secondary text-muted-foreground">
        {photo.state === "own" ? (
          <img src={photo.url} alt="" className="h-full w-full object-cover" />
        ) : photo.state === "busy" ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : photo.state === "skip" ? (
          <Sparkles className="h-5 w-5 text-primary" />
        ) : (
          <ImagePlus className="h-5 w-5" />
        )}
      </div>
      <div className="min-w-0">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={label}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={photo.state === "busy"}
            onClick={() => input.current?.click()}
          >
            {photo.state === "own" ? text.changePhoto : text.addPhoto}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={photo.state === "skip" ? "default" : "ghost"}
            disabled={photo.state === "busy"}
            aria-pressed={photo.state === "skip"}
            onClick={() => onChange({ state: "skip" })}
          >
            {text.skip}
          </Button>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground" aria-live="polite">
          {photo.state === "busy" ? text.uploading : photo.state === "skip" ? text.skipped : ""}
        </p>
      </div>
    </div>
  );
}

function WebsiteMakerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = websiteMakerTexts(lang);
  const ids = useId();
  const nextId = useRef(2);
  const designInput = useRef<HTMLInputElement>(null);
  const readDesign = useServerFn(readDesignFn);
  const makeSite = useServerFn(makeSiteFn);

  const [mode, setMode] = useState<"auto" | "own">("auto");
  const [form, setForm] = useState({
    name: "",
    siteType: "shop" as SiteType,
    phone: "",
    whatsapp: "",
    address: "",
    tagline: "",
    color: DEFAULT_COLOR,
  });
  const [design, setDesign] = useState<{
    preview: string;
    spec: DesignSpec | null;
    error: string | null;
  } | null>(null);
  const [hero, setHero] = useState<Photo>({ state: "empty" });
  const [items, setItems] = useState<Item[]>([
    { id: 1, name: "", price: "", photo: { state: "empty" } },
  ]);
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const setItem = (id: number, patch: Partial<Item>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const restoredRef = useRef(false);

  // Restore the autosaved draft (keyed per user; a guest draft migrates
  // into the account on login, then the guest copy is removed).
  useEffect(() => {
    try {
      const raw =
        localStorage.getItem(draftKey(user.id)) ??
        (isGuestUserId(user.id) ? null : localStorage.getItem(draftKey(GUEST_USER_ID)));
      if (raw) {
        const d = JSON.parse(raw) as {
          mode?: unknown;
          form?: unknown;
          design?: unknown;
          hero?: unknown;
          items?: unknown;
        };
        const f = (d.form && typeof d.form === "object" ? d.form : {}) as {
          name?: unknown;
          siteType?: unknown;
          phone?: unknown;
          whatsapp?: unknown;
          address?: unknown;
          tagline?: unknown;
          color?: unknown;
        };
        if (d.mode === "own" || d.mode === "auto") setMode(d.mode);
        setForm({
          name: str(f.name, 80),
          siteType: SITE_TYPES.includes(f.siteType as SiteType) ? (f.siteType as SiteType) : "shop",
          phone: str(f.phone, 24),
          whatsapp: str(f.whatsapp, 24),
          address: str(f.address, 200),
          tagline: str(f.tagline, 120),
          color: /^#[0-9a-fA-F]{6}$/.test(str(f.color, 7)) ? str(f.color, 7) : DEFAULT_COLOR,
        });
        const savedDesign = (d.design && typeof d.design === "object" ? d.design : null) as {
          preview?: unknown;
          spec?: unknown;
        } | null;
        if (savedDesign?.spec) {
          setDesign({
            preview:
              typeof savedDesign.preview === "string" &&
              savedDesign.preview.startsWith("data:image/")
                ? savedDesign.preview
                : "",
            spec: normalizeDesign(savedDesign.spec),
            error: null,
          });
        }
        setHero(restorePhoto(d.hero));
        const savedItems = Array.isArray(d.items) ? d.items.slice(0, MAX_ITEMS) : [];
        if (savedItems.length) {
          setItems(
            savedItems.map((row, index) => {
              const item = (row && typeof row === "object" ? row : {}) as {
                name?: unknown;
                price?: unknown;
                photo?: unknown;
              };
              return {
                id: index + 1,
                name: str(item.name, 60),
                price: str(item.price, 30),
                photo: restorePhoto(item.photo),
              };
            }),
          );
          nextId.current = savedItems.length + 1;
        }
        if (!isGuestUserId(user.id)) localStorage.removeItem(draftKey(GUEST_USER_ID));
      }
    } catch {
      /* unreadable draft: start fresh */
    }
    restoredRef.current = true;
  }, [user.id]);

  const reading = useMutation({
    mutationFn: async (file: File) => {
      const image = await compressToJpeg(file, 1400, 0.8);
      setDesign({ preview: image, spec: null, error: null });
      return { image, result: await readDesign({ data: { image } }) };
    },
    onSuccess: ({ image, result }) => {
      if ("design" in result)
        setDesign({ preview: image, spec: normalizeDesign(result.design), error: null });
      else
        setDesign({
          preview: image,
          spec: null,
          error: result.error === "not-a-design" ? text.notDesign : text.designFailed,
        });
    },
    onError: () =>
      setDesign((current) => (current ? { ...current, error: text.designFailed } : null)),
  });

  const making = useMutation({
    mutationFn: async () => {
      const own = (photo: Photo) => (photo.state === "own" ? { photo: photo.url } : {});
      const result = await makeSite({
        data: {
          mode,
          name: form.name.trim(),
          siteType: form.siteType,
          tagline: form.tagline.trim(),
          about: "",
          phone: form.phone.trim(),
          whatsapp: form.whatsapp.trim(),
          address: form.address.trim(),
          ...(mode === "auto" ? { color: form.color } : { design: design?.spec }),
          ...(hero.state === "own" ? { heroPhoto: hero.url } : {}),
          items: items
            .filter((item) => item.name.trim())
            .map((item) => ({
              name: item.name.trim(),
              price: item.price.trim(),
              ...own(item.photo),
            })),
        },
      });
      if (!result.saved) throw new Error(("error" in result && result.error) || "not saved");
      return result;
    },
    onSuccess: () => {
      try {
        localStorage.removeItem(draftKey(user.id));
      } catch {
        /* ignore */
      }
    },
    onError: (e) => toast.error(e instanceof Error && e.message !== "not saved" ? e.message : text.failed),
  });
  // Autosave the draft so a refresh/navigation does not wipe the form,
  // item rows, uploaded photo URLs or the read design.
  useEffect(() => {
    if (!restoredRef.current || making.data) return;
    const timer = window.setTimeout(() => {
      const draft = {
        mode,
        form,
        hero,
        items,
        design: design?.spec ? { preview: design.preview, spec: design.spec } : null,
        savedAt: Date.now(),
      };
      try {
        localStorage.setItem(draftKey(user.id), JSON.stringify(draft));
      } catch {
        // Design preview can blow the storage quota: keep everything else.
        try {
          localStorage.setItem(
            draftKey(user.id),
            JSON.stringify({
              ...draft,
              design: draft.design ? { preview: "", spec: draft.design.spec } : null,
            }),
          );
        } catch {
          /* storage unavailable */
        }
      }
    }, 400);
    return () => window.clearTimeout(timer);
    // making.data read as a success guard, not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, form, design, hero, items, user.id]);

  const submit = () => {
    if (form.name.trim().length < 2) {
      toast.error(text.nameNeeded);
      return;
    }
    if (mode === "own" && !design?.spec) {
      toast.error(text.designNeeded);
      return;
    }
    if (
      items.some((item) => !item.name.trim() && (item.price.trim() || item.photo.state === "own"))
    ) {
      toast.error(text.itemNameNeeded);
      return;
    }
    const badPhone = [form.phone, form.whatsapp].some((value) => {
      const digits = value.replace(/\D/g, "");
      return value.trim() !== "" && (digits.length < 7 || digits.length > 15);
    });
    if (badPhone) {
      toast.error(text.phoneInvalid);
      return;
    }
    making.mutate();
  };
  const busy =
    making.isPending ||
    reading.isPending ||
    hero.state === "busy" ||
    items.some((item) => item.photo.state === "busy");
  const card = "rounded-2xl border border-border bg-card p-5";
  const option = (value: "auto" | "own", Icon: typeof Sparkles, title: string, body: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === value}
      onClick={() => setMode(value)}
      className={cn(
        "rounded-2xl border-2 p-4 text-start transition-colors",
        mode === value
          ? "border-primary bg-primary/10"
          : "border-border bg-card hover:border-primary/50",
      )}
    >
      <span className="flex items-center gap-2 font-display text-base font-semibold">
        <Icon className="h-5 w-5 text-primary" /> {title}
      </span>
      <span className="mt-1 block text-sm text-muted-foreground">{body}</span>
    </button>
  );

  if (making.data) {
    const { photos, html } = making.data;
    return (
      <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
        <section className={card}>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Check className="h-5 w-5 text-primary" /> {text.readyTitle}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{text.readyText}</p>
          <p className="mt-1 text-sm text-muted-foreground" data-testid="photo-summary">
            {photos.own} {text.photosOwn} · {photos.stock + photos.sample} {text.photosAdded}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => making.reset()}>
              {text.again}
            </Button>
            <Button
              onClick={() => {
                const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
                const link = document.createElement("a");
                link.href = url;
                link.download = "my-website.html";
                link.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
              }}
            >
              {text.downloadSite}
            </Button>
          </div>
        </section>
        <iframe
          title={text.readyTitle}
          data-testid="site-preview"
          sandbox=""
          srcDoc={html}
          className="mt-4 h-[75vh] w-full rounded-2xl border border-border bg-white"
        />
      </CommunityShell>
    );
  }

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section>
          <h2 className="mb-3 font-display text-base font-semibold" id={`${ids}-choose`}>
            {text.chooseTitle}
          </h2>
          <div
            role="radiogroup"
            aria-labelledby={`${ids}-choose`}
            className="grid gap-3 sm:grid-cols-2"
          >
            {option("auto", Sparkles, text.autoTitle, text.autoText)}
            {option("own", Upload, text.ownTitle, text.ownText)}
          </div>
        </section>

        {mode === "own" ? (
          <section className={card}>
            <h2 className="font-display text-base font-semibold">{text.designTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{text.designHint}</p>
            <input
              ref={designInput}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label={text.uploadDesign}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (
                  file &&
                  /^image\/(png|jpeg|webp)$/.test(file.type) &&
                  file.size <= 30 * 1024 * 1024
                )
                  reading.mutate(file);
                else if (file) toast.error(text.designFailed);
                e.target.value = "";
              }}
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start">
              {design?.preview ? (
                <img
                  src={design.preview}
                  alt=""
                  className="max-h-56 w-full rounded-xl border border-border object-cover object-top"
                />
              ) : null}
              <div className="min-w-0 space-y-3">
                <Button
                  type="button"
                  variant={design ? "outline" : "default"}
                  disabled={reading.isPending}
                  onClick={() => designInput.current?.click()}
                >
                  <Upload className="h-4 w-4" /> {design ? text.changeDesign : text.uploadDesign}
                </Button>
                <div aria-live="polite" className="text-sm">
                  {reading.isPending ? (
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> {text.readingDesign}
                    </p>
                  ) : null}
                  {design?.error && !reading.isPending ? (
                    <p className="text-destructive">{design.error}</p>
                  ) : null}
                  {design?.spec && !reading.isPending ? (
                    <div data-testid="design-read">
                      <p className="flex items-center gap-2 text-primary">
                        <Check className="h-4 w-4 shrink-0" /> {text.designRead}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Palette className="h-4 w-4 text-muted-foreground" />
                        {Object.entries(design.spec.colors).map(([key, value]) =>
                          value === null ? null : (
                            <span
                              key={key}
                              title={value}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-border text-[9px]"
                              style={{ backgroundColor: value, color: readableOn(value) }}
                            >
                              Aa
                            </span>
                          ),
                        )}
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground" dir="ltr">
                        {text.layoutLabel}: {design.spec.hero} · {design.spec.columns} {text.perRow}{" "}
                        · {design.spec.buttonShape} {text.buttonsWord} · {design.spec.font}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.detailsTitle}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-name`}>{text.nameLabel}</Label>
              <Input
                id={`${ids}-name`}
                maxLength={80}
                placeholder={text.namePlaceholder}
                value={form.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-type`}>{text.typeLabel}</Label>
              <select
                id={`${ids}-type`}
                value={form.siteType}
                onChange={(e) => update({ siteType: e.target.value as SiteType })}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {SITE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {text.types[type]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-phone`}>{text.phoneLabel}</Label>
              <Input
                id={`${ids}-phone`}
                type="tel"
                dir="ltr"
                maxLength={24}
                value={form.phone}
                onChange={(e) => update({ phone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-wa`}>{text.whatsappLabel}</Label>
              <Input
                id={`${ids}-wa`}
                type="tel"
                dir="ltr"
                maxLength={24}
                value={form.whatsapp}
                onChange={(e) => update({ whatsapp: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-address`}>{text.addressLabel}</Label>
              <Input
                id={`${ids}-address`}
                maxLength={200}
                value={form.address}
                onChange={(e) => update({ address: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-tagline`}>{text.taglineLabel}</Label>
              <Input
                id={`${ids}-tagline`}
                maxLength={120}
                placeholder={text.taglinePlaceholder}
                value={form.tagline}
                onChange={(e) => update({ tagline: e.target.value })}
              />
            </div>
          </div>
          {mode === "auto" ? (
            <fieldset className="mt-4">
              <legend className="text-sm font-medium">{text.colorLabel}</legend>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                {COLOR_CHOICES.map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    aria-label={choice.name}
                    aria-pressed={form.color === choice.value}
                    onClick={() => update({ color: choice.value })}
                    className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-full border-2 transition-transform",
                      form.color === choice.value
                        ? "scale-110 border-foreground"
                        : "border-transparent",
                    )}
                    style={{ backgroundColor: choice.value }}
                  >
                    {form.color === choice.value ? (
                      <Check className="h-4 w-4" style={{ color: readableOn(choice.value) }} />
                    ) : null}
                  </button>
                ))}
                <input
                  type="color"
                  aria-label={text.customColor}
                  title={text.customColor}
                  value={form.color}
                  onChange={(e) => update({ color: e.target.value })}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-border bg-background p-1"
                />
              </div>
            </fieldset>
          ) : null}
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.mainPhotoTitle}</h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">{text.mainPhotoHint}</p>
          <PhotoSlot label={text.mainPhotoTitle} photo={hero} onChange={setHero} text={text} />
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.itemsTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{text.itemsHint}</p>
          <ul className="mt-4 space-y-4">
            {items.map((item, index) => (
              <li
                key={item.id}
                data-testid={`item-${index + 1}`}
                className="space-y-3 rounded-xl border border-border p-3"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,7rem)_auto] items-end gap-2">
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${ids}-item-${item.id}`}>
                      {text.itemName} {index + 1}
                    </Label>
                    <Input
                      id={`${ids}-item-${item.id}`}
                      maxLength={60}
                      value={item.name}
                      onChange={(e) => setItem(item.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${ids}-price-${item.id}`}>
                      {text.itemPrice} {index + 1}
                    </Label>
                    <Input
                      id={`${ids}-price-${item.id}`}
                      maxLength={30}
                      value={item.price}
                      onChange={(e) => setItem(item.id, { price: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`${text.removeItem} ${index + 1}`}
                    disabled={items.length === 1}
                    onClick={() => setItems((list) => list.filter((row) => row.id !== item.id))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <PhotoSlot
                  label={`${text.addPhoto} ${index + 1}`}
                  photo={item.photo}
                  onChange={(photo) => setItem(item.id, { photo })}
                  text={text}
                />
              </li>
            ))}
          </ul>
          {items.length < MAX_ITEMS ? (
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() =>
                setItems((list) => [
                  ...list,
                  { id: nextId.current++, name: "", price: "", photo: { state: "empty" } },
                ])
              }
            >
              <Plus className="h-4 w-4" /> {text.addItem}
            </Button>
          ) : null}
        </section>

        <Button size="lg" className="w-full" disabled={busy} onClick={submit}>
          {making.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> {text.making}
            </>
          ) : (
            text.make
          )}
        </Button>
      </div>
    </CommunityShell>
  );
}
