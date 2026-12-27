// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { repairFormAppHtml, FORM_REPAIR_ID } from "./form-app-repair";
import { sanitizeProjectHtml } from "./project-html";
import { previewHtml } from "./preview-html";

const FORM_APP = `<!doctype html><html><head><title>TEST Expense App</title></head><body>
<main><p>Kul Balance <span id="balance">Rs. 5,000</span></p>
<form id="expenseForm"><input id="name" placeholder="Kharchay Ka Naam"><input id="amount" type="number" placeholder="Raqam"><button type="submit">Save</button></form>
<ul id="historyList"><li>Abhi tak koi kharcha shamil nahi kiya gaya.</li></ul></main>
<script>document.getElementById("expenseForm").addEventListener("submit",function(e){e.preventDefault();e.target.reset()})</script>
</body></html>`;

describe("repairFormAppHtml (toast-but-no-render safety net)", () => {
  test("injects once into form apps, leaves non-form apps untouched", () => {
    const out = repairFormAppHtml(FORM_APP);
    expect(out).toContain(FORM_REPAIR_ID);
    expect(repairFormAppHtml(out)).toBe(out);
    const noForm = "<html><body><main><h1>Shop</h1></main></body></html>";
    expect(repairFormAppHtml(noForm)).toBe(noForm);
    expect(repairFormAppHtml("")).toBe("");
  });
  test("sanitize (save + /s/ serve) and preview both carry the repair", () => {
    expect(sanitizeProjectHtml(FORM_APP)).toContain(FORM_REPAIR_ID);
    // Already-saved broken app healed at serve time, no double inject.
    const served = sanitizeProjectHtml(sanitizeProjectHtml(FORM_APP));
    expect(served.match(new RegExp(FORM_REPAIR_ID, "g")).length).toBe(1);
    expect(previewHtml(FORM_APP)).toContain(FORM_REPAIR_ID);
  });
  test("repair script parses and only acts when entry is not rendered", () => {
    const out = repairFormAppHtml(FORM_APP);
    const code = out.match(new RegExp(`<script id="${FORM_REPAIR_ID}">([\\s\\S]*?)</script>`))[1];
    expect(() => new Function(code)).not.toThrow();
    expect(code).toContain("rendered(name)");
    expect(code).toContain("__nqai_repair_entries__");
  });

  test("dropped expense entry is rendered, balance moves, persists on reload", async () => {
    const code = repairFormAppHtml(FORM_APP).match(
      new RegExp(`<script id="${FORM_REPAIR_ID}">([\\s\\S]*?)</script>`),
    )[1];

    // Minimal fake DOM: history list + balance + form inputs.
    function fakeEl(tag = "div") {
      const el = {
        tagName: tag.toUpperCase(), innerText: "", innerHTML: "", children: [], style: {},
        appendChild(c) { this.children.push(c); this.innerText += c.innerText; return c; },
        querySelector: () => null,
        setAttribute() {}, remove() {},
      };
      Object.defineProperty(el, "textContent", {
        get() { return el.innerText; },
        set(v) { el.innerText = v; },
      });
      return el;
    }
    const store = {};
    const localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
    };
    function runPage() {
      const list = fakeEl("ul");
      list.innerText = "Abhi tak koi kharcha shamil nahi kiya gaya.";
      const balance = fakeEl("span");
      balance.innerText = "Rs. 5,000";
      const handlers = {};
      const document = {
        title: "TEST Expense App", readyState: "complete",
        body: { innerText: "Kul Balance Rs. 5,000 History" },
        querySelector: (sel) => (sel.includes("list") ? list : sel.includes("balance") ? balance : null),
        querySelectorAll: () => [],
        createElement: (tag) => fakeEl(tag),
        addEventListener: (type, fn) => { handlers[type] = fn; },
      };
      const window = {};
      new Function("window", "document", "localStorage", "location", code)(
        window, document, localStorage, { pathname: "/s/test-expense" },
      );
      return { list, balance, handlers };
    }

    const page = runPage();
    const form = {
      innerText: "Kharchay Ka Naam Raqam Save",
      querySelectorAll: () => [
        { type: "text", id: "name", placeholder: "Kharchay Ka Naam", value: "Chai TEST" },
        { type: "number", id: "amount", placeholder: "Raqam", value: "100" },
      ],
    };
    page.handlers.submit({ target: form });
    await new Promise((r) => setTimeout(r, 260));
    expect(page.list.innerText).toContain("Chai TEST");
    expect(page.balance.innerText).toContain("4,900");
    expect(Object.values(store).join("")).toContain("Chai TEST");

    // Reload: fresh page, same storage — entry + balance restored.
    const page2 = runPage();
    await new Promise((r) => setTimeout(r, 460));
    expect(page2.list.innerText).toContain("Chai TEST");
    expect(page2.balance.innerText).toContain("4,900");
  });
});
