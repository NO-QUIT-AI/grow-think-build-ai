// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { sanitizeProjectHtml } from "./project-html";

describe("sanitizeProjectHtml", () => {
  test("moves leaked CSS text into head style, not visible body text", () => {
    const html = sanitizeProjectHtml(
      `<html><head><title>Aura</title></head><body><header>AuraBistro</header>` +
        `.info{display:flex;flex-direction:column;gap:14px}.drawer{position:fixed;right:0;width:min(420px,100%)}.ci img{width:62px;height:62px;object-fit:cover}` +
        `<main><h1>Where every bite</h1></main></body></html>`,
    );
    expect(html).toContain("data-noquit-recovered-css");
    expect(html).toContain(".drawer{position:fixed");
    const body = html.split(/<body[^>]*>/i)[1];
    expect(body).not.toContain("display:flex");
    expect(body).toContain("Where every bite");
  });

  test("unescapes escaped style blocks", () => {
    const html = sanitizeProjectHtml(
      `<html><head></head><body>&lt;style&gt;.a{color:red}.b{color:blue}&lt;/style&gt;<p>Hi</p></body></html>`,
    );
    expect(html).toContain("<style>.a{color:red}");
    expect(html).not.toContain("&lt;style&gt;");
  });

  test("fixes desktop viewport and injects full-width guard once", () => {
    const once = sanitizeProjectHtml(
      `<html><head><meta name="viewport" content="width=980"></head><body><main style="width:50%">x</main></body></html>`,
    );
    expect(once).toContain('content="width=device-width, initial-scale=1"');
    expect(once).not.toContain("width=980");
    expect(once).toContain("noquit-responsive-guard");
    expect(once).toContain("main,section,header,footer");
    const twice = sanitizeProjectHtml(once);
    expect(twice.match(/noquit-responsive-guard/g)).toHaveLength(1);
  });

  test("wraps fragments and leaves normal text and scripts alone", () => {
    const html = sanitizeProjectHtml(
      `<h1>Menu {today}</h1><p>Price: 500; tax: included; note: fresh</p><script>const s=".a{color:red}.b{color:blue}";</script>`,
    );
    expect(html).toContain("<!doctype html>");
    expect(html).toContain('name="viewport"');
    expect(html).toContain("Menu {today}");
    expect(html).toContain('const s=".a{color:red}.b{color:blue}"');
    expect(html).not.toContain("data-noquit-recovered-css");
  });

  test("blank-body rescue: reveal guard, rescue script, idempotent", () => {
    const once = sanitizeProjectHtml(
      `<html><head><style>.page{display:none}.reveal{opacity:0}</style></head><body><header>AURA BISTRO</header><main><section class="page reveal"><h1>Menu</h1><p>Welcome to Aura Bistro, gourmet dining and quick delivery.</p></section></main></body></html>`,
    );
    expect(once).toContain(".reveal,.fade-in");
    expect(once).toContain("opacity:1!important");
    expect(once).toContain("noquit-visibility-rescue");
    const twice = sanitizeProjectHtml(once);
    expect(twice.match(/noquit-visibility-rescue/g)).toHaveLength(1);
    expect(twice.match(/noquit-responsive-guard/g)).toHaveLength(1);
  });

  test("storage shim first in head + scroll guard, idempotent", () => {
    const once = sanitizeProjectHtml(
      `<html><head><style>body{overscroll-behavior:contain}</style></head><body><main>Hisab</main><script>localStorage.setItem("a","1")</script></body></html>`,
    );
    expect(once).toContain("noquit-storage-shim");
    expect(once.indexOf("noquit-storage-shim")).toBeLessThan(once.indexOf('localStorage.setItem("a"'));
    expect(once).toContain("nqstore=");
    // Scroll trap: guard must clip, never overflow-x:hidden on html/body.
    expect(once).toContain("overflow-x:clip!important");
    expect(once).toContain("overscroll-behavior-y:auto!important");
    expect(once).not.toContain("overflow-x:hidden}");
    const twice = sanitizeProjectHtml(once);
    expect(twice.match(/noquit-storage-shim/g)).toHaveLength(1);
  });

  test("unclosed script JS is not eaten as leaked CSS; stray < kept", () => {
    const html = sanitizeProjectHtml(
      `<html><head></head><body><p>1 < 2 dishes</p><main>Hi</main><script>const items=[{name:"Burger",price:500},{name:"Pizza",price:900}];const s=items.map(i=>i.name).join(",");document.querySelector("main").textContent=s;`,
    );
    expect(html).toContain('name:"Burger"');
    expect(html).toContain("querySelector");
    expect(html).toContain("1 < 2 dishes");
    expect(html).not.toContain("data-noquit-recovered-css");
  });
});
