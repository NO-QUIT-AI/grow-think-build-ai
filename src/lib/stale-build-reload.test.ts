import { describe, expect, test } from "bun:test";
import { claimStaleBuildReload, isStaleBuildError } from "./stale-build-reload";

describe("stale build reload", () => {
  test("recognises chunk-load failures from a stale page", () => {
    expect(isStaleBuildError("Failed to fetch dynamically imported module: https://noquitai.com/assets/cv-abc.js")).toBe(true);
    expect(isStaleBuildError("Importing a module script failed.")).toBe(true);
    expect(isStaleBuildError("ChunkLoadError: Loading chunk 42 failed")).toBe(true);
  });
  test("recognises hydration mismatch (old HTML, new JS)", () => {
    expect(isStaleBuildError("Minified React error #418; visit https://react.dev/errors/418")).toBe(true);
    expect(isStaleBuildError("Hydration failed because the server rendered text didn't match the client")).toBe(true);
  });
  test("bare Unexpected token = purana chunk, JSON/HTML body script ban gayi", () => {
    expect(isStaleBuildError("Unexpected token '{'")).toBe(true);
    expect(isStaleBuildError("Unexpected token '<'")).toBe(true);
    // Asli JSON.parse bug reload se nahi chhupna chahiye.
    expect(isStaleBuildError("Unexpected token '{', \"{...}\" is not valid JSON")).toBe(false);
  });
  test("lazyRouteComponent component-undefined = purana lazy chunk (2026-12-31 x2)", () => {
    const msg = "Cannot read property 'component' of undefined";
    // Health mein stored form: stack frame message ke sath chipka hota hai.
    expect(isStaleBuildError(`${msg} @ assets/lazyRouteComponent-B5x6qUoP.js:1:3251`)).toBe(true);
    // Live form: message alag, lazyRouteComponent sirf stack mein.
    expect(isStaleBuildError(msg, "at assets/lazyRouteComponent-abc.js:1:3251")).toBe(true);
    expect(isStaleBuildError("Cannot read properties of undefined (reading 'component')", "at lazyRouteComponent")).toBe(true);
    // Bina lazyRouteComponent ke ye aam app bug hai — reload se na chhupao.
    expect(isStaleBuildError(msg)).toBe(false);
    expect(isStaleBuildError(msg, "at src/components/ChatPanel.tsx:10:5")).toBe(false);
  });
  test("ordinary errors are not stale-build errors", () => {
    expect(isStaleBuildError("Save failed")).toBe(false);
    expect(isStaleBuildError(undefined)).toBe(false);
  });
  test("reload is claimed once per session, never loops", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    expect(claimStaleBuildReload(storage)).toBe(true);
    expect(claimStaleBuildReload(storage)).toBe(false);
    expect(claimStaleBuildReload(storage)).toBe(false);
  });
  test("blocked storage never reloads", () => {
    const storage = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    expect(claimStaleBuildReload(storage)).toBe(false);
  });
});
