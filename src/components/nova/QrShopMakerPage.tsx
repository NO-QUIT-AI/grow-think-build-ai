/** QR Shop Maker page (shared by /qr-shop-maker and the older
 * /qr-menu-maker route): any shop owner picks their shop type, adds items
 * with photos and rates, publishes, and gets a QR code + link customers
 * scan to order on WhatsApp. */
import { isGuestUserId } from "@/lib/guest-tools";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  QrCode,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { liveUrls } from "@/components/nova/BuildDomain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { qrMenuTexts } from "@/i18n/qr-menu";
import { supabase } from "@/integrations/supabase/client";
import { compressToJpeg } from "@/lib/image-compress";
import {
  isMenuShop,
  isValidEmail,
  MAX_CATEGORIES,
  MAX_ITEMS_PER_CATEGORY,
  MENU_CURRENCIES,
  MENU_THEMES,
  menuProblems,
  normalizeMenu,
  renderMenuHtml,
  SHOP_TYPES,
  shopDefaultCategories,
  shopTypeConfig,
  whatsappLink,
  type MenuCurrency,
  type MenuThemeId,
  type ShopTypeId,
} from "@/lib/qr-menu";
import { publishQrMenuFn } from "@/lib/qr-menu.functions";
import { cn } from "@/lib/utils";

type ItemRow = {
  id: number;
  name: string;
  price: string;
  description: string;
  photoUrl?: string | undefined;
  photoBusy?: boolean | undefined;
};
type CategoryRow = { id: number; name: string; items: ItemRow[] };

