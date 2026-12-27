// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { isImageToAppRequest, validateGeneratedHtml, imageToAppPrompt, IMAGE_TO_APP_MARKER } from "./image-to-app";
import { homeAuthTexts } from "../i18n/home-auth";

describe("isImageToAppRequest", () => {
  test("Roman Urdu screenshot recreation", () => {
    expect(isImageToAppRequest("Bhai is image jaisi app bna kr dy")).toBe(true);
    expect(isImageToAppRequest("ye screenshot hai, is jaisi website banao")).toBe(true);
    expect(isImageToAppRequest("screenshot se app banao")).toBe(true);
    expect(isImageToAppRequest(`${IMAGE_TO_APP_MARKER} Is image jaisi app banao`)).toBe(true);
  });
  test("does not hijack logo/analyze/edit requests", () => {
    expect(isImageToAppRequest("mera logo website par laga do")).toBe(false);
    expect(isImageToAppRequest("is photo ko edit karo, background change karo")).toBe(false);
    expect(isImageToAppRequest("website banao meri dukaan ke liye")).toBe(false);
    expect(isImageToAppRequest("")).toBe(false);
  });
});

const GOOD = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font-family:system-ui}main{width:100%;max-width:480px;margin:auto}</style></head>
<body><header><h1>My Shop</h1></header><main><section><h2>Orders</h2>
<form id="orderForm"><input id="name" placeholder="Name" required><button type="submit">Save order</button></form>
<ul id="list"></ul><button type="button" onclick="showTab('home')">Home</button></section></main>
<script>
function showTab(id){document.title=id}
const KEY="orders";let orders=JSON.parse(localStorage.getItem(KEY)||"[]");
function render(){document.getElementById("list").innerHTML=orders.map((o,i)=>"<li>"+o+" <button onclick='del("+i+")'>Delete</button></li>").join("")}
function del(i){orders.splice(i,1);localStorage.setItem(KEY,JSON.stringify(orders));render()}
document.getElementById("orderForm").addEventListener("submit",function(e){e.preventDefault();orders.push(document.getElementById("name").value);localStorage.setItem(KEY,JSON.stringify(orders));render();e.target.reset()});
render();
</script></body></html>`;

describe("validateGeneratedHtml", () => {
  test("working app passes", () => {
    expect(validateGeneratedHtml(GOOD)).toEqual({ ok: true, issues: [] });
  });
  test("blank body, dead link and placeholder image fail", () => {
    const v = validateGeneratedHtml(`<html><body><a href="#">x</a><img src="PROJECT_IMG_1"></body></html>`);
    expect(v.ok).toBe(false);
    expect(v.issues.join(" ")).toContain("blank");
    expect(v.issues.join(" ")).toContain("Dead link");
    expect(v.issues.join(" ")).toContain("placeholder");
  });
  test("undefined handler, unsaved form, duplicate id and JS syntax error fail", () => {
    const v = validateGeneratedHtml(`<html><body><main><h1>Shop orders page with enough visible text here</h1>
      <form><input placeholder="Name"><button onclick="saveOrder()">Save</button></form>
      <div id="x"></div><div id="x"></div></main>
      <script>function broken( {</script></body></html>`);
    expect(v.ok).toBe(false);
    const all = v.issues.join(" ");
    expect(all).toContain("saveOrder");
    expect(all).toContain("localStorage");
    expect(all).toContain("Duplicate");
    expect(all).toContain("syntax error");
  });
  test("dead Save regression (live self-test 2026-12-27): form id only + type=button Save", () => {
    // Exactly the shape that passed the old gate and saved nothing live.
    const dead = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>main{width:100%}</style></head><body><header><h1>My Hisab</h1></header>
      <main><section><h2>Add entry</h2>
      <form id="entryForm"><input id="amount" placeholder="Amount"><button type="button" id="saveBtn">Save</button></form>
      <ul id="list"></ul></section></main>
      <script>const KEY="entries";let entries=[];function render(){document.getElementById("list").innerHTML=entries.join("")}render();</script>
      </body></html>`;
    const v = validateGeneratedHtml(dead);
    expect(v.ok).toBe(false);
    const all = v.issues.join(" ");
    expect(all).toContain("Dead form");
    expect(all).toContain("Dead button");
    expect(all).toContain("setItem");
  });
  test("submit handler that only preventDefaults fails; wired save passes", () => {
    const noop = GOOD.replace(
      /document\.getElementById\("orderForm"\)\.addEventListener\("submit",function\(e\)\{[^}]*\}\);/,
      `document.getElementById("orderForm").addEventListener("submit",function(e){e.preventDefault()});`,
    );
    // setItem still exists in del(), so the gate must catch it another way:
    // remove del's setItem too, leaving no save path at all.
    const v = validateGeneratedHtml(noop.replace("localStorage.setItem(KEY,JSON.stringify(orders));render()}", "render()}"));
    expect(v.ok).toBe(false);
    expect(v.issues.join(" ")).toContain("setItem");
    const emptyHandler = GOOD.replace(
      `<button type="button" onclick="showTab('home')">Home</button>`,
      `<button type="button" onclick="saveIt()">Save</button>`,
    ).replace("</script>", `function saveIt(e){e.preventDefault()}</script>`);
    const v2 = validateGeneratedHtml(emptyHandler);
    expect(v2.ok).toBe(false);
    expect(v2.issues.join(" ")).toContain("does nothing");
  });
  test("toast-but-no-render regression (round-2 retest): success toast, entry dropped", () => {
    // Shape that shipped live: Save toasts + resets, history/balance
    // never change, entry silently dropped in preview and published.
    const toastOnly = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>main{width:100%}</style></head><body><header><h1>TEST Expense App</h1></header>
      <main><section><p>Kul Balance <span id="balance">Rs. 5,000</span></p>
      <form id="expenseForm"><input id="name" placeholder="Kharchay Ka Naam"><input id="amount" type="number" placeholder="Raqam">
      <button type="submit">Save</button></form>
      <h2>History / Tareekh</h2><ul id="historyList"><li>Abhi tak koi kharcha shamil nahi kiya gaya.</li></ul>
      <div id="toast"></div></section></main>
      <script>
      const KEY="expenses";let entries=JSON.parse(localStorage.getItem(KEY)||"[]");
      function render(){document.getElementById("historyList").innerHTML=entries.map(e=>"<li>"+e.name+" "+e.amount+"</li>").join("")}
      document.getElementById("expenseForm").addEventListener("submit",function(e){e.preventDefault();
        entries.push({name:document.getElementById("name").value,amount:Number(document.getElementById("amount").value)});
        localStorage.setItem(KEY,JSON.stringify(entries));
        document.getElementById("toast").textContent="Kharcha save ho gaya!";
        e.target.reset()});
      render();
      </script></body></html>`;
    const v = validateGeneratedHtml(toastOnly);
    expect(v.ok).toBe(false);
    const all = v.issues.join(" ");
    expect(all).toContain("toast-but-no-render");
    expect(all).toContain("Balance/total");
    // The fixed version (render after save + balance recompute) passes.
    const fixed = toastOnly
      .replace(
        `function render(){document.getElementById("historyList").innerHTML=entries.map(e=>"<li>"+e.name+" "+e.amount+"</li>").join("")}`,
        `function render(){document.getElementById("historyList").innerHTML=entries.map(e=>"<li>"+e.name+" "+e.amount+"</li>").join("");const total=entries.reduce((s,e)=>s+e.amount,0);document.getElementById("balance").textContent="Rs. "+(5000-total)}`,
      )
      .replace(`document.getElementById("toast").textContent`, `render();document.getElementById("toast").textContent`);
    expect(validateGeneratedHtml(fixed)).toEqual({ ok: true, issues: [] });
  });
  test("storage key mismatch and render-from-nothing fail", () => {
    const mismatch = GOOD.replace('localStorage.getItem(KEY)', 'localStorage.getItem("otherKey")');
    const v = validateGeneratedHtml(mismatch);
    expect(v.ok).toBe(false);
    expect(v.issues.join(" ")).toContain("key mismatch");
    const staticRender = GOOD.replace(
      'document.getElementById("list").innerHTML=orders.map((o,i)=>"<li>"+o+" <button onclick=\'del("+i+")\'>Delete</button></li>").join("")',
      'document.getElementById("list").innerHTML="<li>Abhi tak kuch nahi</li>"',
    );
    const v2 = validateGeneratedHtml(staticRender);
    expect(v2.ok).toBe(false);
    expect(v2.issues.join(" ")).toContain("does not read the saved entries");
  });
  test("hotlinked image and desktop fixed width fail", () => {
    const v = validateGeneratedHtml(GOOD.replace("</main>", `<img src="https://example.com/a.jpg"><div style="width:1200px"></div></main>`));
    expect(v.ok).toBe(false);
    expect(v.issues.join(" ")).toContain("Hotlinked");
    expect(v.issues.join(" ")).toContain("1200px");
  });
});

describe("selected language (owner: language user select kare wahi ho)", () => {
  test("prompt bakes in selected language for generated app + reply, not screenshot language", () => {
    for (const name of ["English", "Roman Urdu (Urdu written in Latin letters, as the app UI uses)", "Hindi", "Arabic"]) {
      const prompt = imageToAppPrompt(name);
      expect(prompt).toContain(`user selected ${name} in NO QUIT AI`);
      expect(prompt).toContain("ALL visible text of the generated app/website");
      expect(prompt).toContain("never copy the screenshot's language");
      expect(prompt).toContain('dir="rtl"');
    }
  });
  test("button + sent request exist in every selectable language", () => {
    for (const lang of ["en", "ur", "hi", "ar"] as const) {
      const tx = homeAuthTexts(lang);
      expect(tx.chatBuildLikeThis.length).toBeGreaterThan(3);
      expect(tx.chatBuildLikeThisRequest.length).toBeGreaterThan(10);
      // The marker makes detection language-independent.
      expect(isImageToAppRequest(`${IMAGE_TO_APP_MARKER} ${tx.chatBuildLikeThisRequest}`)).toBe(true);
    }
    expect(homeAuthTexts("hi").chatBuildLikeThis).not.toContain("Build app");
    expect(homeAuthTexts("ar").chatBuildLikeThis).not.toContain("Build app");
    expect(homeAuthTexts("ur").chatBuildLikeThis).toBe("Is jaisi app banao");
  });
});
