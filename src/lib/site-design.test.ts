// @ts-nocheck
import { expect, test } from "bun:test";
import { contrast, defaultDesign, normalizeDesign, renderSite, samplePhoto, varyDesign } from "./site-design";
import { personalTraces, toSkeleton, detectSections } from "./website-library";

const content = {
  name: "Ali Mobile Shop", siteType: "shop", tagline: "Best phones in town", about: "We sell phones.", phone: "0300-1234567", whatsapp: "", address: "Shop 4, Saddar, Karachi",
  heroPhoto: samplePhoto("#16a34a"), points: ["a", "b", "c"],
  items: [{ name: "Phone X", price: "Rs. 45,000", photo: "https://cdn.example/images/u/1.jpg" }, { name: "Charger", price: "", photo: samplePhoto("#16a34a", 1) }],
};

test("a design read from a picture keeps only layout options and colours", () => {
  const d = normalizeDesign({ colors: { bg: "#101010", accent: "#FF0", text: "call 0300-1234567" }, hero: "cover", columns: 4, buttonShape: "PILL", header: "Imran Traders", sections: ["contact", "items", "<script>", "items"], phone: "0300-1234567", name: "Imran" });
  expect(d.hero).toBe("cover"); expect(d.columns).toBe(4); expect(d.buttonShape).toBe("pill"); expect(d.header).toBe("left");
  expect(d.colors.accent).toBe("#ffff00");
  expect(JSON.stringify(d)).not.toMatch(/Imran|0300|script/);
  expect(d.sections).toEqual(["contact", "items"]);
});

test("unreadable colours from a misread design are corrected", () => {
  const d = normalizeDesign({ colors: { bg: "#ffffff", text: "#fefefe", surface: "#000000", accent: "#ffffff" } });
  expect(contrast(d.colors.text, d.colors.bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(d.colors.text, d.colors.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(d.colors.accent, d.colors.bg)).toBeGreaterThan(1.3);
});

test("the page shows the owner's own items, prices and photos, and escapes what they typed", () => {
  const html = renderSite(defaultDesign("shop", "#16a34a"), { ...content, name: "Ali <b>Shop</b>" });
  expect(html).toContain("Ali &lt;b&gt;Shop&lt;/b&gt;"); expect(html).not.toContain("<b>Shop");
  expect(html).toContain("Phone X"); expect(html).toContain("Rs. 45,000"); expect(html).toContain("https://cdn.example/images/u/1.jpg");
  expect(html).toContain("https://wa.me/03001234567"); expect(html).not.toMatch(/<script/i);
  expect((html.match(/class="price"/g) ?? []).length).toBe(1); // no price typed, no price shown
});

test("the library copy of a made website holds no name, phone, address, price or photo", () => {
  const made = toSkeleton(renderSite(defaultDesign("shop", "#16a34a"), content), content.name);
  expect(made.reusable).toBe(true);
  expect(made.skeleton).not.toMatch(/Ali Mobile|0300-|03001234567|1234567|Saddar|Karachi|45,000|cdn\.example|Phone X/);
  expect(personalTraces(made.skeleton)).toEqual([]);
  expect(detectSections(renderSite(defaultDesign("shop"), content))).toEqual(expect.arrayContaining(["products", "about", "contact"]));
});

test("a reused design takes the new colour and a different button and card style", () => {
  const base = defaultDesign("restaurant", "#dc2626");
  const next = varyDesign(base, "Karachi Biryani", "#0891b2");
  expect(next.colors.accent).toBe("#0891b2"); expect(next.buttonShape).not.toBe(base.buttonShape); expect(next.cardStyle).not.toBe(base.cardStyle);
  expect(next.hero).toBe(base.hero); expect(next.columns).toBe(base.columns);
  expect(varyDesign(base, "Karachi Biryani").colors.accent).not.toBe(base.colors.accent);
});

test("header and banner colours from the design are used and stay readable", () => {
  const d = normalizeDesign({ colors: { bg: "#fff7ed", accent: "#f97316", header: "#7c2d12", hero: "#3b1d0f" }, hero: "centered" });
  const html = renderSite(d, content);
  expect(html).toContain(".top{background:#7c2d12;color:#ffffff");
  expect(html).toContain(".hero{background:#3b1d0f;color:#ffffff");
  expect(varyDesign(d, "Someone Else").colors.header).toBeNull();
});

test("a skipped photo is searched by the item itself before the kind of business", async () => {
  const { stockQueries } = await import("./site-maker.server");
  expect(stockQueries("Chicken Karahi", "restaurant").map(x => x.q)).toEqual(["karahi", "chicken karahi", "food"]);
  expect(stockQueries("Hammer", "shop").map(x => x.q)).toEqual(["hammer", "shop"]);
  expect(stockQueries("", "salon").map(x => x.q)).toEqual(["salon"]);
});

test("only the person's own uploaded photos are accepted on their page", async () => {
  const { ownPhoto } = await import("./site-maker.server");
  process.env["R2_PUBLIC_URL"] = "https://cdn.test";
  expect(ownPhoto("https://cdn.test/images/user-1/a.jpg", "user-1")).toBe("https://cdn.test/images/user-1/a.jpg");
  expect(ownPhoto("https://cdn.test/images/user-2/a.jpg", "user-1")).toBeNull();
  expect(ownPhoto("https://evil.example/images/user-1/a.jpg", "user-1")).toBeNull();
  expect(ownPhoto('https://cdn.test/images/user-1/a.jpg" onerror="x', "user-1")).toBeNull();
  expect(ownPhoto(undefined, "user-1")).toBeNull();
});
