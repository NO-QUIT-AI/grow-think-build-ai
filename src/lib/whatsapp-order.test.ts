import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeOrder,
  normalizePhone,
  orderLink,
  orderProblems,
  parsePrice,
  renderOrderHtml,
} from "./whatsapp-order";

test("normalizePhone handles international, 00, local 0 and bare numbers", () => {
  assert.equal(normalizePhone("971", "+971 50 123 4567"), "971501234567");
  assert.equal(normalizePhone("971", "00971 50 123 4567"), "971501234567");
  assert.equal(normalizePhone("971", "050 123 4567"), "971501234567");
  assert.equal(normalizePhone("971", "501234567"), "971501234567");
  assert.equal(normalizePhone("92", "0300 1234567"), "923001234567");
  assert.equal(normalizePhone("92", "+92 300 1234567"), "923001234567");
  assert.equal(normalizePhone("1", "(555) 123-4567"), "15551234567");
  assert.equal(normalizePhone("971", "123"), null);
  assert.equal(normalizePhone("971", ""), null);
  assert.equal(normalizePhone("999", "050 123 4567"), "971501234567"); // unknown country -> UAE
  assert.equal(normalizePhone("92", "+971501234567"), null); // explicit intl, wrong country
  assert.equal(normalizePhone("92", "00971501234567"), null);
  assert.equal(normalizePhone("971", "12345"), null); // implausibly short subscriber part
});

test("orderLink builds wa.me with encoded message and default fallback", () => {
  const link = orderLink("971", "050 123 4567", "Assalam o alaikum! Mujhe order karna hai:");
  assert.equal(
    link,
    "https://wa.me/971501234567?text=Assalam%20o%20alaikum!%20Mujhe%20order%20karna%20hai%3A",
  );
  assert.ok(orderLink("92", "03001234567", "")?.startsWith("https://wa.me/923001234567?text="));
  assert.equal(orderLink("971", "12", "hi"), null);
});

test("parsePrice accepts plain numbers only", () => {
  assert.equal(parsePrice("25"), 25);
  assert.equal(parsePrice("25.50"), 25.5);
  assert.equal(parsePrice("1,250"), 1250);
  assert.equal(parsePrice("AED 25"), null);
  assert.equal(parsePrice(""), null);
});

const sample = {
  name: "Al Noor Mart",
  country: "971" as const,
  phone: "050 123 4567",
  message: "Assalam o alaikum! Mujhe order karna hai:",
  currency: "AED" as const,
  theme: "fresh" as const,
  products: [
    { name: "Basmati Rice 5kg", price: "32" },
    { name: "  ", price: "10" },
    { name: "Fresh Milk 1L", price: "6.50", description: "Roz subah fresh" },
  ],
};

test("normalizeOrder drops blank products, normalizes phone, defaults", () => {
  const order = normalizeOrder({ name: " Shop ", phone: "0501234567", products: sample.products });
  assert.equal(order.name, "Shop");
  assert.equal(order.phone, "971501234567");
  assert.equal(order.country, "971");
  assert.equal(order.currency, "AED");
  assert.equal(order.products.length, 2);
  assert.deepEqual(orderProblems(order), []);
  assert.deepEqual(orderProblems(normalizeOrder({})), ["name", "phone", "products"]);
});

test("renderOrderHtml escapes user text and embeds safe cart data", () => {
  const html = renderOrderHtml({
    ...sample,
    name: `<script>alert(1)</script> Mart`,
    products: [{ name: `Rice </script><b>x</b>`, price: "32" }],
  });
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt; Mart"));
  assert.ok(!html.includes("Rice </script>"));
  assert.ok(html.includes("Rice \\u003c/script>")); // JSON-escaped in cart data
  assert.ok(html.includes("https://wa.me/971501234567?text=")); // no-JS fallback href
  assert.ok(html.includes("WhatsApp par Order Bhejo"));
  assert.ok(html.includes("AED 32"));
});
