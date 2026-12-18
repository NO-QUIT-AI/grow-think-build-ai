import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatMoney,
  invoiceProblems,
  invoiceTotals,
  invoiceWhatsappLink,
  nextInvoiceNumber,
  normalizeInvoice,
  renderInvoiceHtml,
} from "./invoice";

const base = {
  businessName: "Al Noor Mart",
  number: "INV-001",
  date: "2026-12-16",
  items: [
    { description: "Rice 5kg", qty: "2", rate: "25" },
    { description: "Oil 1L", qty: "1", rate: "12.50" },
  ],
};

test("totals: discount amount, VAT on discounted, delivery, paid, balance", () => {
  const invoice = normalizeInvoice({
    ...base,
    discountType: "amount",
    discountValue: "2.50",
    vatPercent: "5",
    delivery: "10",
    paid: "50",
  });
  const t = invoiceTotals(invoice);
  assert.deepEqual(t.lines, [50, 12.5]);
  assert.equal(t.subtotal, 62.5);
  assert.equal(t.discount, 2.5);
  assert.equal(t.vat, 3); // 5% of 60
  assert.equal(t.delivery, 10);
  assert.equal(t.total, 73);
  assert.equal(t.paid, 50);
  assert.equal(t.balance, 23);
});

test("totals: percent discount capped at subtotal, paid capped at total", () => {
  const invoice = normalizeInvoice({
    ...base,
    discountType: "percent",
    discountValue: "150",
    paid: "9999",
  });
  const t = invoiceTotals(invoice);
  assert.equal(t.discount, 62.5);
  assert.equal(t.total, 0);
  assert.equal(t.paid, 0);
  assert.equal(t.balance, 0);
});

test("totals: blank/garbage numbers count as zero, qty defaults to 1", () => {
  const invoice = normalizeInvoice({
    businessName: "Shop",
    items: [{ description: "Thing", qty: "", rate: "abc" }],
    discountValue: "xyz",
    vatPercent: "",
    delivery: "",
    paid: "",
  });
  assert.equal(invoice.items[0]?.qty, "1");
  assert.equal(invoiceTotals(invoice).total, 0);
});

test("formatMoney and nextInvoiceNumber", () => {
  assert.equal(formatMoney(1250, "AED"), "AED 1,250.00");
  assert.equal(formatMoney(12.5, "PKR"), "PKR 12.50");
  assert.equal(nextInvoiceNumber(undefined), "INV-001");
  assert.equal(nextInvoiceNumber("INV-001"), "INV-002");
  assert.equal(nextInvoiceNumber("INV-099"), "INV-100");
  assert.equal(nextInvoiceNumber("BILL"), "BILL-002");
});

