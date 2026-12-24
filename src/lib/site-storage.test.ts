// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import {
  injectSiteStorageConfig,
  isEmptyishState,
  isEmptyState,
  parseCookie,
  parseSiteStorageSave,
  shouldKeepExisting,
  visitorCookieName,
  visitorTokenFromSearch,
} from "./site-storage";
import { sanitizeProjectHtml } from "./project-html";

const TOKEN = "a".repeat(64);

describe("site-storage", () => {
  test("valid save payload: hisab hash state + kv", () => {
    const parsed = parseSiteStorageSave({
      subdomain: "complete-single-fi-member-0b0d4fd6",
      state: { kv: { theme: "dark" }, hash: 'data={"active":"Rider 1","profiles":{}}' },
    });
    expect(parsed?.subdomain).toBe("complete-single-fi-member-0b0d4fd6");
    expect(parsed?.state.hash).toContain("Rider 1");
  });

  test("rejects bad subdomain, non-string kv, leading #, oversize", () => {
    expect(parseSiteStorageSave({ subdomain: "../x", state: { kv: {}, hash: "" } })).toBeNull();
    expect(parseSiteStorageSave({ subdomain: "ok-site", state: { kv: { a: 1 }, hash: "" } })).toBeNull();
    expect(parseSiteStorageSave({ subdomain: "ok-site", state: { kv: {}, hash: "#data=x" } })).toBeNull();
    expect(
      parseSiteStorageSave({ subdomain: "ok-site", state: { kv: { a: "x".repeat(130000) }, hash: "" } }),
    ).toBeNull();
    expect(parseSiteStorageSave(null)).toBeNull();
  });

  test("cookie name stable per site, parse finds token", () => {
    const name = visitorCookieName("my-shop");
    expect(name).toBe(visitorCookieName("my-shop"));
    expect(name).not.toBe(visitorCookieName("other-shop"));
    expect(parseCookie(`other=1; ${name}=${TOKEN}; x=2`, name)).toBe(TOKEN);
    expect(parseCookie(null, name)).toBeNull();
  });

  test("inject config escapes script-closing saved data", () => {
    const html = sanitizeProjectHtml(`<html><head></head><body>Hisab</body></html>`);
    const out = injectSiteStorageConfig(html, {
      subdomain: "my-shop",
      token: TOKEN,
      saved: { kv: { note: "</script><script>alert(1)</script>" }, hash: "data=x" },
    });
    expect(out).not.toContain("__NQ_STORAGE_CONFIG__");
    expect(out).not.toContain("</script><script>alert(1)");
    expect(out).toContain("\\u003c/script>");
    expect(out).toContain("Delete saved data");
  });

  test("shim without config is safe (preview fallback)", () => {
    const html = sanitizeProjectHtml(`<html><head></head><body>Hisab</body></html>`);
    expect(html).toContain('typeof __NQ_STORAGE_CONFIG__!=="undefined"');
  });

  test("empty app default never wipes a save with entries (phone refresh)", () => {
    const withEntries = {
      kv: {},
      hash: 'data={"active":"Rider 1","profiles":{"Rider 1":[{"date":"2026-12-24","orders":15}]}}',
    };
    const freshDefault = {
      kv: {},
      hash: 'data={"active":"Rider 1","profiles":{"Rider 1":[]}}',
    };
    expect(isEmptyishState(freshDefault)).toBe(true);
    expect(isEmptyishState(withEntries)).toBe(false);
    expect(isEmptyishState({ kv: { a: "1" }, hash: "" })).toBe(false);
    expect(shouldKeepExisting(withEntries, freshDefault)).toBe(true);
    expect(shouldKeepExisting(withEntries, withEntries)).toBe(false);
    expect(shouldKeepExisting(null, freshDefault)).toBe(false);
  });

  test("visitor token from URL query (cookie-blocked phone fallback)", () => {
    expect(visitorTokenFromSearch(`?nqv=${TOKEN}`)).toBe(TOKEN);
    expect(visitorTokenFromSearch("?nqv=nope")).toBeNull();
    expect(visitorTokenFromSearch("")).toBeNull();
    expect(visitorTokenFromSearch(null)).toBeNull();
  });

  test("shim saves without CORS preflight and shows save status", () => {
    const html = sanitizeProjectHtml(`<html><head></head><body>Hisab</body></html>`);
    expect(html).toContain("text/plain");
    expect(html).not.toContain("x-nq-visitor");
    expect(html).toContain("sendBeacon");
    expect(html).toContain("nqv");
    expect(html).toContain("Not saved");
    expect(html).toContain("visibilitychange");
  });

  test("empty state detection", () => {
    expect(isEmptyState(null)).toBe(true);
    expect(isEmptyState({ kv: {}, hash: "" })).toBe(true);
    expect(isEmptyState({ kv: {}, hash: "data=x" })).toBe(false);
  });
});
