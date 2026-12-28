import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSiteManifest, extractSiteTitle, injectSitePwa, siteIconSvg } from "@/lib/site-pwa";

const html = "<html><head><title>Ali &amp; Sons Dukaan</title></head><body><h1>Shop</h1></body></html>";

describe("site-pwa", () => {
  it("extracts and unescapes title, falls back to slug", () => {
    assert.equal(extractSiteTitle(html, "x"), "Ali & Sons Dukaan");
    assert.equal(extractSiteTitle("<body>no title</body>", "my-shop"), "my-shop");
  });
  it("manifest points at the generated site with icons", () => {
    const m = buildSiteManifest("My-Shop", "Ali Dukaan");
    assert.equal(m.start_url, "/s/my-shop");
    assert.equal(m.display, "standalone");
    assert.equal(m.icons.length, 2);
    assert.ok(m.icons[0].src.includes("?icon=192"));
  });
  it("icon svg uses first letter, safe fallback", () => {
    assert.ok(siteIconSvg("Ali").includes(">A<"));
    assert.ok(siteIconSvg("!!!").includes(">N<"));
  });
  it("injects manifest/meta/install pill once (idempotent)", () => {
    const once = injectSitePwa(html, "my-shop");
    assert.ok(once.includes('rel="manifest" href="/s/my-shop?manifest=1"'));
    assert.ok(once.includes("apple-mobile-web-app-capable"));
    assert.ok(once.includes("Install app"));
    assert.equal(injectSitePwa(once, "my-shop"), once);
  });
  it("escapes title in meta and rejects empty slug", () => {
    const out = injectSitePwa('<head><title>A "B" <C></title></head><body></body>', "s1");
    assert.ok(!out.includes('content="A "B"'));
    assert.equal(injectSitePwa(html, "!!!"), html);
  });
});
