import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Printer,
  ReceiptText,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { liveUrls } from "@/components/nova/BuildDomain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/i18n/LanguageContext";
import { invoiceTexts } from "@/i18n/invoice";
import { supabase } from "@/integrations/supabase/client";
import { compressToJpeg } from "@/lib/image-compress";
import {
  MAX_INVOICE_ITEMS,
  MENU_CURRENCIES,
  MENU_THEMES,
  formatMoney,
  invoiceProblems,
  invoiceTotals,
  invoiceWhatsappLink,
  nextInvoiceNumber,
  normalizeInvoice,
  renderInvoiceHtml,
  todayIso,
  type DiscountType,
  type InvoiceCurrency,
  type InvoiceThemeId,
} from "@/lib/invoice";
import { isGuestUserId } from "@/lib/guest-tools";
import { takeVoicePrefill } from "@/lib/voice-command";
import { publishInvoiceFn } from "@/lib/invoice.functions";
import { renderInvoicePng } from "@/lib/invoice-png";
import { cn } from "@/lib/utils";
import { ORDER_COUNTRIES, type OrderCountryCode } from "@/lib/whatsapp-order";

export const Route = createFileRoute("/_authenticated/invoice-maker")({
  head: () => ({
    meta: [
      { title: "Invoice / Bill Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a shop invoice or bill in minutes: add items, discount and VAT, download the picture and send it to your customer on WhatsApp.",
      },
      { property: "og:title", content: "Invoice / Bill Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "Shop bill with logo, VAT and WhatsApp sharing. No coding.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvoiceMakerPage,
});

type ItemRow = { id: number; description: string; qty: string; rate: string };

const STORAGE_KEY = "nqai-invoice-business";

type SavedBusiness = {
  businessName?: string;
  businessPhone?: string;
  address?: string;
  logoUrl?: string;
  notes?: string;
  currency?: InvoiceCurrency;
  theme?: InvoiceThemeId;
  country?: OrderCountryCode;
  lastNumber?: string;
};

async function uploadLogo(file: File): Promise<string> {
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

function InvoiceMakerPage() {
  const { user } = Route.useRouteContext();
  const { lang } = useLanguage();
  const text = invoiceTexts(lang);
  const ids = useId();
  const nextId = useRef(100);
  const logoInput = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const publishInvoice = useServerFn(publishInvoiceFn);

  const [form, setForm] = useState({
    businessName: "",
    businessPhone: "",
    address: "",
    customerName: "",
    customerPhone: "",
    number: "INV-001",
    date: todayIso(),
    dueDate: "",
    discountValue: "",
    vatPercent: "",
    delivery: "",
    paid: "",
    notes: "",
  });
  const [country, setCountry] = useState<OrderCountryCode>("971");
  const [currency, setCurrency] = useState<InvoiceCurrency>("AED");
  const [theme, setTheme] = useState<InvoiceThemeId>("classic");
  const [discountType, setDiscountType] = useState<DiscountType>("amount");
  const [items, setItems] = useState<ItemRow[]>([
    { id: 1, description: "", qty: "1", rate: "" },
    { id: 2, description: "", qty: "1", rate: "" },
  ]);
  const [logo, setLogo] = useState<{ state: "empty" | "busy" } | { state: "own"; url: string }>({
    state: "empty",
  });
  const [published, setPublished] = useState<{ memoryId: string; subdomain: string | null } | null>(
    null,
  );
  const [downloading, setDownloading] = useState(false);
  const publishedSnapshot = useRef<string | null>(null);
  const usedNumber = useRef<string | null>(null);

  // Remembered shop details (this phone only) fill the form on return visits.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as SavedBusiness;
      setForm((f) => ({
        ...f,
        businessName: saved.businessName ?? f.businessName,
        businessPhone: saved.businessPhone ?? f.businessPhone,
        address: saved.address ?? f.address,
        notes: saved.notes ?? f.notes,
        number: nextInvoiceNumber(saved.lastNumber),
      }));
      if (saved.currency) setCurrency(saved.currency);
      if (saved.theme) setTheme(saved.theme);
      if (saved.country) setCountry(saved.country);
      if (saved.logoUrl) setLogo({ state: "own", url: saved.logoUrl });
    } catch {
      /* first visit */
    }
  }, []);

  // Bol Kar Kaam Karo: spoken details arrive pre-filled, once.
  useEffect(() => {
    const prefill = takeVoicePrefill("invoice");
    if (!prefill) return;
    setForm((f) => ({
      ...f,
      ...(prefill.businessName ? { businessName: prefill.businessName } : {}),
      ...(prefill.customerName ? { customerName: prefill.customerName } : {}),
      ...(prefill.phone ? { customerPhone: prefill.phone } : {}),
    }));
    if (prefill.amount || prefill.itemName) {
      setItems([
        {
          id: nextId.current++,
          description: prefill.itemName ?? "",
          qty: "1",
          rate: prefill.amount ?? "",
        },
      ]);
    }
  }, []);

  const invoice = useMemo(
    () =>
      normalizeInvoice({
        ...form,
        dueDate: form.dueDate || undefined,
        country,
        currency,
        theme,
        discountType,
        items,
        ...(logo.state === "own" ? { logoUrl: logo.url } : {}),
      }),
    [form, country, currency, theme, discountType, items, logo],
  );
  const previewHtml = useMemo(() => renderInvoiceHtml(invoice), [invoice]);
  const pageLink = published?.subdomain ? liveUrls(published.subdomain).share : null;
  const whatsappLink = invoiceWhatsappLink(invoice, pageLink);
  const totals = invoiceTotals(invoice);

  // Any edit after publish makes the shared link stale: drop it so the
  // user re-publishes instead of sending the old invoice.
  useEffect(() => {
    if (
      published &&
      publishedSnapshot.current &&
      publishedSnapshot.current !== JSON.stringify(invoice)
    ) {
      publishedSnapshot.current = null;
      setPublished(null);
    }
  }, [published, invoice]);

  const remember = (lastNumber?: string) => {
    try {
      // Print/WhatsApp remember shop details only: keep the previous
      // lastNumber so the invoice number advances only on download/publish.
      const previous = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as SavedBusiness;
      const keptNumber = lastNumber ?? previous.lastNumber;
      const saved: SavedBusiness = {
        businessName: form.businessName,
        businessPhone: form.businessPhone,
        address: form.address,
        notes: form.notes,
        currency,
        theme,
        country,
        ...(logo.state === "own" ? { logoUrl: logo.url } : {}),
        ...(keptNumber ? { lastNumber: keptNumber } : {}),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* storage unavailable */
    }
  };

  const removeLogo = () => {
    setLogo({ state: "empty" });
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as SavedBusiness;
      delete saved.logoUrl;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* storage unavailable */
    }
  };

  const newInvoice = () => {
    publishedSnapshot.current = null;
    setPublished(null);
    setForm((f) => ({
      ...f,
      customerName: "",
      customerPhone: "",
      // Advance only if this number was actually downloaded/published.
      number: usedNumber.current === f.number ? nextInvoiceNumber(f.number) : f.number,
      date: todayIso(),
      dueDate: "",
      discountValue: "",
      vatPercent: "",
      delivery: "",
      paid: "",
    }));
    setItems([
      { id: nextId.current++, description: "", qty: "1", rate: "" },
      { id: nextId.current++, description: "", qty: "1", rate: "" },
    ]);
  };

  const setItem = (id: number, patch: Partial<ItemRow>) =>
    setItems((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    if (isGuestUserId(user.id)) {
      toast.error(text.loginNeeded);
      return;
    }
    setLogo({ state: "busy" });
    try {
      setLogo({ state: "own", url: await uploadLogo(file) });
    } catch {
      setLogo({ state: "empty" });
      toast.error(text.logoFailed);
    }
  };

  const checkReady = (): boolean => {
    const problems = invoiceProblems(invoice);
    if (problems.includes("businessName")) {
      toast.error(text.nameNeeded);
      return false;
    }
    if (problems.includes("items")) {
      toast.error(text.itemsNeeded);
      return false;
    }
    if (problems.includes("amounts")) {
      toast.error(text.amountsNeeded);
      return false;
    }
    if (problems.includes("dates")) {
      toast.error(text.datesNeeded);
      return false;
    }
    return true;
  };

  const downloadPng = async () => {
    if (!checkReady()) return;
    setDownloading(true);
    try {
      const blob = await renderInvoicePng(invoice);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${invoice.businessName || "invoice"}-${invoice.number}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      usedNumber.current = invoice.number;
      remember(invoice.number);
    } catch {
      toast.error(text.pngFailed);
    } finally {
      setDownloading(false);
    }
  };

  const printPdf = () => {
    if (!checkReady()) return;
    remember();
    previewRef.current?.contentWindow?.print();
  };

  const publishing = useMutation({
    mutationFn: async () => {
      const result = await publishInvoice({
        data: {
          businessName: invoice.businessName,
          ...(invoice.logoUrl ? { logoUrl: invoice.logoUrl } : {}),
          ...(invoice.businessPhone ? { businessPhone: invoice.businessPhone } : {}),
          ...(invoice.address ? { address: invoice.address } : {}),
          ...(invoice.customerName ? { customerName: invoice.customerName } : {}),
          ...(invoice.customerPhone ? { customerPhone: invoice.customerPhone } : {}),
          country: invoice.country,
          number: invoice.number,
          date: invoice.date,
          ...(invoice.dueDate ? { dueDate: invoice.dueDate } : {}),
          items: invoice.items,
          discountType: invoice.discountType,
          discountValue: invoice.discountValue,
          vatPercent: invoice.vatPercent,
          delivery: invoice.delivery,
          paid: invoice.paid,
          ...(invoice.notes ? { notes: invoice.notes } : {}),
          currency: invoice.currency,
          theme: invoice.theme,
        },
      });
      if (!result.saved) throw new Error("not saved");
      return result;
    },
    onSuccess: (result) => {
      usedNumber.current = invoice.number;
      remember(invoice.number);
      publishedSnapshot.current = JSON.stringify(invoice);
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

  const card = "rounded-2xl border border-border bg-card p-5";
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
                {whatsappLink ? (
                  <Button asChild>
                    <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="h-4 w-4" /> {text.whatsappCustomer}
                    </a>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  disabled={downloading || logo.state === "busy"}
                  onClick={() => void downloadPng()}
                >
                  <Download className="h-4 w-4" /> {text.downloadPng}
                </Button>
                <Button asChild variant="outline">
                  <a href={pageLink} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" /> {text.openPage}
                  </a>
                </Button>
                <Button type="button" variant="ghost" onClick={newInvoice}>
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
          <h2 className="font-display text-base font-semibold">{text.businessTitle}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field(
              `${ids}-business`,
              text.businessName,
              form.businessName,
              (v) => setForm({ ...form, businessName: v }),
              { maxLength: 80, placeholder: text.businessNamePlaceholder },
            )}
            {field(
              `${ids}-business-phone`,
              text.businessPhone,
              form.businessPhone,
              (v) => setForm({ ...form, businessPhone: v }),
              { type: "tel", dir: "ltr", maxLength: 24, placeholder: "050 123 4567" },
            )}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor={`${ids}-address`}>{text.address}</Label>
              <Textarea
                id={`${ids}-address`}
                rows={2}
                maxLength={200}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-currency`}>{text.currencyLabel}</Label>
              <select
                id={`${ids}-currency`}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as InvoiceCurrency)}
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
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-secondary text-muted-foreground">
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
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={logo.state === "busy"}
                  onClick={() => logoInput.current?.click()}
                >
                  {logo.state === "busy"
                    ? text.uploading
                    : logo.state === "own"
                      ? text.changeLogo
                      : text.addLogo}
                </Button>
                {logo.state === "own" ? (
                  <Button type="button" size="sm" variant="ghost" onClick={removeLogo}>
                    <Trash2 className="h-4 w-4" /> {text.removeLogo}
                  </Button>
                ) : null}
              </div>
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
          <p className="mt-3 text-xs text-muted-foreground">{text.rememberedNote}</p>
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.customerTitle}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field(
              `${ids}-customer`,
              text.customerName,
              form.customerName,
              (v) => setForm({ ...form, customerName: v }),
              { maxLength: 80 },
            )}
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
            {field(
              `${ids}-customer-phone`,
              text.customerPhone,
              form.customerPhone,
              (v) => setForm({ ...form, customerPhone: v }),
              { type: "tel", dir: "ltr", maxLength: 24, placeholder: "050 123 4567" },
            )}
            {field(
              `${ids}-number`,
              text.numberLabel,
              form.number,
              (v) => setForm({ ...form, number: v }),
              { maxLength: 30, dir: "ltr" },
            )}
            {field(`${ids}-date`, text.dateLabel, form.date, (v) => setForm({ ...form, date: v }), {
              type: "date",
            })}
            {field(
              `${ids}-due`,
              text.dueDateLabel,
              form.dueDate,
              (v) => setForm({ ...form, dueDate: v }),
              { type: "date" },
            )}
          </div>
        </section>

        <section className={card}>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <ReceiptText className="h-4 w-4 text-primary" /> {text.itemsTitle}
          </h2>
          <ul className="mt-4 space-y-3">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="grid grid-cols-[minmax(0,1fr)_4.5rem_6rem_auto] items-end gap-2 rounded-lg bg-secondary/50 p-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <Label htmlFor={`${ids}-item-${item.id}`}>
                    {text.itemDesc} {index + 1}
                  </Label>
                  <Input
                    id={`${ids}-item-${item.id}`}
                    maxLength={120}
                    value={item.description}
                    onChange={(e) => setItem(item.id, { description: e.target.value })}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label htmlFor={`${ids}-qty-${item.id}`}>{text.itemQty}</Label>
                  <Input
                    id={`${ids}-qty-${item.id}`}
                    inputMode="decimal"
                    maxLength={12}
                    value={item.qty}
                    onChange={(e) => setItem(item.id, { qty: e.target.value })}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label htmlFor={`${ids}-rate-${item.id}`}>{text.itemRate}</Label>
                  <Input
                    id={`${ids}-rate-${item.id}`}
                    inputMode="decimal"
                    maxLength={20}
                    placeholder="25"
                    value={item.rate}
                    onChange={(e) => setItem(item.id, { rate: e.target.value })}
                  />
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`${text.removeItem} ${index + 1}`}
                  disabled={items.length === 1}
                  onClick={() => setItems((list) => list.filter((x) => x.id !== item.id))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          {items.length < MAX_INVOICE_ITEMS ? (
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() =>
                setItems((list) => [
                  ...list,
                  { id: nextId.current++, description: "", qty: "1", rate: "" },
                ])
              }
            >
              <Plus className="h-4 w-4" /> {text.addItem}
            </Button>
          ) : null}
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.chargesTitle}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-discount`}>{text.discountLabel}</Label>
              <div className="flex gap-2">
                <Input
                  id={`${ids}-discount`}
                  inputMode="decimal"
                  maxLength={20}
                  placeholder="0"
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                />
                <div className="flex shrink-0 overflow-hidden rounded-md border border-input">
                  {(["amount", "percent"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={discountType === kind}
                      onClick={() => setDiscountType(kind)}
                      className={cn(
                        "px-3 text-sm",
                        discountType === kind
                          ? "bg-primary text-primary-foreground"
                          : "bg-background",
                      )}
                    >
                      {kind === "amount" ? text.discountAmount : text.discountPercent}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-vat`}>{text.vatLabel}</Label>
              <Input
                id={`${ids}-vat`}
                inputMode="decimal"
                maxLength={8}
                placeholder="0"
                value={form.vatPercent}
                onChange={(e) => setForm({ ...form, vatPercent: e.target.value })}
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, vatPercent: "5" })}
                  className="rounded-full border border-border px-3 py-1 text-xs hover:border-primary"
                >
                  {text.vatUae}
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, vatPercent: "" })}
                  className="rounded-full border border-border px-3 py-1 text-xs hover:border-primary"
                >
                  {text.vatNone}
                </button>
              </div>
            </div>
            {field(
              `${ids}-delivery`,
              text.deliveryLabel,
              form.delivery,
              (v) => setForm({ ...form, delivery: v }),
              { inputMode: "decimal", maxLength: 20, placeholder: "0" },
            )}
            <div>
              {field(
                `${ids}-paid`,
                text.paidLabel,
                form.paid,
                (v) => setForm({ ...form, paid: v }),
                {
                  inputMode: "decimal",
                  maxLength: 20,
                  placeholder: "0",
                },
              )}
              {totals.changeDue > 0 ? (
                <p className="mt-1.5 text-sm font-semibold text-primary" aria-live="polite">
                  {text.changeDueLabel}: {formatMoney(totals.changeDue, currency)}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor={`${ids}-notes`}>{text.notesLabel}</Label>
              <Textarea
                id={`${ids}-notes`}
                rows={3}
                maxLength={500}
                placeholder={text.notesPlaceholder}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
        </section>

        <section className={card}>
          <h2 className="font-display text-base font-semibold">{text.previewTitle}</h2>
          <iframe
            ref={previewRef}
            title={text.previewTitle}
            data-testid="invoice-preview"
            sandbox="allow-same-origin allow-modals"
            srcDoc={previewHtml}
            className="mx-auto mt-3 h-[75vh] w-full max-w-[560px] rounded-[1.2rem] border border-border bg-white"
          />
        </section>

        <div className="space-y-3">
          <Button type="button" size="lg" variant="ghost" className="w-full" onClick={newInvoice}>
            <Plus className="h-4 w-4" /> {text.again}
          </Button>
          <Button
            size="lg"
            className="w-full"
            disabled={downloading || logo.state === "busy"}
            onClick={() => void downloadPng()}
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}{" "}
            {text.downloadPng}
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={logo.state === "busy"}
              onClick={printPdf}
            >
              <Printer className="h-4 w-4" /> {text.printPdf}
            </Button>
            {whatsappLink ? (
              <Button asChild size="lg" variant="outline">
                <a
                  href={whatsappLink}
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
                  <MessageCircle className="h-4 w-4" /> {text.whatsappCustomer}
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={() => toast.error(text.customerPhoneNeeded)}
              >
                <MessageCircle className="h-4 w-4" /> {text.whatsappCustomer}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{text.whatsappHint}</p>
          <Button
            size="lg"
            variant="secondary"
            className="w-full"
            disabled={publishing.isPending || logo.state === "busy"}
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
