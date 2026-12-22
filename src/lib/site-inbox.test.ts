// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { injectSiteInbox, parseSiteEvent, summarizeAnalytics } from "./site-inbox";
describe("site inbox",()=>{
 test("parses form and drops secret fields",()=>{const e=parseSiteEvent({subdomain:"Ali-Shop",kind:"form",fields:{name:"Ali",phone:"123",password:"x"}});expect(e?.subdomain).toBe("ali-shop");expect(e?.fields).toEqual({name:"Ali",phone:"123"})});
 test("rejects bad slug/empty form",()=>{expect(parseSiteEvent({subdomain:"../x",kind:"pageview"})).toBeNull();expect(parseSiteEvent({subdomain:"ali-shop",kind:"form",fields:{}})).toBeNull()});
 test("injects once",()=>{const h=injectSiteInbox("<body>hi</body>","ali-shop");expect(h).toContain("data-nqai-site-inbox");expect(injectSiteInbox(h,"ali-shop")).toBe(h)});
 test("injected script skips login/tool forms and defers reset",()=>{const h=injectSiteInbox("<body>hi</body>","ali-shop");expect(h).toContain('input[type="password"]');expect(h).toContain("looksOrder");expect(h).toContain("setTimeout(function()")});
 test("summarizes",()=>{const now=new Date("2026-12-22T12:00:00Z");const s=summarizeAnalytics([{kind:"pageview",created_at:"2026-12-22T11:00:00Z"},{kind:"whatsapp_click",created_at:"2026-12-01T11:00:00Z"}],now);expect(s.viewsToday).toBe(1);expect(s.whatsapp30d).toBe(1)});
});

// --- Injected-script behaviour against a minimal fake DOM ---
// Reproduces how generated shop pages (Test Mega Shop) actually build
// checkout/contact: unnamed inputs, no-phone contact forms, and div
// checkout modals whose button never submits a form.
function el(tag, props = {}) {
  const e = { tagName: tag, id: "", className: "", textContent: "", value: "", type: "", name: "", placeholder: "", checked: false, parentElement: null, style: {}, _inputs: [], _buttons: [], _pw: null, ...props };
  e.querySelector = (sel) => (sel.includes("password") ? e._pw : null);
  e.querySelectorAll = (sel) => (sel.includes("button") ? e._buttons : e._inputs);
  e.appendChild = () => {};
  e.reset = () => { e._reset = true; };
  e.getAttribute = () => null;
  e.closest = (sel) => {
    const tags = sel.split(",").map((s) => s.trim().toUpperCase());
    let n = e;
    while (n) { if (tags.includes(n.tagName)) return n; n = n.parentElement; }
    return null;
  };
  return e;
}
function input(props) { return el("INPUT", { type: "text", ...props }); }
function container(tag, inputs, buttons, props = {}) {
  const c = el(tag, props);
  c._inputs = inputs; c._buttons = buttons;
  for (const i of [...inputs, ...buttons]) i.parentElement = c;
  if (inputs.some((i) => i.type === "password")) c._pw = inputs.find((i) => i.type === "password");
  return c;
}
function runScript() {
  const html = injectSiteInbox("<body>hi</body>", "completed-test-member-0b0d4fd6");
  const code = html.split("<script data-nqai-site-inbox>")[1].split("</script>")[0];
  const handlers = {}; const sent = [];
  const document = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    createElement: () => el("P"),
  };
  const fetch = (url, opts) => { sent.push(JSON.parse(opts.body)); return Promise.resolve(); };
  new Function("document", "location", "fetch", "setTimeout", code)(document, { pathname: "/s/x" }, fetch, (fn) => fn());
  const forms = () => sent.filter((s) => s.kind === "form");
  return { handlers, sent, forms };
}
function submitEvent(form) { return { target: form, prevented: false, preventDefault() { this.prevented = true; } }; }

