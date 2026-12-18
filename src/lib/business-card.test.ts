import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildVCard,
  cardProblems,
  cardQrTarget,
  cardShareLink,
  cardWhatsappLink,
  displayPhone,
  normalizeCard,
  normalizeHandle,
  normalizeWebsite,
  renderCardPreviewHtml,
  renderDigitalCardHtml,
  vcardDataUri,
} from "./business-card";

const base = {
  name: "Imran Jamil",
  title: "Plumber",
  country: "971" as const,
  phone: "050 123 4567",
};

test("normalize: phone, handles, website, email, design fallback", () => {
  const card = normalizeCard({
    ...base,
    email: "  Imran@Example.COM ",
    website: "alnoormart.com/shop",
    instagram: "https://instagram.com/@noquitai?x=1",
    tiktok: "@no_quit_ai",
    design: "nope" as never,
  });
  assert.equal(card.phone, "971501234567");
  assert.equal(card.email, "imran@example.com");
  assert.equal(card.website, "https://alnoormart.com/shop");
  assert.equal(card.instagram, "noquitai");
  assert.equal(card.tiktok, "no_quit_ai");
  assert.equal(card.design, "classic-left");
  assert.deepEqual(cardProblems(card), []);
  assert.equal(displayPhone(card), "+971 501 234 567");
});

test("normalize: junk website/email dropped, problems flagged", () => {
  assert.equal(normalizeWebsite("not a site"), "");
  assert.equal(normalizeWebsite("localhost"), "");
  assert.equal(normalizeHandle("@@bad handle!"), "bad");
  const card = normalizeCard({ name: "A", phone: "12", email: "nope" });
  assert.equal(card.email, undefined);
  assert.deepEqual(cardProblems(card), ["name", "phone"]);
});

test("normalize: unknown country falls back to UAE", () => {
  const card = normalizeCard({ name: "Shop", country: "999" as never, phone: "050 123 4567" });
  assert.equal(card.country, "971");
  assert.equal(card.phone, "971501234567");
  assert.equal(displayPhone(card), "+971 501 234 567");
});

test("links: wa.me chat, QR target prefers WhatsApp, share link", () => {
  const card = normalizeCard({ ...base, website: "example.com" });
  assert.match(cardWhatsappLink(card)!, /^https:\/\/wa\.me\/971501234567\?text=/);
  assert.equal(cardQrTarget(card), cardWhatsappLink(card));
  const noPhone = normalizeCard({ name: "Shop", website: "example.com" });
  assert.equal(cardWhatsappLink(noPhone), null);
  assert.equal(cardQrTarget(noPhone), "https://example.com");
  const share = cardShareLink(card, "https://noquitai.com/s/abc");
  assert.match(share, /^https:\/\/wa\.me\/\?text=/);
  assert.ok(decodeURIComponent(share).includes("https://noquitai.com/s/abc"));
  assert.ok(decodeURIComponent(share).includes("+971 501 234 567"));
});

test("vCard: fields, escaping, data URI", () => {
  const card = normalizeCard({
    ...base,
    name: "Imran; Jamil, Jr",
    email: "a@b.com",
    address: "Shop 4, Deira\nDubai",
    website: "example.com",
    instagram: "noquitai",
    tagline: "24h service",
  });
  const vcard = buildVCard(card);
  assert.ok(vcard.startsWith("BEGIN:VCARD\r\nVERSION:3.0"));
  assert.ok(vcard.includes("FN:Imran\\; Jamil\\, Jr"));
  assert.ok(vcard.includes("TITLE:Plumber"));
  assert.ok(vcard.includes("TEL;TYPE=CELL:+971501234567"));
  assert.ok(vcard.includes("EMAIL:a@b.com"));
  assert.ok(vcard.includes("ADR:;;Shop 4\\, Deira\\, Dubai;;;;"));
  assert.ok(vcard.includes("URL:https://example.com"));
  assert.ok(vcard.includes("NOTE:24h service | Instagram: @noquitai"));
  assert.ok(vcard.endsWith("END:VCARD"));
  assert.ok(vcardDataUri(card).startsWith("data:text/vcard;charset=utf-8,"));
});

test("digital HTML: buttons, vCard download, escaping, no script", () => {
  const card = normalizeCard({
    ...base,
    name: "<script>alert(1)</script>",
    instagram: "noquitai",
    tiktok: "no_quit_ai",
    address: "Deira, Dubai",
  });
  const html = renderDigitalCardHtml(card);
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes('href="tel:+971501234567"'));
  assert.ok(html.includes("https://wa.me/971501234567"));
  assert.ok(html.includes("data:text/vcard"));
  assert.ok(html.includes('.vcf"'));
  assert.ok(html.includes("https://instagram.com/noquitai"));
  assert.ok(html.includes("https://tiktok.com/@no_quit_ai"));
  assert.ok(!/<script[\s>]/.test(html));
});

test("preview HTML: front+back, QR img when given, all designs render", () => {
  for (const design of [
    "classic-left",
    "fresh-split",
    "royal-band",
    "night-dark",
    "rose-center",
    "minimal",
  ] as const) {
    const html = renderCardPreviewHtml(
      { ...base, design, tagline: "Best service" },
      "data:image/png;base64,AAA",
    );
    assert.ok(html.includes("Imran Jamil"), design);
    assert.ok(html.includes("Scan karo"), design);
    assert.ok(html.includes("data:image/png;base64,AAA"), design);
  }
  const noQr = renderCardPreviewHtml(base);
  assert.ok(noQr.includes("qrbox"));
});
