// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { classifySiteType, detectSections, fillSkeleton, personalTraces, pickMatch, shiftColors, toSkeleton } from "./website-library";

const SHOP = `<!doctype html><html><head><title>Imran Traders - Hardware Shop</title><meta name="description" content="Imran Traders Lahore 0300-1234567">
<style>body{background:#ffffff;color:#111}.hero{background:#dc2626 url(https://x.com/imran.jpg)}.btn{background:#dc2626;border-radius:4px}</style></head>
<body><header><a href="#home">Imran Traders</a><nav><a href="#products">Products</a><a href="#contact">Contact</a></nav></header>
<section id="home" class="hero"><h1>Imran Traders</h1><p>Best hardware shop in Lahore since 1990, run by Imran Ahmad.</p><a class="btn" href="https://wa.me/923001234567">Order now</a></section>
<section id="products"><h2>Our Products</h2><div class="card"><img src="https://x.com/photo1.jpg" alt="Imran at shop"><h3>Hammer</h3><span class="price">Rs. 450</span></div></section>
<section id="contact"><h2>Contact</h2><p>Shop 12, Main Bazaar, Lahore</p><a href="tel:+923001234567">0300-1234567</a><a href="mailto:imran@traders.pk">imran@traders.pk</a></section>
<script>document.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{}));</script></body></html>`;

describe("website library", () => {
  test("classifies type and sections", () => {
    expect(classifySiteType("Imran Traders: hardware shop website", SHOP)).toBe("shop");
    expect(classifySiteType("Snake game")).toBe("other");
    expect(detectSections(SHOP)).toEqual(expect.arrayContaining(["products", "contact"]));
    expect(detectSections('<div class="mobile-menu"></div>')).not.toContain("menu");
  });
  test("skeleton keeps structure and drops every personal detail", () => {
    const s = toSkeleton(SHOP, "Imran Traders");
    expect(s.reusable).toBe(true);
    for (const gone of ["Imran", "0300-1234567", "923001234567", "traders.pk", "Lahore", "Bazaar", "450", "photo1.jpg", "imran.jpg", "Hammer"]) expect(s.skeleton).not.toContain(gone);
    expect(s.skeleton.startsWith("<!doctype html><html>")).toBe(true);
    for (const kept of ['id="products"', 'class="hero"', "Order now", "Products", "#dc2626"]) expect(s.skeleton).toContain(kept);
    expect(personalTraces(s.skeleton)).toEqual([]);
  });
  test("a new draft carries only the new owner's details, with shifted colours", () => {
    const s = toSkeleton(SHOP, "Imran Traders");
    const html = fillSkeleton(s.skeleton, s.slots, { name: "Ali Hardware", phone: "0311-7654321", email: "ali@hardware.pk", texts: Object.fromEntries(s.slots.map(x => [String(x.id), "New text"])) });
    expect(html).toContain("Ali Hardware");
    expect(html).toContain("tel:0311-7654321");
    expect(html).toContain("wa.me/03117654321");
    expect(html).toContain("mailto:ali@hardware.pk");
    expect(html).not.toContain("#dc2626");
    for (const gone of ["Imran", "923001234567", "traders.pk", "Lahore", "450"]) expect(html).not.toContain(gone);
    expect(html).not.toMatch(/\{\{[A-Z_0-9]+\}\}/);
  });
  test("pages with code that could send data out are never reused", () => {
    expect(toSkeleton(SHOP.replace("</body>", "<script>fetch('/x')</script></body>"), "Imran Traders").reusable).toBe(false);
    expect(toSkeleton(SHOP.replace("</body>", '<script src="https://evil.example/a.js"></script></body>'), "Imran Traders").reusable).toBe(false);
    expect(toSkeleton(SHOP.replace("</body>", "<script>const about='Owned by Imran Ahmad of Lahore city';</script></body>"), "Imran Traders").reusable).toBe(false);
  });
  test("new text cannot inject markup", () => {
    const s = toSkeleton(SHOP, "Imran Traders");
    expect(fillSkeleton(s.skeleton, s.slots, { name: "<script>x</script>", texts: { "1": "<img onerror=1>" } })).not.toMatch(/<script>x|<img onerror/);
  });
  test("colour shift leaves greys and selectors alone", () => {
    expect(shiftColors("#abc{color:#dc2626;background:#ffffff}", 120)).toMatch(/^#abc\{color:#(?!dc2626)[0-9a-f]{6};background:#ffffff\}$/);
  });
  test("match needs the same type and most of the wanted sections", () => {
    const rows = [{ id: "a", site_type: "shop", sections: ["products", "contact"], times_used: 3 }, { id: "b", site_type: "salon", sections: ["booking"], times_used: 0 }];
    expect(pickMatch(rows, "shop", ["products", "contact", "gallery"])?.id).toBe("a");
    expect(pickMatch(rows, "shop", ["menu", "booking", "gallery"])).toBeNull();
    expect(pickMatch(rows, "restaurant", [])).toBeNull();
    expect(pickMatch(rows, "other", [])).toBeNull();
  });
});
