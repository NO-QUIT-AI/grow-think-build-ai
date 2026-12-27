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

function repairCode(html = FORM_APP) {
  return repairFormAppHtml(html).match(
    new RegExp(`<script id="${FORM_REPAIR_ID}">([\\s\\S]*?)</script>`),
  )[1];
}

/** Minimal fake DOM element with parent/children/attrs/contains. */
function fakeEl(tag = "div", ownText = "") {
  const el = {
    tagName: tag.toUpperCase(),
    id: "",
    className: "",
    children: [],
    parentNode: null,
    style: {},
    attrs: {},
    _text: ownText,
    onclick: null,
    appendChild(c) {
      c.parentNode = this;
      this.children.push(c);
      return c;
    },
    contains(other) {
      let n = other;
      while (n) {
        if (n === this) return true;
        n = n.parentNode;
      }
      return false;
    },
    setAttribute(k, v) {
      this.attrs[k] = String(v);
    },
    getAttribute(k) {
      return k in this.attrs ? this.attrs[k] : null;
    },
    removeAttribute(k) {
      delete this.attrs[k];
    },
    remove() {
      if (this.parentNode)
        this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    },
    querySelector: () => null,
  };
  Object.defineProperty(el, "innerText", {
    get() {
      return [el._text, ...el.children.map((c) => c.innerText)].filter(Boolean).join(" ");
    },
    set(v) {
      el._text = String(v);
      el.children = [];
    },
  });
  Object.defineProperty(el, "textContent", {
    get() {
      return el.innerText;
    },
    set(v) {
      el._text = String(v);
    },
  });
  Object.defineProperty(el, "innerHTML", {
    get() {
      return el.innerText;
    },
    set(v) {
      if (!v) {
        el.children = [];
        el._text = "";
      } else el._text = String(v);
    },
  });
  return el;
}

function allOf(root) {
  const out = [];
  (function walk(el) {
    out.push(el);
    el.children.forEach(walk);
  })(root);
  return out;
}