/** User's own photo -> compressed -> own R2 folder. No AI, no cost. */
async function uploadImage(file: File, maxSide: number): Promise<string> {
  const dataUrl = await compressToJpeg(file, maxSide);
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

export function QrShopMakerPage({ userId }: { userId: string }) {
  const { lang } = useLanguage();
  const text = qrMenuTexts(lang);
  const ids = useId();
  const nextId = useRef(100);
  const logoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const photoTarget = useRef<{ catId: number; itemId: number } | null>(null);
  const publishMenu = useServerFn(publishQrMenuFn);
  const [shopType, setShopType] = useState<ShopTypeId>("restaurant");
  const [form, setForm] = useState({ name: "", tagline: "", whatsapp: "", email: "" });
  const [currency, setCurrency] = useState<MenuCurrency>("AED");
  const [theme, setTheme] = useState<MenuThemeId>("classic");
  const [logo, setLogo] = useState<{ state: "empty" | "busy" } | { state: "own"; url: string }>({
    state: "empty",
  });
  const [categories, setCategories] = useState<CategoryRow[]>(() =>
    shopDefaultCategories("restaurant").map((cat) => ({
      id: nextId.current++,
      name: cat.name,
      items: Array.from({ length: cat.itemCount }, () => ({
        id: nextId.current++,
        name: "",
        price: "",
        description: "",
      })),
    })),
  );
  const [published, setPublished] = useState<{ memoryId: string; subdomain: string | null } | null>(
    null,
  );
  const [qrPng, setQrPng] = useState<string | null>(null);
  const publishedSnapshot = useRef<string | null>(null);

  const shop = shopTypeConfig(shopType);
  const isMenu = isMenuShop(shopType);
  // Menu wording for restaurants, catalog wording for every other shop.
  const words = isMenu
    ? {
        details: text.detailsTitle,
        nameLabel: text.nameLabel,
        nameNeeded: text.nameNeeded,
        itemsTitle: text.menuTitle,
        itemsHint: text.menuHint,
        itemName: text.itemName,
        itemPhoto: text.itemPhoto,
        preview: text.previewTitle,
        readyTitle: text.readyTitle,
        readyText: text.readyText,
        link: text.yourLink,
        open: text.openMenu,
        again: text.again,
        saved: text.savedNote,
        itemsNeeded: text.itemsNeeded,
        failed: text.failed,
      }
    : {
        details: text.shopDetailsTitle,
        nameLabel: text.shopNameLabel,
        nameNeeded: text.shopNameNeeded,
        itemsTitle: text.catalogTitle,
        itemsHint: text.catalogHint,
        itemName: text.productName,
        itemPhoto: text.productPhoto,
        preview: text.catalogPreview,
        readyTitle: text.catalogReadyTitle,
        readyText: text.catalogReadyText,
        link: text.catalogLink,
        open: text.openCatalog,
        again: text.catalogAgain,
        saved: text.catalogSavedNote,
        itemsNeeded: text.catalogItemsNeeded,
        failed: text.catalogFailed,
      };

  /** Picking a shop type swaps in its starter categories + suggested theme,
   * but never throws away items the owner already typed. */
  const pickShopType = (id: ShopTypeId) => {
    setShopType(id);
    setTheme(shopTypeConfig(id).theme);
    setCategories((list) => {
      const untouched = list.every((c) => c.items.every((i) => !i.name.trim() && !i.photoUrl));
      if (!untouched) return list;
      return shopDefaultCategories(id).map((cat) => ({
        id: nextId.current++,
        name: cat.name,
        items: Array.from({ length: cat.itemCount }, () => ({
          id: nextId.current++,
          name: "",
          price: "",
          description: "",
        })),
      }));
    });
  };

  const menu = useMemo(
    () =>
      normalizeMenu({
        shopType,
        name: form.name,
        tagline: form.tagline,
        whatsapp: form.whatsapp,
        email: form.email,
        currency,
        theme,
        ...(logo.state === "own" ? { logoUrl: logo.url } : {}),
        categories: categories.map((c) => ({
          name: c.name,
          items: c.items.map((i) => ({
            name: i.name,
            price: i.price,
            description: i.description,
            photoUrl: i.photoUrl,
          })),
        })),
      }),
    [shopType, form, currency, theme, logo, categories],
  );
  const previewHtml = useMemo(() => renderMenuHtml(menu), [menu]);
  const link = published?.subdomain ? liveUrls(published.subdomain).share : null;

  useEffect(() => {
    if (!link) {
      setQrPng(null);
      return;
    }
    let active = true;
    void QRCode.toDataURL(link, { width: 880, margin: 2, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setQrPng(url);
      })
      .catch(() => {
        if (active) {
          setQrPng(null);
          toast.error(text.qrFailed);
        }
      });
    return () => {
      active = false;
    };
  }, [link, text.qrFailed]);

  useEffect(() => {
    if (
      published &&
      publishedSnapshot.current &&
      publishedSnapshot.current !== JSON.stringify(menu)
    ) {
      publishedSnapshot.current = null;
      setPublished(null);
    }
  }, [published, menu]);

  const setCategory = (id: number, patch: Partial<CategoryRow>) =>
    setCategories((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const setItem = (catId: number, itemId: number, patch: Partial<ItemRow>) =>
    setCategories((list) =>
      list.map((c) =>
        c.id === catId
          ? { ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
          : c,
      ),
    );

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    if (isGuestUserId(userId)) {
      toast.error(text.loginNeeded);
      return;
    }
    setLogo({ state: "busy" });
    try {
      setLogo({ state: "own", url: await uploadImage(file, 600) });
    } catch {
      setLogo({ state: "empty" });
      toast.error(text.logoFailed);
    }
  };

  const pickPhoto = async (file: File | undefined) => {
    const target = photoTarget.current;
    if (!file || !target) return;
    if (isGuestUserId(userId)) {
      toast.error(text.loginNeeded);
      return;
    }
    setItem(target.catId, target.itemId, { photoBusy: true });
    try {
      const url = await uploadImage(file, 800);
      setItem(target.catId, target.itemId, { photoUrl: url, photoBusy: false });
    } catch {
      setItem(target.catId, target.itemId, { photoBusy: false });
      toast.error(text.photoFailed);
    }
  };

  const publishing = useMutation({
    mutationFn: async () => {
      const result = await publishMenu({
        data: {
          shopType: menu.shopType,
          name: menu.name,
          tagline: menu.tagline ?? "",
          whatsapp: menu.whatsapp ?? "",
          email: menu.email ?? "",
          currency: menu.currency,
          theme: menu.theme,
          ...(menu.logoUrl ? { logoUrl: menu.logoUrl } : {}),
          categories: menu.categories,
        },
      });
      if (!result.saved) throw new Error("not saved");
      return result;
    },
    onSuccess: (result) => {
      publishedSnapshot.current = JSON.stringify(menu);
      setPublished({ memoryId: result.memoryId, subdomain: result.subdomain });
    },
    onError: () => toast.error(words.failed),
  });

  const retryPublish = async () => {
    if (!published) return;
    const { data, error } = await supabase.rpc("publish_build", { _build_id: published.memoryId });
    if (!error && typeof data === "string" && data) setPublished({ ...published, subdomain: data });
    else toast.error(words.failed);
  };

  const submit = () => {
    if (isGuestUserId(userId)) {
      toast.error(text.loginNeeded);
      return;
    }
    if (form.whatsapp.trim() && !whatsappLink(form.whatsapp, form.name)) {
      toast.error(text.whatsappInvalid);
      return;
    }
    if (form.email.trim() && !isValidEmail(form.email)) {
      toast.error(text.emailInvalid);
      return;
    }
    const problems = menuProblems(menu);
    if (problems.includes("name")) {
      toast.error(words.nameNeeded);
      return;
    }
    if (problems.includes("items")) {
      toast.error(words.itemsNeeded);
      return;
    }
    publishing.mutate();
  };

  const card = "rounded-2xl border border-border bg-card p-5";

  if (published) {
    return (
      <CommunityShell userId={userId} title={text.title} subtitle={text.subtitle}>
        <section className={card}>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Check className="h-5 w-5 text-primary" /> {words.readyTitle}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{words.readyText}</p>
          {link ? (
            <div className="mt-4 space-y-4">
              {qrPng ? (
                <img
                  src={qrPng}
                  alt="Shop QR code"
                  className="mx-auto w-56 rounded-2xl border border-border bg-white p-2"
                />
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor={`${ids}-link`}>{words.link}</Label>
                <div className="flex gap-2">
                  <Input
                    id={`${ids}-link`}
                    readOnly
                    dir="ltr"
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={text.copyLink}
                    onClick={() => {
                      void (async () => {
                        try {
                          if (!navigator.clipboard) throw new Error("clipboard unavailable");
                          await navigator.clipboard.writeText(link);
                          toast.success(text.copied);
                        } catch {
                          toast.error(text.copyFailed);
                        }
                      })();
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {qrPng ? (
                  <Button asChild>
                    <a href={qrPng} download={`${menu.name || "shop"}-qr.png`}>
                      <Download className="h-4 w-4" /> {text.downloadQr}
                    </a>
                  </Button>
                ) : null}
                <Button asChild variant="outline">
                  <a href={link} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" /> {words.open}
                  </a>
                </Button>
                <Button type="button" variant="ghost" onClick={() => setPublished(null)}>
                  {words.again}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{words.saved}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-destructive">{words.failed}</p>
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
    <CommunityShell userId={userId} title={text.title} subtitle={text.subtitle}>
      <div className="space-y-4">
        <section className={card}>
          <h2 className="font-display text-base font-semibold">{words.details}</h2>
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">{text.shopTypeLabel}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {SHOP_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={shopType === t.id}
                  onClick={() => pickShopType(t.id)}
                  className={cn(
                    "rounded-full border-2 px-3 py-1.5 text-sm transition-colors",
                    shopType === t.id
                      ? "border-primary bg-primary/10 font-semibold"
                      : "border-border hover:border-primary/50",
                  )}
                >
                  {t.emoji} {text.shopTypes[t.id]}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-name`}>{words.nameLabel}</Label>
              <Input
                id={`${ids}-name`}
                maxLength={80}
                placeholder={`e.g. ${shop.nameExample}`}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-tagline`}>{text.taglineLabel}</Label>
              <Input
                id={`${ids}-tagline`}
                maxLength={120}
                placeholder={`e.g. ${shop.taglineExample}`}
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-wa`}>{text.whatsappLabel}</Label>
              <Input
                id={`${ids}-wa`}
                type="tel"
                dir="ltr"
                maxLength={24}
                placeholder="+971 50 123 4567"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-email`}>{text.emailLabel}</Label>
              <Input
                id={`${ids}-email`}
                type="email"
                dir="ltr"
                maxLength={120}
                placeholder={text.emailPlaceholder}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-currency`}>{text.currencyLabel}</Label>
              <select
                id={`${ids}-currency`}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as MenuCurrency)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {MENU_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-muted-foreground">
              {logo.state === "own" ? (
                <img src={logo.url} alt="" className="h-full w-full object-cover" />
              ) : logo.state === "busy" ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ImagePlus className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-medium">{text.logoLabel}</p>
              <input
                ref={logoInput}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label={text.logoLabel}
                onChange={(e) => {
                  void pickLogo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-1.5"
                disabled={logo.state === "busy"}
                onClick={() => logoInput.current?.click()}
              >
                {logo.state === "busy"
                  ? text.uploading
                  : logo.state === "own"
                    ? text.changeLogo
                    : text.addLogo}
              </Button>
            </div>
          </div>

          <fieldset className="mt-4">
            <legend className="text-sm font-medium">{text.themeLabel}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {MENU_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={theme === t.id}
                  onClick={() => setTheme(t.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm transition-colors",
                    theme === t.id
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50",
                  )}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/10"
                    style={{ backgroundColor: t.accent }}
                  />
                  {t.name}
                </button>
              ))}
            </div>
          </fieldset>
        </section>

        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={words.itemPhoto}
          onChange={(e) => {
            void pickPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{words.itemsTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{words.itemsHint}</p>
          <div className="mt-4 space-y-5">
            {categories.map((cat, catIndex) => (
              <div
                key={cat.id}
                data-testid={`category-${catIndex + 1}`}
                className="rounded-xl border border-border p-3"
              >
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Label htmlFor={`${ids}-cat-${cat.id}`}>
                      {text.categoryName} {catIndex + 1}
                    </Label>
                    <Input
                      id={`${ids}-cat-${cat.id}`}
                      maxLength={60}
                      placeholder={`e.g. ${shop.categories.join(", ")}`}
                      value={cat.name}
                      onChange={(e) => setCategory(cat.id, { name: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`${text.removeCategory} ${catIndex + 1}`}
                    disabled={categories.length === 1}
                    onClick={() => setCategories((list) => list.filter((c) => c.id !== cat.id))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <ul className="mt-3 space-y-3">
                  {cat.items.map((item, itemIndex) => (
                    <li key={item.id} className="space-y-2 rounded-lg bg-secondary/50 p-2.5">
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,6.5rem)_auto] items-end gap-2">
                        <div className="min-w-0 space-y-1">
                          <Label htmlFor={`${ids}-item-${item.id}`}>
                            {words.itemName} {itemIndex + 1}
                          </Label>
                          <Input
                            id={`${ids}-item-${item.id}`}
                            maxLength={80}
                            placeholder={shop.itemExample}
                            value={item.name}
                            onChange={(e) => setItem(cat.id, item.id, { name: e.target.value })}
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <Label htmlFor={`${ids}-price-${item.id}`}>{text.itemPrice}</Label>
                          <Input
                            id={`${ids}-price-${item.id}`}
                            inputMode="decimal"
                            maxLength={30}
                            placeholder="25"
                            value={item.price}
                            onChange={(e) => setItem(cat.id, item.id, { price: e.target.value })}
                          />
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`${text.removeItem} ${itemIndex + 1}`}
                          disabled={cat.items.length === 1}
                          onClick={() =>
                            setCategory(cat.id, {
                              items: cat.items.filter((i) => i.id !== item.id),
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <Input
                        aria-label={`${text.itemDesc} ${itemIndex + 1}`}
                        maxLength={160}
                        placeholder={`${text.itemDesc} — ${shop.detailExample}`}
                        value={item.description}
                        onChange={(e) => setItem(cat.id, item.id, { description: e.target.value })}
                      />
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background text-muted-foreground">
                          {item.photoUrl ? (
                            <img
                              src={item.photoUrl}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : item.photoBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ImagePlus className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">{words.itemPhoto}</p>
                          <div className="mt-0.5 flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={item.photoBusy}
                              onClick={() => {
                                photoTarget.current = { catId: cat.id, itemId: item.id };
                                photoInput.current?.click();
                              }}
                            >
                              {item.photoBusy
                                ? text.uploading
                                : item.photoUrl
                                  ? text.changePhoto
                                  : text.addPhoto}
                            </Button>
                            {item.photoUrl ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={`${text.removePhoto} ${itemIndex + 1}`}
                                onClick={() => setItem(cat.id, item.id, { photoUrl: undefined })}
                              >
                                {text.removePhoto}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                {cat.items.length < MAX_ITEMS_PER_CATEGORY ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() =>
                      setCategory(cat.id, {
                        items: [
                          ...cat.items,
                          { id: nextId.current++, name: "", price: "", description: "" },
                        ],
                      })
                    }
                  >
                    <Plus className="h-4 w-4" /> {text.addItem}
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
          {categories.length < MAX_CATEGORIES ? (
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() =>
                setCategories((list) => [
                  ...list,
                  {
                    id: nextId.current++,
                    name: "",
                    items: [{ id: nextId.current++, name: "", price: "", description: "" }],
                  },
                ])
              }
            >
              <Plus className="h-4 w-4" /> {text.addCategory}
            </Button>
          ) : null}
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{words.preview}</h2>
          <iframe
            title={words.preview}
            data-testid="catalog-preview"
            sandbox=""
            srcDoc={previewHtml}
            className="mx-auto mt-3 h-[70vh] w-full max-w-[420px] rounded-[1.6rem] border border-border bg-white"
          />
        </section>

        <Button
          size="lg"
          className="w-full"
          disabled={
            publishing.isPending ||
            logo.state === "busy" ||
            categories.some((c) => c.items.some((i) => i.photoBusy))
          }
          onClick={submit}
        >
          {publishing.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> {text.publishing}
            </>
          ) : (
            <>
              <QrCode className="h-4 w-4" /> {text.publish}
            </>
          )}
        </Button>
      </div>
    </CommunityShell>
  );
}