test("normalize + problems: defaults, item filtering, date fallback", () => {
  const empty = normalizeInvoice(null);
  assert.equal(empty.currency, "AED");
  assert.equal(empty.number, "INV-001");
  assert.match(empty.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(invoiceProblems(empty), ["businessName", "items"]);
  const ok = normalizeInvoice({
    ...base,
    items: [...base.items, { description: "  ", qty: "1", rate: "5" }],
  });
  assert.equal(ok.items.length, 2);
  assert.deepEqual(invoiceProblems(ok), []);
});

test("problems: garbage rate/qty, >100% and due-before-date flagged; free rate ok", () => {
  const garbage = normalizeInvoice({
    businessName: "Shop",
    items: [{ description: "Thing", qty: "1", rate: "abc" }],
  });
  assert.deepEqual(invoiceProblems(garbage), ["amounts"]);
  const badQty = normalizeInvoice({
    businessName: "Shop",
    items: [{ description: "Thing", qty: "0", rate: "5" }],
  });
  assert.deepEqual(invoiceProblems(badQty), ["amounts"]);
  const free = normalizeInvoice({
    businessName: "Shop",
    items: [{ description: "Gift", qty: "1", rate: "0" }],
  });
  assert.deepEqual(invoiceProblems(free), []);
  const overPercent = normalizeInvoice({
    ...base,
    discountType: "percent",
    discountValue: "150",
  });
  assert.deepEqual(invoiceProblems(overPercent), ["amounts"]);
  const earlyDue = normalizeInvoice({ ...base, dueDate: "2026-12-01" });
  assert.deepEqual(invoiceProblems(earlyDue), ["dates"]);
  // Impossible dates are dropped, unknown country falls back to UAE.
  const impossible = normalizeInvoice({
    ...base,
    date: "2026-02-31",
    dueDate: "2026-02-31",
    country: "999" as never,
  });
  assert.notEqual(impossible.date, "2026-02-31");
  assert.equal(impossible.dueDate, undefined);
  assert.equal(impossible.country, "971");
});

test("whatsapp link carries total, balance and page link; bad number -> null", () => {
  const invoice = normalizeInvoice({
    ...base,
    customerName: "Ahmed",
    customerPhone: "050 123 4567",
    country: "971",
    paid: "12.50",
  });
  const link = invoiceWhatsappLink(invoice, "https://noquitai.com/s/abc");
  assert.ok(link?.startsWith("https://wa.me/971501234567?text="));
  const text = decodeURIComponent(link!.split("text=")[1]!);
  assert.match(text, /invoice INV-001/);
  assert.match(text, /Total: AED 62\.50/);
  assert.match(text, /Balance: AED 50\.00/);
  assert.match(text, /https:\/\/noquitai\.com\/s\/abc/);
  assert.equal(invoiceWhatsappLink(normalizeInvoice({ ...base, customerPhone: "12" })), null);
});

test("rendered HTML escapes user text, shows totals, no script", () => {
  const html = renderInvoiceHtml({
    ...base,
    businessName: `<script>alert(1)</script> Mart`,
    customerName: `Ahmed "Bhai" <b>`,
    notes: "Cash on delivery\nIBAN: AE00 <123>",
    vatPercent: "5",
    logoUrl: "javascript:alert(1)",
  });
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("Ahmed &quot;Bhai&quot; &lt;b&gt;"));
  assert.ok(!html.includes("javascript:"));
  assert.ok(html.includes("Grand Total"));
  assert.ok(html.includes("AED 65.63")); // 62.50 + 5% VAT (3.13)
  assert.ok(html.includes("Cash on delivery"));
});

test("changeDue: overpayment is change to return, exact/underpayment is zero", () => {
  const over = invoiceTotals(normalizeInvoice({ ...base, paid: "100" }));
  assert.equal(over.total, 62.5);
  assert.equal(over.paid, 62.5); // capped at total
  assert.equal(over.balance, 0);
  assert.equal(over.changeDue, 37.5);
  assert.equal(invoiceTotals(normalizeInvoice({ ...base, paid: "62.50" })).changeDue, 0);
  const under = invoiceTotals(normalizeInvoice({ ...base, paid: "10" }));
  assert.equal(under.changeDue, 0);
  assert.equal(under.balance, 52.5);
  // Fully discounted invoice, cash handed over: all of it is change.
  const free = invoiceTotals(
    normalizeInvoice({ ...base, discountType: "percent", discountValue: "100", paid: "20" }),
  );
  assert.equal(free.total, 0);
  assert.equal(free.changeDue, 20);
});

test("changeDue shows in HTML and WhatsApp message instead of balance", () => {
  const invoice = normalizeInvoice({ ...base, customerPhone: "050 123 4567", paid: "100" });
  const html = renderInvoiceHtml(invoice);
  assert.ok(html.includes("Change Due"));
  assert.ok(html.includes("AED 37.50"));
  assert.ok(html.includes("AED 100.00")); // Paid shows cash received, not capped
  assert.ok(!html.includes("Balance Due"));
  const text = decodeURIComponent(invoiceWhatsappLink(invoice)!.split("text=")[1]!);
  assert.match(text, /Paid: AED 100\.00/);
  assert.match(text, /Change due: AED 37\.50/);
  assert.ok(!text.includes("Balance:"));
});
