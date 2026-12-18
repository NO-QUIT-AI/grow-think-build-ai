/** Invoice / Bill Maker: pure data shaping, totals math + standalone invoice
 * HTML. No AI, no database here — the publish server function stores the
 * rendered HTML as a normal website build so /s/<slug> serves it, exactly
 * like QR Menu / WhatsApp Order. PNG rendering lives in invoice-png.ts. */
import {
  MENU_CURRENCIES,
  MENU_THEMES,
  escapeHtml,
  type MenuCurrency,
  type MenuThemeId,
} from "./qr-menu";
import {
  ORDER_COUNTRIES,
  normalizePhone,
  parsePrice,
  type OrderCountryCode,
} from "./whatsapp-order";

export { MENU_CURRENCIES, MENU_THEMES };
export type InvoiceCurrency = MenuCurrency;
export type InvoiceThemeId = MenuThemeId;

export const MAX_INVOICE_ITEMS = 60;

export type InvoiceItem = { description: string; qty: string; rate: string };
export type DiscountType = "amount" | "percent";

export type Invoice = {
  businessName: string;
  logoUrl?: string | undefined;
  businessPhone?: string | undefined;
  address?: string | undefined;
  customerName?: string | undefined;
  customerPhone?: string | undefined;
  country: OrderCountryCode;
  number: string;
  date: string; // yyyy-mm-dd
  dueDate?: string | undefined;
  items: InvoiceItem[];
  discountType: DiscountType;
  discountValue: string;
  vatPercent: string;
  delivery: string;
  paid: string;
  notes?: string | undefined;
  currency: InvoiceCurrency;
  theme: InvoiceThemeId;
};
export type InvoiceInput = { [K in keyof Invoice]?: Invoice[K] | undefined };

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
const cleanMultiline = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const dateOr = (v: unknown) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v.trim())) return "";
  const value = v.trim();
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  // Reject impossible dates (2026-02-31) that Date would roll over.
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
    ? value
    : "";
};

export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "INV-001" -> "INV-002"; no trailing number -> append "-002". */
export function nextInvoiceNumber(previous: string | undefined): string {
  const prev = clean(previous, 30);
  if (!prev) return "INV-001";
  const match = prev.match(/^(.*?)(\d+)$/);
  if (!match) return `${prev}-002`;
  const next = String(Number(match[2]) + 1).padStart(match[2]!.length, "0");
  return `${match[1]}${next}`;
}

export function normalizeInvoice(input: InvoiceInput | null | undefined): Invoice {
  const currency = MENU_CURRENCIES.includes(input?.currency as InvoiceCurrency)
    ? (input!.currency as InvoiceCurrency)
    : "AED";
  const theme = MENU_THEMES.some((t) => t.id === input?.theme)
    ? (input!.theme as InvoiceThemeId)
    : "classic";
  const items = (Array.isArray(input?.items) ? input!.items : [])
    .slice(0, MAX_INVOICE_ITEMS)
    .map((item) => ({
      description: clean(item?.description, 120),
      qty: clean(item?.qty, 12) || "1",
      rate: clean(item?.rate, 20),
    }))
    .filter((item) => item.description);
  const logoUrl = clean(input?.logoUrl, 400);
  return {
    businessName: clean(input?.businessName, 80),
    ...(logoUrl ? { logoUrl } : {}),
    ...(clean(input?.businessPhone, 24) ? { businessPhone: clean(input?.businessPhone, 24) } : {}),
    ...(cleanMultiline(input?.address, 200)
      ? { address: cleanMultiline(input?.address, 200) }
      : {}),
    ...(clean(input?.customerName, 80) ? { customerName: clean(input?.customerName, 80) } : {}),
    ...(clean(input?.customerPhone, 24) ? { customerPhone: clean(input?.customerPhone, 24) } : {}),
    country: ORDER_COUNTRIES.some((c) => c.code === input?.country)
      ? (input!.country as OrderCountryCode)
      : "971",
    number: clean(input?.number, 30) || "INV-001",
    date: dateOr(input?.date) || todayIso(),
    ...(dateOr(input?.dueDate) ? { dueDate: dateOr(input?.dueDate) } : {}),
    items,
    discountType: input?.discountType === "percent" ? "percent" : "amount",
    discountValue: clean(input?.discountValue, 20),
    vatPercent: clean(input?.vatPercent, 8),
    delivery: clean(input?.delivery, 20),
    paid: clean(input?.paid, 20),
    ...(cleanMultiline(input?.notes, 500) ? { notes: cleanMultiline(input?.notes, 500) } : {}),
    currency,
    theme,
  };
}

