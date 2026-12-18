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
  assert.equal(whatsappLink("0501234567", "Shop"), null); // local, no country code
  assert.ok(whatsappLink("00971501234567", "Shop")?.startsWith("https://wa.me/9715"));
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

test("normalizeMenu keeps item photos and a valid email, drops invalid email", () => {
  const menu = normalizeMenu({
    ...sample,
    email: "  Bella.Roma@Gmail.com ",
    categories: [
      {
        name: "Pizza",
        items: [
          {
            name: "Chicken Tikka Pizza",
            price: "35",
            photoUrl: "https://cdn.example.com/images/u1/pizza.jpg",
          },
          { name: "Fries", price: "12" },
        ],
      },
    ],
  });
  assert.equal(menu.email, "bella.roma@gmail.com");
  assert.equal(
    menu.categories[0]?.items[0]?.photoUrl,
    "https://cdn.example.com/images/u1/pizza.jpg",
  );
  assert.equal(menu.categories[0]?.items[1]?.photoUrl, undefined);
  assert.equal(normalizeMenu({ ...sample, email: "not-an-email" }).email, undefined);
  assert.equal(normalizeMenu({ ...sample, email: "a@b" }).email, undefined);
});

test("renderMenuHtml shows dish photo layout, phone and mailto contact", () => {
  const html = renderMenuHtml({
    ...sample,
    email: "bella.roma@gmail.com",
    categories: [
      {
        name: "Pizza",
        items: [
          {
            name: "Chicken Tikka Pizza",
            price: "35",
            description: "Spicy",
            photoUrl: "https://cdn.example.com/images/u1/pizza.jpg",
          },
          { name: "Fries", price: "12" },
        ],
      },
    ],
  });
  assert.match(
    html,
    /<li class="with-photo"><img class="dish" src="https:\/\/cdn\.example\.com\/images\/u1\/pizza\.jpg"/,
  );
  assert.match(html, /href="mailto:bella\.roma@gmail\.com"/);
  assert.match(html, /href="tel:\+971501234567"/);
  assert.match(html, /\+971 50 123 4567/);
  // item without photo keeps plain layout
  assert.match(html, /<li><div class="row"><span class="item">Fries<\/span>/);
});

test("renderMenuHtml rejects unsafe item photo urls and bad emails", () => {
  const html = renderMenuHtml({
    ...sample,
    email: 'x@y.com"><script>alert(1)</script>',
    categories: [
      {
        name: "Pizza",
        items: [
          { name: "Pizza", price: "35", photoUrl: "javascript:alert(1)" },
          { name: "Burger", price: "20", photoUrl: "http://cdn.example.com/b.jpg" },
        ],
      },
    ],
  });
  assert.equal(html.includes("javascript:"), false);
  assert.equal(html.includes("http://cdn.example.com"), false);
  assert.equal(html.includes("mailto:"), false);
  assert.equal(/<script/i.test(html), false);
  assert.equal(html.includes('class="dish" src'), false);
});

import { isMenuShop, SHOP_TYPES, shopDefaultCategories, shopTypeConfig } from "./qr-menu";

test("shop types cover every shop Imran named, with starter categories", () => {
  assert.deepEqual(
    SHOP_TYPES.map((t) => t.id),
    ["restaurant", "grocery", "cloth", "furniture", "cars", "electronics", "salon", "general"],
  );
  assert.deepEqual(
    shopDefaultCategories("grocery").map((c) => c.name),
    ["Atta / Rice", "Daal / Oil", "Drinks"],
  );
  assert.deepEqual(
    shopDefaultCategories("cloth").map((c) => c.name),
    ["Bedsheets", "Suits", "Shirts"],
  );
  assert.deepEqual(
    shopDefaultCategories("furniture").map((c) => c.name),
    ["Sofa", "Bed", "Table"],
  );
  assert.equal(shopDefaultCategories("restaurant")[0]?.itemCount, 2);
  assert.equal(shopTypeConfig("cars").itemExample, "Toyota Corolla 2021");
  assert.equal(shopTypeConfig("nope").id, "restaurant");
  assert.equal(isMenuShop("restaurant"), true);
  assert.equal(isMenuShop("grocery"), false);
  assert.equal(isMenuShop(undefined), true);
});

test("normalizeMenu defaults old data (no shopType) to restaurant, keeps valid types", () => {
  assert.equal(normalizeMenu(sample).shopType, "restaurant");
  assert.equal(normalizeMenu({ ...sample, shopType: "grocery" }).shopType, "grocery");
  // @ts-expect-error old/garbage blueprint values must not break normalize
  assert.equal(normalizeMenu({ ...sample, shopType: "spaceship" }).shopType, "restaurant");
  const unnamed = normalizeMenu({
    shopType: "cloth",
    name: "City Cloth",
    categories: [{ name: "", items: [{ name: "Bedsheet", price: "2500" }] }],
  });
  assert.equal(unnamed.categories[0]?.name, "Products");
});

test("renderMenuHtml says Catalog for shops, Menu for restaurants", () => {
  const grocery = renderMenuHtml({
    shopType: "grocery",
    name: "Al Noor Grocery",
    whatsapp: "+971 50 123 4567",
    categories: [
      {
        name: "Atta / Rice",
        items: [
          {
            name: "Basmati Rice 5kg",
            price: "32",
            photoUrl: "https://cdn.example.com/images/u1/rice.jpg",
          },
        ],
      },
    ],
  });
  assert.match(grocery, /<title>Al Noor Grocery — Catalog<\/title>/);
  assert.match(grocery, /🛒 Catalog/);
  assert.match(grocery, /Catalog banaya gaya/);
  assert.match(grocery, /Basmati Rice 5kg/);
  assert.match(grocery, /class="dish" src="https:\/\/cdn\.example\.com\/images\/u1\/rice\.jpg"/);
  assert.match(grocery, /WhatsApp par Order Karo/);
  assert.equal(grocery.includes("— Menu"), false);

  const restaurant = renderMenuHtml(sample);
  assert.match(restaurant, /<title>Bella Roma — Menu<\/title>/);
  assert.match(restaurant, /🍽️ Menu/);
  assert.match(restaurant, /Menu banaya gaya/);
});
