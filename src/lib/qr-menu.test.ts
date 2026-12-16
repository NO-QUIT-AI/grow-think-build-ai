import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPrice, menuProblems, normalizeMenu, renderMenuHtml, whatsappLink } from "./qr-menu";

const sample = {
  name: "Bella Roma",
  currency: "AED" as const,
  theme: "classic" as const,
  whatsapp: "+971 50 123 4567",
  categories: [
    {
      name: "Pizza",
      items: [
        { name: "Chicken Tikka Pizza", price: "35", description: "Spicy chicken, mozzarella" },
        { name: "  ", price: "10" },
      ],
    },
    { name: "Empty", items: [] },
  ],
};

test("normalizeMenu drops blank items and empty categories, defaults currency/theme", () => {
  const menu = normalizeMenu({ name: "  Cafe  ", categories: sample.categories });
  assert.equal(menu.name, "Cafe");
  assert.equal(menu.currency, "AED");
  assert.equal(menu.theme, "classic");
  assert.equal(menu.categories.length, 1);
  assert.equal(menu.categories[0]?.items.length, 1);
});

test("menuProblems requires a name and at least one item", () => {
  assert.deepEqual(menuProblems(normalizeMenu({})), ["name", "items"]);
  assert.deepEqual(menuProblems(normalizeMenu(sample)), []);
});

test("formatPrice prefixes plain numbers, leaves typed prices alone", () => {
  assert.equal(formatPrice("35", "AED"), "AED 35");
  assert.equal(formatPrice("1,250", "PKR"), "PKR 1,250");
  assert.equal(formatPrice("Rs 500", "PKR"), "Rs 500");
  assert.equal(formatPrice("", "AED"), "");
});

test("whatsappLink builds wa.me only for plausible numbers", () => {
  assert.match(
    whatsappLink("+971 50 123 4567", "Bella Roma") ?? "",
    /^https:\/\/wa\.me\/971501234567\?text=/,
  );
  assert.equal(whatsappLink("123", "Bella Roma"), null);
  assert.equal(whatsappLink(undefined, "Bella Roma"), null);
});

test("renderMenuHtml escapes user text and carries items, prices, order button", () => {
  const html = renderMenuHtml({ ...sample, name: "<script>alert(1)</script> Cafe" });
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Chicken Tikka Pizza/);
  assert.match(html, /AED 35/);
  assert.match(html, /WhatsApp par Order Karo/);
  assert.match(html, /https:\/\/wa\.me\/971501234567/);
  assert.equal(/<script/i.test(html), false);
});

test("renderMenuHtml only embeds https logo urls", () => {
  const good = renderMenuHtml({ ...sample, logoUrl: "https://cdn.example.com/images/u/logo.jpg" });
  assert.match(good, /<img class="logo" src="https:\/\/cdn\.example\.com\/images\/u\/logo\.jpg"/);
  const bad = renderMenuHtml({ ...sample, logoUrl: "javascript:alert(1)" });
  assert.equal(bad.includes("javascript:"), false);
});