describe("repairFormAppHtml (toast-but-no-render safety net)", () => {
  test("injects once into form apps, leaves non-form apps untouched", () => {
    const out = repairFormAppHtml(FORM_APP);
    expect(out).toContain(FORM_REPAIR_ID);
    expect(repairFormAppHtml(out).match(new RegExp(FORM_REPAIR_ID, "g")).length).toBe(1);
    const noForm = "<html><body><main><h1>Shop</h1></main></body></html>";
    expect(repairFormAppHtml(noForm)).toBe(noForm);
    expect(repairFormAppHtml("")).toBe("");
  });

  test("old baked-in shim is replaced at serve time, not kept", () => {
    const old = FORM_APP.replace(
      "</body>",
      `<script id="${FORM_REPAIR_ID}">/* old round2 shim */</script></body>`,
    );
    const served = sanitizeProjectHtml(old);
    expect(served).not.toContain("old round2 shim");
    expect(served.match(new RegExp(FORM_REPAIR_ID, "g")).length).toBe(1);
    expect(served).toContain("__nqai_repair_entries__");
  });

  test("sanitize (save + /s/ serve) and preview both carry the repair", () => {
    expect(sanitizeProjectHtml(FORM_APP)).toContain(FORM_REPAIR_ID);
    const served = sanitizeProjectHtml(sanitizeProjectHtml(FORM_APP));
    expect(served.match(new RegExp(FORM_REPAIR_ID, "g")).length).toBe(1);
    expect(previewHtml(FORM_APP)).toContain(FORM_REPAIR_ID);
  });

  test("repair script parses", () => {
    expect(() => new Function(repairCode())).not.toThrow();
  });

  /**
   * Round-3 regression: the already-published broken app pattern.
   * Main balance figure + balance sublabel, native empty-history text,
   * amount/category/note form, handler only toasts + resets.
   * Bugs were: no immediate render, main balance stuck at 5,000 while
   * sublabel moved, empty text stayed, second save inconsistent.
   */
  test("published pattern: immediate render, both balances, empty hidden, repeat saves persist, delete restores", async () => {
    const code = repairCode();
    const store = {};
    const localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: (k) => {
        delete store[k];
      },
    };

    function runPage() {
      const body = fakeEl("body");
      const card = fakeEl("div");
      const mainBalance = fakeEl("div", "AED 5,000");
      mainBalance.id = "totalAmount";
      const subLabel = fakeEl("small", "Kul Balance: AED 5,000");
      subLabel.id = "balanceSub";
      card.appendChild(fakeEl("p", "Kul Balance"));
      card.appendChild(mainBalance);
      card.appendChild(subLabel);
      const history = fakeEl("div");
      history.id = "historyList";
      const empty = fakeEl("p", "Abhi tak koi kharcha add nahi kiya gaya.");
      history.appendChild(empty);
      body.appendChild(card);
      body.appendChild(history);
      const handlers = {};
      const document = {
        title: "TEST Expense App",
        readyState: "complete",
        body,
        querySelector: (sel) =>
          sel.includes("h1") ? fakeEl("h1", "TEST Expense App") : null,
        querySelectorAll: () => allOf(body),
        createElement: (tag) => fakeEl(tag),
        addEventListener: (type, fn) => {
          handlers[type] = fn;
        },
      };
      new Function("window", "document", "localStorage", "location", code)(
        {},
        document,
        localStorage,
        { pathname: "/s/test-expense-member-0b0d4fd6" },
      );
      const form = (amount, category, note) => ({
        innerText: "Raqam Category Note Save",
        querySelectorAll: () => [
          { type: "number", id: "amount", placeholder: "Raqam", value: String(amount), tagName: "INPUT" },
          { type: "select-one", id: "category", placeholder: "", value: category, tagName: "SELECT" },
          { type: "text", id: "note", placeholder: "Note", value: note, tagName: "INPUT" },
        ],
      });
      return { body, mainBalance, subLabel, history, empty, handlers, form };
    }

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    // First save: renders immediately (next tick), both balances move.
    const page = runPage();
    page.handlers.submit({ target: page.form(123, "Khana", "TEST") });
    await wait(30);
    expect(page.history.innerText).toContain("Khana — TEST");
    expect(page.history.innerText).toContain("123");
    expect(page.mainBalance.innerText).toContain("4,877");
    expect(page.subLabel.innerText).toContain("4,877");
    expect(page.empty.style.display).toBe("none");

    // Second save, same name/amount: still counts (id-tracked, not name).
    await wait(600);
    page.handlers.submit({ target: page.form(123, "Khana", "TEST") });
    await wait(30);
    expect(page.mainBalance.innerText).toContain("4,754");
    expect(page.subLabel.innerText).toContain("4,754");
    const rows = allOf(page.history).filter(
      (el) => el.getAttribute && el.getAttribute("data-nq-repair") === "row",
    );
    expect(rows.length).toBe(2);

    // Reload: both entries + balances restored, empty still hidden.
    const page2 = runPage();
    await wait(30);
    expect(page2.history.innerText).toContain("Khana — TEST");
    expect(page2.mainBalance.innerText).toContain("4,754");
    expect(page2.subLabel.innerText).toContain("4,754");
    expect(page2.empty.style.display).toBe("none");
    const rows2 = allOf(page2.history).filter(
      (el) => el.getAttribute && el.getAttribute("data-nq-repair") === "row",
    );
    expect(rows2.length).toBe(2);

    // Delete both: balance back to base, empty text returns.
    const deleteButtons = () =>
      allOf(page2.history).filter((el) => el.tagName === "BUTTON");
    deleteButtons()[0].onclick();
    await wait(10);
    expect(page2.mainBalance.innerText).toContain("4,877");
    deleteButtons()[0].onclick();
    await wait(10);
    expect(page2.mainBalance.innerText).toContain("5,000");
    expect(page2.subLabel.innerText).toContain("5,000");
    expect(page2.empty.style.display).toBe("");
    expect(page2.history.innerText).not.toContain("Khana — TEST");
  });

  /**
   * Round-4 regression, exact served /s/test-expense-member-0b0d4fd6
   * pattern (fetched live 2026-12-27): app script syntax-dead
   * (.replace(>g, "&gt;")), so NO native submit handler and nothing
   * preventDefaults — the browser default-navigates and unloads before
   * any setTimeout save/render. The shim must preventDefault itself
   * and persist synchronously. Fake-DOM tests that dispatch submit
   * without default navigation cannot catch this, so assert both.
   */
  test("syntax-dead app (exact served pattern): shim preventDefaults + persists synchronously", async () => {
    const served = sanitizeProjectHtml(
      `<!doctype html><html><head><title>TEST Expense App</title></head><body>` +
        `<div><span>Kull Balance</span><div>Shuruati raqam: 5,000</div>` +
        `<div class="balance-amount" id="balanceDisplay">AED 5,000</div></div>` +
        `<form id="expenseForm"><input type="number" id="amount" placeholder="Misal: 250">` +
        `<select id="category"><option value="Khana (Food)">Khana (Food)</option></select>` +
        `<textarea id="note" placeholder="Misal: lunch"></textarea>` +
        `<button type="submit" class="btn-save">Save</button></form>` +
        `<div class="history-list" id="historyList"><div class="empty-state">Abhi tak koi kharcha add nahi kiya gaya.</div></div>` +
        `<div class="toast" id="toast">Entry mehfooz ho gayi hai!</div>` +
        `<script>function escapeHtml(s){return s.replace(/&/g,"&amp;").replace(>g,"&gt;")}</script>` +
        `</body></html>`,
    );
    // Serve-time heal: the mangled regex is repaired, script parses.
    expect(served).toContain('.replace(/>/g,"&gt;")');
    expect(served).not.toContain(".replace(>g");
    const appScript = served.match(/<script>([\s\S]*?)<\/script>/)[1];
    expect(() => new Function(appScript)).not.toThrow();

    const code = repairCode();
    const store = {};
    const localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: (k) => {
        delete store[k];
      },
    };
    const body = fakeEl("body");
    const balance = fakeEl("div", "AED 5,000");
    balance.id = "balanceDisplay";
    balance.className = "balance-amount";
    const history = fakeEl("div");
    history.id = "historyList";
    history.className = "history-list";
    const empty = fakeEl("div", "Abhi tak koi kharcha add nahi kiya gaya.");
    empty.className = "empty-state";
    history.appendChild(empty);
    body.appendChild(balance);
    body.appendChild(history);
    const handlers = {};
    const document = {
      title: "TEST Expense App",
      readyState: "complete",
      body,
      querySelector: () => fakeEl("h1", "TEST Expense App"),
      querySelectorAll: () => allOf(body),
      createElement: (tag) => fakeEl(tag),
      addEventListener: (type, fn) => {
        handlers[type] = fn;
      },
    };
    new Function("window", "document", "localStorage", "location", code)(
      {},
      document,
      localStorage,
      { pathname: "/s/test-expense-member-0b0d4fd6", href: "https://noquitai.com/s/test-expense-member-0b0d4fd6", origin: "https://noquitai.com" },
    );
    const form = {
      innerText: "Raqam Category Note Save",
      getAttribute: () => null,
      querySelectorAll: () => [
        { type: "number", id: "amount", placeholder: "Misal: 250", value: "123", tagName: "INPUT" },
        { type: "select-one", id: "category", placeholder: "", value: "Khana (Food)", tagName: "SELECT" },
        { type: "textarea", id: "note", placeholder: "Misal: lunch", value: "TEST", tagName: "TEXTAREA" },
      ],
    };
    let prevented = false;
    handlers.submit({
      target: form,
      preventDefault: () => {
        prevented = true;
      },
    });
    // No native handler exists: without this the browser navigates and
    // the entry is lost (the live round-3 failure).
    expect(prevented).toBe(true);
    // Persisted synchronously, before any timer fires.
    expect(Object.values(store).join("")).toContain("Khana (Food)");
    await new Promise((r) => setTimeout(r, 30));
    expect(history.innerText).toContain("Khana (Food) — TEST");
    expect(history.innerText).toContain("123");
    expect(balance.innerText).toContain("4,877");
    expect(empty.style.display).toBe("none");
  });

  test("working app that renders itself is left untouched", async () => {
    const code = repairCode();
    const store = {};
    const localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: (k) => {
        delete store[k];
      },
    };
    const body = fakeEl("body");
    const balance = fakeEl("div", "AED 5,000");
    balance.id = "balance";
    const history = fakeEl("ul");
    history.id = "historyList";
    body.appendChild(balance);
    body.appendChild(history);
    const handlers = {};
    const document = {
      title: "TEST Expense App",
      readyState: "complete",
      body,
      querySelector: () => fakeEl("h1", "TEST Expense App"),
      querySelectorAll: () => allOf(body),
      createElement: (tag) => fakeEl(tag),
      addEventListener: (type, fn) => {
        handlers[type] = fn;
      },
    };
    new Function("window", "document", "localStorage", "location", code)(
      {},
      document,
      localStorage,
      { pathname: "/s/working" },
    );
    // Native app renders the entry synchronously on submit.
    const li = fakeEl("li", "Chai TEST — 100");
    history.appendChild(li);
    const form = {
      innerText: "Kharchay Ka Naam Raqam Save",
      querySelectorAll: () => [
        { type: "text", id: "name", placeholder: "Kharchay Ka Naam", value: "Chai TEST", tagName: "INPUT" },
        { type: "number", id: "amount", placeholder: "Raqam", value: "100", tagName: "INPUT" },
      ],
    };
    handlers.submit({ target: form });
    await new Promise((r) => setTimeout(r, 60));
    expect(Object.keys(store).length).toBe(0);
    expect(balance.innerText).toContain("5,000");
  });
});