/** Publishable/downloadable invoice needs a business name, one item, valid
 * amounts (no garbage/blank qty or rate, no >100% discount/VAT) and a due
 * date that is not before the invoice date. A rate of "0" (free item) is OK. */
export function invoiceProblems(
  invoice: Invoice,
): ("businessName" | "items" | "amounts" | "dates")[] {
  const problems: ("businessName" | "items" | "amounts" | "dates")[] = [];
  if (invoice.businessName.length < 2) problems.push("businessName");
  if (invoice.items.length === 0) problems.push("items");
  const optionalBad = (v: string) => v.trim() !== "" && parsePrice(v) === null;
  const amountsBad =
    invoice.items.some((item) => {
      const qty = parsePrice(item.qty);
      return qty === null || qty <= 0 || parsePrice(item.rate) === null;
    }) ||
    optionalBad(invoice.discountValue) ||
    optionalBad(invoice.vatPercent) ||
    optionalBad(invoice.delivery) ||
    optionalBad(invoice.paid) ||
    (invoice.discountType === "percent" && (parsePrice(invoice.discountValue) ?? 0) > 100) ||
    (parsePrice(invoice.vatPercent) ?? 0) > 100;
  if (amountsBad) problems.push("amounts");
  if (invoice.dueDate && invoice.dueDate < invoice.date) problems.push("dates");
  return problems;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const amount = (v: string | undefined) => parsePrice(v ?? "") ?? 0;

export type InvoiceTotals = {
  lines: number[];
  subtotal: number;
  discount: number;
  vat: number;
  delivery: number;
  total: number;
  paid: number;
  balance: number;
  /** Overpayment to hand back: max(paid entered - total, 0). `paid` stays capped at total. */
  changeDue: number;
};

/** Discount first, VAT on the discounted amount, delivery added last. */
export function invoiceTotals(invoice: Invoice): InvoiceTotals {
  const lines = invoice.items.map((item) => round2(amount(item.qty) * amount(item.rate)));
  const subtotal = round2(lines.reduce((sum, n) => sum + n, 0));
  const rawDiscount =
    invoice.discountType === "percent"
      ? (subtotal * Math.min(amount(invoice.discountValue), 100)) / 100
      : amount(invoice.discountValue);
  const discount = round2(Math.min(Math.max(rawDiscount, 0), subtotal));
  const vat = round2(((subtotal - discount) * Math.min(amount(invoice.vatPercent), 100)) / 100);
  const delivery = round2(amount(invoice.delivery));
  const total = round2(subtotal - discount + vat + delivery);
  const paidEntered = round2(Math.max(amount(invoice.paid), 0));
  const paid = round2(Math.min(paidEntered, total));
  return {
    lines,
    subtotal,
    discount,
    vat,
    delivery,
    total,
    paid,
    balance: round2(total - paid),
    changeDue: round2(Math.max(paidEntered - total, 0)),
  };
}

/** 1250 -> "AED 1,250.00" */
export function formatMoney(value: number, currency: InvoiceCurrency): string {
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const qtyText = (qty: string) => {
  const n = amount(qty);
  return Number.isInteger(n) ? String(n) : String(round2(n));
};

/** wa.me link to the customer with an invoice summary, or null. The PNG
 * itself cannot ride a wa.me link — the UI tells the user to attach it. */
export function invoiceWhatsappLink(invoice: Invoice, pageLink?: string | null): string | null {
  const phone = normalizePhone(invoice.country, invoice.customerPhone);
  if (!phone) return null;
  const totals = invoiceTotals(invoice);
  const lines = [
    `Assalam o alaikum${invoice.customerName ? ` ${invoice.customerName}` : ""}!`,
    `${invoice.businessName || "Hamari dukaan"} ki taraf se invoice ${invoice.number} bhej raha hun.`,
    `Total: ${formatMoney(totals.total, invoice.currency)}`,
  ];
  if (totals.paid > 0 || totals.changeDue > 0)
    lines.push(`Paid: ${formatMoney(totals.paid + totals.changeDue, invoice.currency)}`);
  if (totals.changeDue > 0)
    lines.push(`Change due: ${formatMoney(totals.changeDue, invoice.currency)}`);
  else if (totals.balance > 0 && totals.paid > 0)
    lines.push(`Balance: ${formatMoney(totals.balance, invoice.currency)}`);
  if (invoice.dueDate) lines.push(`Due date: ${invoice.dueDate}`);
  if (pageLink) lines.push(`Invoice yahan dekhein: ${pageLink}`);
  lines.push("Shukriya!");
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`;
}

/** Standalone, script-free invoice page (safe under the /s/ CSP sandbox,
 * printable to PDF from the browser). */
export function renderInvoiceHtml(raw: InvoiceInput): string {
  const invoice = normalizeInvoice(raw);
  const theme = MENU_THEMES.find((t) => t.id === invoice.theme) ?? MENU_THEMES[0];
  const totals = invoiceTotals(invoice);
  const money = (n: number) => escapeHtml(formatMoney(n, invoice.currency));
  const business = escapeHtml(invoice.businessName || "Business");
  const logo =
    invoice.logoUrl && /^https:\/\/[\w.-]+(?::\d+)?\/[\w\-./%~]*$/.test(invoice.logoUrl)
      ? `<img class="logo" src="${escapeHtml(invoice.logoUrl)}" alt="${business} logo">`
      : "";
  const rows = invoice.items
    .map(
      (item, i) => `<tr>
        <td>${escapeHtml(item.description)}</td>
        <td class="num">${escapeHtml(qtyText(item.qty))}</td>
        <td class="num">${money(amount(item.rate))}</td>
        <td class="num strong">${money(totals.lines[i] ?? 0)}</td>
      </tr>`,
    )
    .join("");
  const totalRow = (label: string, value: number, cls = "") =>
    `<tr class="${cls}"><td colspan="3">${escapeHtml(label)}</td><td class="num">${money(value)}</td></tr>`;
  const summary = [
    totalRow("Subtotal", totals.subtotal),
    totals.discount > 0
      ? totalRow(
          invoice.discountType === "percent"
            ? `Discount (${escapeHtml(invoice.discountValue)}%)`
            : "Discount",
          -totals.discount,
        )
      : "",
    totals.vat > 0 ? totalRow(`VAT (${escapeHtml(invoice.vatPercent)}%)`, totals.vat) : "",
    totals.delivery > 0 ? totalRow("Delivery", totals.delivery) : "",
    totalRow("Grand Total", totals.total, "grand"),
    totals.paid > 0 || totals.changeDue > 0 ? totalRow("Paid", totals.paid + totals.changeDue) : "",
    totals.changeDue > 0
      ? totalRow("Change Due", totals.changeDue, "balance")
      : totals.paid > 0
        ? totalRow("Balance Due", totals.balance, "balance")
        : "",
  ].join("");
  const contact = [
    invoice.businessPhone ? `<p>${escapeHtml(invoice.businessPhone)}</p>` : "",
    invoice.address ? `<p>${escapeHtml(invoice.address).replaceAll("\n", "<br>")}</p>` : "",
  ].join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${business} — Invoice ${escapeHtml(invoice.number)}</title>
<meta name="description" content="${business} invoice ${escapeHtml(invoice.number)} — total ${money(totals.total)}.">
<style>
  *{box-sizing:border-box} body{margin:0;background:${theme.bg};color:${theme.text};font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:18px 12px 30px}
  .sheet{max-width:680px;margin:0 auto;background:${theme.surface};border-radius:20px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.10)}
  header{background:${theme.header};color:${theme.headerText};padding:26px 28px;display:flex;gap:16px;align-items:center}
  .logo{width:64px;height:64px;object-fit:cover;border-radius:14px;background:#fff;flex-shrink:0}
  h1{margin:0;font-size:25px;line-height:1.15} header p{margin:3px 0 0;opacity:.85;font-size:13.5px;white-space:pre-line}
  .meta{display:flex;flex-wrap:wrap;gap:8px 28px;padding:18px 28px 4px;font-size:14px}
  .meta b{color:${theme.accent}} .meta span{color:${theme.muted}}
  .billto{padding:10px 28px 0;font-size:14.5px} .billto h2{margin:0 0 2px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${theme.muted}}
  .billto p{margin:0;font-weight:600} .billto .phone{font-weight:400;color:${theme.muted}}
  table{width:calc(100% - 56px);margin:16px 28px 8px;border-collapse:collapse;font-size:14.5px}
  th{text-align:left;color:${theme.muted};font-size:12px;letter-spacing:.06em;text-transform:uppercase;padding:8px 6px;border-bottom:2px solid ${theme.accent}}
  td{padding:10px 6px;border-bottom:1px dashed ${theme.muted}55;vertical-align:top}
  .num{text-align:right;white-space:nowrap} th.num{text-align:right} .strong{font-weight:700}
  tfoot td{border-bottom:none;padding:6px;color:${theme.muted}} tfoot td.num{color:${theme.text};font-weight:600}
  tfoot .grand td{border-top:2px solid ${theme.accent};font-size:17px;font-weight:800;color:${theme.text};padding-top:12px}
  tfoot .grand td.num{color:${theme.accent}}
  tfoot .balance td{font-weight:800;color:${theme.text}}
  .notes{margin:14px 28px 4px;background:${theme.bg};border-radius:12px;padding:14px 16px;font-size:13.5px;line-height:1.55;white-space:pre-line}
  .notes h2{margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${theme.muted}}
  footer{text-align:center;color:${theme.muted};font-size:12.5px;padding:18px 16px 22px}
  footer a{color:${theme.accent};text-decoration:none;font-weight:600}
  @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border-radius:0;max-width:none}footer{display:none}}
</style>
</head>
<body>
<div class="sheet">
<header>${logo}<div><h1>${business}</h1>${contact}</div></header>
<div class="meta">
  <div><span>Invoice</span> <b>${escapeHtml(invoice.number)}</b></div>
  <div><span>Date</span> <b>${escapeHtml(invoice.date)}</b></div>
  ${invoice.dueDate ? `<div><span>Due</span> <b>${escapeHtml(invoice.dueDate)}</b></div>` : ""}
</div>
${
  invoice.customerName || invoice.customerPhone
    ? `<div class="billto"><h2>Bill To</h2><p>${escapeHtml(invoice.customerName ?? "")}</p>${
        invoice.customerPhone ? `<p class="phone">${escapeHtml(invoice.customerPhone)}</p>` : ""
      }</div>`
    : ""
}
<table>
  <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
  <tbody>${rows || `<tr><td colspan="4">Items jald aa rahe hain.</td></tr>`}</tbody>
  <tfoot>${summary}</tfoot>
</table>
${invoice.notes ? `<div class="notes"><h2>Notes / Payment</h2>${escapeHtml(invoice.notes)}</div>` : ""}
<footer>Invoice banaya gaya <a href="https://noquitai.com" target="_blank" rel="noopener">NO QUIT AI</a> se</footer>
</div>
</body>
</html>`;
}