describe("injected capture (Mega Shop shapes)", () => {
  test("contact form with unnamed inputs and Send button, no phone", () => {
    const { handlers, forms } = runScript();
    const form = container("FORM",
      [input({ placeholder: "Your name", value: "Ali" }), input({ type: "email", placeholder: "Your email", value: "a@b.com" }), el("TEXTAREA", { placeholder: "Your message", value: "Price?" })],
      [el("BUTTON", { type: "submit", textContent: "Send" })]);
    const ev = submitEvent(form); handlers.submit(ev);
    expect(ev.prevented).toBe(true);
    expect(forms()).toHaveLength(1);
    expect(forms()[0].fields).toEqual({ "Your name": "Ali", "Your email": "a@b.com", "Your message": "Price?" });
  });
  test("named contact form name+email+message, generic form, Send button", () => {
    const { handlers, forms } = runScript();
    const form = container("FORM",
      [input({ name: "name", value: "Ali" }), input({ name: "email", value: "a@b.com" }), el("TEXTAREA", { name: "message", value: "Hi" })],
      [el("BUTTON", { type: "submit", textContent: "Send" })]);
    handlers.submit(submitEvent(form));
    expect(forms()).toHaveLength(1);
  });
  test("div checkout modal: Place Order button, unnamed inputs, no form", () => {
    const { handlers, forms } = runScript();
    const btn = el("BUTTON", { type: "button", textContent: "Place Order" });
    container("DIV",
      [input({ placeholder: "Full name", value: "Ali" }), input({ placeholder: "Phone number", value: "0300" }), input({ placeholder: "Delivery address", value: "Street 1" }), input({ placeholder: "City", value: "Lahore" })],
      [btn]);
    handlers.click({ target: btn });
    expect(forms()).toHaveLength(1);
    expect(forms()[0].fields["Phone number"]).toBe("0300");
  });
  test("checkout form with type=button Confirm Order and id-only inputs", () => {
    const { handlers, forms } = runScript();
    const btn = el("BUTTON", { type: "button", textContent: "Confirm Order" });
    container("FORM",
      [input({ id: "checkoutName", value: "Ali" }), input({ id: "checkoutAddress", value: "Street 1" })],
      [btn]);
    handlers.click({ target: btn });
    expect(forms()).toHaveLength(1);
    expect(forms()[0].fields).toEqual({ checkoutName: "Ali", checkoutAddress: "Street 1" });
  });
  test("hisab tool, login, newsletter, search and signup forms untouched", () => {
    const { handlers, forms } = runScript();
    const cases = [
      container("FORM", [input({ name: "date", value: "2026-12-22" }), input({ name: "orders", value: "12" }), input({ name: "earnings", value: "180" }), input({ name: "fuel", value: "25" }), input({ name: "food", value: "15" }), input({ name: "note", value: "ok" })], [el("BUTTON", { type: "submit", textContent: "Add Entry" })]),
      container("FORM", [input({ name: "email", value: "a@b.com" }), input({ name: "password", type: "password", value: "x" })], [el("BUTTON", { type: "submit", textContent: "Login" })]),
      container("FORM", [input({ name: "email", value: "a@b.com" })], [el("BUTTON", { type: "submit", textContent: "Subscribe" })]),
      container("FORM", [input({ name: "q", placeholder: "Search products", value: "shoes" })], [el("BUTTON", { type: "submit", textContent: "Search" })]),
      container("FORM", [input({ name: "name", value: "Ali" }), input({ name: "email", value: "a@b.com" }), input({ name: "phone", value: "0300" })], [el("BUTTON", { type: "submit", textContent: "Create Account" })]),
    ];
    for (const form of cases) { const ev = submitEvent(form); handlers.submit(ev); expect(ev.prevented).toBe(false); }
    expect(forms()).toHaveLength(0);
  });
  test("same form submitted twice sends once", () => {
    const { handlers, forms } = runScript();
    const form = container("FORM",
      [input({ name: "name", value: "Ali" }), input({ name: "phone", value: "0300" }), input({ name: "address", value: "Street 1" })],
      [el("BUTTON", { type: "submit", textContent: "Place Order" })]);
    handlers.submit(submitEvent(form));
    handlers.submit(submitEvent(form));
    expect(forms()).toHaveLength(1);
  });
});
