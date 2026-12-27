// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { previewHtml } from "./preview-html";

describe("previewHtml storage shim (sandboxed preview blank/dead-save fix)", () => {
  test("shim is injected before the app's own scripts", () => {
    const html = `<html><head><title>x</title></head><body><script>localStorage.setItem("a","1")</script></body></html>`;
    const out = previewHtml(html);
    expect(out.indexOf("__nqai_probe__")).toBeGreaterThan(-1);
    expect(out.indexOf("__nqai_probe__")).toBeLessThan(out.indexOf('localStorage.setItem("a"'));
  });
  test("no head/body still gets the shim first; empty stays empty; no double inject", () => {
    expect(previewHtml("<main>hi</main>").startsWith("<script>")).toBe(true);
    expect(previewHtml("")).toBe("");
    const once = previewHtml("<html><head></head><body>x</body></html>");
    expect(previewHtml(once)).toBe(once);
  });
  test("shim provides working in-memory storage when real localStorage throws", () => {
    const out = previewHtml("<html><head></head><body></body></html>");
    const code = out.match(/<script>([\s\S]*?)<\/script>/)[1];
    const win = {};
    Object.defineProperty(win, "localStorage", { get() { throw new Error("SecurityError"); }, configurable: true });
    new Function("window", code)(win);
    win.localStorage.setItem("orders", "[1]");
    expect(win.localStorage.getItem("orders")).toBe("[1]");
    expect(win.localStorage.length).toBe(1);
    win.localStorage.removeItem("orders");
    expect(win.localStorage.getItem("orders")).toBeNull();
  });
});
