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
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { liveUrls } from "@/components/nova/BuildDomain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { whatsappOrderTexts } from "@/i18n/whatsapp-order";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_ORDER_MESSAGE,
  MAX_PRODUCTS,
  MENU_CURRENCIES,
  MENU_THEMES,
  ORDER_COUNTRIES,
  normalizeOrder,
  orderLink,
  orderProblems,
  renderOrderHtml,
  type OrderCountryCode,
  type OrderCurrency,
  type OrderThemeId,
} from "@/lib/whatsapp-order";
import { isGuestUserId } from "@/lib/guest-tools";
import { takeVoicePrefill } from "@/lib/voice-command";
import { publishWhatsappOrderFn } from "@/lib/whatsapp-order.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/whatsapp-order-maker")({
  head: () => ({
    meta: [
      { title: "WhatsApp Order Link Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a WhatsApp order link and QR code for your shop in minutes. Add products and customers send their full order to your WhatsApp.",
      },
      { property: "og:title", content: "WhatsApp Order Link Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "Shop order link, QR code and product order page. No coding.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WhatsappOrderMakerPage,
});

type ProductRow = { id: number; name: string; price: string; description: string };

function useQrPng(link: string | null, onError: (link: string) => void): string | null {
  const [qrPng, setQrPng] = useState<string | null>(null);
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
          onError(link);
        }
      });
    return () => {
      active = false;
    };
    // onError is a stable ref-backed callback in the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);
  return qrPng;
}

function WhatsappOrderMakerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = whatsappOrderTexts(lang);
  const ids = useId();
  const nextId = useRef(100);
  const publishOrder = useServerFn(publishWhatsappOrderFn);

  const [form, setForm] = useState({ name: "", phone: "", message: DEFAULT_ORDER_MESSAGE });
  const [country, setCountry] = useState<OrderCountryCode>("971");
  const [currency, setCurrency] = useState<OrderCurrency>("AED");
  const [theme, setTheme] = useState<OrderThemeId>("fresh");
  const [products, setProducts] = useState<ProductRow[]>([
    { id: 1, name: "", price: "", description: "" },
    { id: 2, name: "", price: "", description: "" },
  ]);
  const [published, setPublished] = useState<{ memoryId: string; subdomain: string | null } | null>(
    null,
  );
  const publishedSnapshot = useRef<string | null>(null);
  const qrToastedFor = useRef<string | null>(null);
  const onQrError = (link: string) => {
    if (qrToastedFor.current === link) return;
    qrToastedFor.current = link;
    toast.error(text.qrFailed);
  };

  // Bol Kar Kaam Karo: spoken details arrive pre-filled, once.
  useEffect(() => {
    const prefill = takeVoicePrefill("whatsapp-order");
    if (!prefill) return;
    setForm((f) => ({
      ...f,
      ...(prefill.businessName ? { name: prefill.businessName } : {}),
      ...(prefill.phone ? { phone: prefill.phone } : {}),
    }));
    if (prefill.itemName || prefill.amount) {
      setProducts([
        {
          id: nextId.current++,
          name: prefill.itemName ?? "",
          price: prefill.amount ?? "",
          description: "",
        },
      ]);
    }
  }, []);

  const order = useMemo(
    () =>
      normalizeOrder({
        name: form.name,
        country,
        phone: form.phone,
        message: form.message,
        currency,
        theme,
        products,
      }),
    [form, country, currency, theme, products],
  );
  const simpleLink = orderLink(country, form.phone, form.message);
  const previewHtml = useMemo(() => renderOrderHtml(order), [order]);
  const pageLink = published?.subdomain ? liveUrls(published.subdomain).share : null;
  const simpleQr = useQrPng(simpleLink, onQrError);
  const pageQr = useQrPng(pageLink, onQrError);

  useEffect(() => {
    if (
      published &&
      publishedSnapshot.current &&
      publishedSnapshot.current !== JSON.stringify(order)
    ) {
      publishedSnapshot.current = null;
      setPublished(null);
    }
  }, [published, order]);

  const setProduct = (id: number, patch: Partial<ProductRow>) =>
    setProducts((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const publishing = useMutation({
    mutationFn: async () => {
      const result = await publishOrder({
        data: {
          name: order.name,
          country: order.country,
          phone: order.phone,
          message: order.message,
          currency: order.currency,
          theme: order.theme,
          products: order.products,
        },
      });
      if (!result.saved) throw new Error("not saved");
      return result;
    },
    onSuccess: (result) => {
      publishedSnapshot.current = JSON.stringify(order);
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

  const submit = () => {
    if (isGuestUserId(user.id)) {
      toast.error(text.loginNeeded);
      return;
    }
    const problems = orderProblems(order);
    if (problems.includes("name")) {
      toast.error(text.nameNeeded);
      return;
    }
    if (problems.includes("phone")) {
      toast.error(text.phoneNeeded);
      return;
    }
    if (problems.includes("products")) {
      toast.error(text.productsNeeded);
      return;
    }
    publishing.mutate();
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

  const card = "rounded-2xl border border-border bg-card p-5";
  const linkRow = (id: string, label: string, link: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input id={id} readOnly dir="ltr" value={link} onFocus={(e) => e.target.select()} />
        <Button
          type="button"
          variant="outline"
          aria-label={text.copyLink}
          onClick={() => void copy(link)}
        >
          <Copy className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  if (published) {
    return (
      <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
        <section className={card}>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Check className="h-5 w-5 text-primary" /> {text.readyTitle}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{text.readyText}</p>
          {pageLink ? (
            <div className="mt-4 space-y-4">
              {pageQr ? (
                <img
                  src={pageQr}
                  alt="Order page QR code"
                  className="mx-auto w-56 rounded-2xl border border-border bg-white p-2"
                />
              ) : null}
              {linkRow(`${ids}-page-link`, text.yourLink, pageLink)}
              <div className="flex flex-wrap gap-2">
                {pageQr ? (
                  <Button asChild>
                    <a href={pageQr} download={`${order.name || "shop"}-order-qr.png`}>
                      <Download className="h-4 w-4" /> {text.downloadQr}
                    </a>
                  </Button>
                ) : null}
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
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-currency`}>{text.currencyLabel}</Label>
              <select
                id={`${ids}-currency`}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as OrderCurrency)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {MENU_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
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
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-phone`}>{text.phoneLabel}</Label>
              <Input
                id={`${ids}-phone`}
                type="tel"
                dir="ltr"
                maxLength={24}
                placeholder={text.phonePlaceholder}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">{text.phoneHint}</p>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor={`${ids}-message`}>{text.messageLabel}</Label>
              <Input
                id={`${ids}-message`}
                maxLength={300}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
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

        <section className={card}>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <Link2 className="h-4 w-4 text-primary" /> {text.linkTitle}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{text.linkHint}</p>
          {simpleLink ? (
            <div className="mt-4 space-y-4">
              {linkRow(`${ids}-simple-link`, text.linkTitle, simpleLink)}
              <div className="flex flex-wrap items-center gap-4">
                {simpleQr ? (
                  <img
                    src={simpleQr}
                    alt="WhatsApp order QR code"
                    className="w-36 rounded-2xl border border-border bg-white p-2"
                  />
                ) : null}
                {simpleQr ? (
                  <Button asChild variant="outline">
                    <a href={simpleQr} download={`${order.name || "shop"}-whatsapp-qr.png`}>
                      <Download className="h-4 w-4" /> {text.downloadQr}
                    </a>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">{text.phoneNeeded}</p>
          )}
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.productsTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{text.productsHint}</p>
          <ul className="mt-4 space-y-3">
            {products.map((p, index) => (
              <li key={p.id} className="space-y-2 rounded-lg bg-secondary/50 p-2.5">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,6.5rem)_auto] items-end gap-2">
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${ids}-product-${p.id}`}>
                      {text.productName} {index + 1}
                    </Label>
                    <Input
                      id={`${ids}-product-${p.id}`}
                      maxLength={80}
                      value={p.name}
                      onChange={(e) => setProduct(p.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${ids}-price-${p.id}`}>{text.productPrice}</Label>
                    <Input
                      id={`${ids}-price-${p.id}`}
                      inputMode="decimal"
                      maxLength={30}
                      placeholder="25"
                      value={p.price}
                      onChange={(e) => setProduct(p.id, { price: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`${text.removeProduct} ${index + 1}`}
                    disabled={products.length === 1}
                    onClick={() => setProducts((list) => list.filter((x) => x.id !== p.id))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Input
                  aria-label={`${text.productDesc} ${index + 1}`}
                  maxLength={160}
                  placeholder={text.productDesc}
                  value={p.description}
                  onChange={(e) => setProduct(p.id, { description: e.target.value })}
                />
              </li>
            ))}
          </ul>
          {products.length < MAX_PRODUCTS ? (
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() =>
                setProducts((list) => [
                  ...list,
                  { id: nextId.current++, name: "", price: "", description: "" },
                ])
              }
            >
              <Plus className="h-4 w-4" /> {text.addProduct}
            </Button>
          ) : null}
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.previewTitle}</h2>
          <iframe
            title={text.previewTitle}
            data-testid="order-preview"
            sandbox="allow-scripts"
            srcDoc={previewHtml}
            className="mx-auto mt-3 h-[70vh] w-full max-w-[420px] rounded-[1.6rem] border border-border bg-white"
          />
        </section>

        <Button size="lg" className="w-full" disabled={publishing.isPending} onClick={submit}>
          {publishing.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> {text.publishing}
            </>
          ) : (
            <>
              <MessageCircle className="h-4 w-4" /> {text.publish}
            </>
          )}
        </Button>
      </div>
    </CommunityShell>
  );
}
