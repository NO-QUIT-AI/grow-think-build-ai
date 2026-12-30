import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  claimHealthReport,
  healthFingerprint,
  isBenignHealthMessage,
  isMaskedCrossOriginError,
  HealthRateLimiter,
  parseHealthReport,
  sanitizeStackLine,
  sanitizeHealthText,
  sanitizeRoute,
} from "@/lib/health-report";

describe("health-report sanitize", () => {
  it("strips emails, phones, tokens, uuids and url queries", () => {
    const out = sanitizeHealthText(
      "fail for ali@example.com +92 300 1234567 https://noquitai.com/cv?token=abc123 id 123e4567-e89b-12d3-a456-426614174000 key abcdefghijklmnopqrstuvwxyz0123456789",
    );
    assert.ok(!out.includes("ali@example.com"));
    assert.ok(!out.includes("300"));
    assert.ok(!out.includes("token=abc"));
    assert.ok(!out.includes("123e4567"));
    assert.ok(!out.includes("abcdefghijklmnopqrstuvwxyz0123456789"));
  });

  it("route drops query and hash", () => {
    assert.equal(sanitizeRoute("/passport-photo?x=1#y"), "/passport-photo");
    assert.equal(sanitizeRoute(""), "/");
  });

  it("parse rejects empty message and caps fields", () => {
    assert.equal(parseHealthReport({ message: "" }), null);
    assert.equal(parseHealthReport(null), null);
    const r = parseHealthReport({
      kind: "tool_failure",
      tool: "passport",
      message: "word ".repeat(200),
      route: "/p?a=b",
    });
    assert.equal(r?.kind, "tool_failure");
    assert.equal(r?.message.length, 300);
    assert.equal(r?.route, "/p");
  });

  it("fingerprint collapses numbers but separates tools", () => {
    const a = healthFingerprint({ kind: "error", tool: "app", route: "/", message: "failed after 3 tries" });
    const b = healthFingerprint({ kind: "error", tool: "app", route: "/", message: "failed after 9 tries" });
    const c = healthFingerprint({ kind: "error", tool: "cv", route: "/", message: "failed after 3 tries" });
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it("ResizeObserver loop noise is benign and never stored", () => {
    assert.equal(isBenignHealthMessage("ResizeObserver loop completed with undelivered notifications."), true);
    assert.equal(isBenignHealthMessage("ResizeObserver loop limit exceeded"), true);
    assert.equal(isBenignHealthMessage("TypeError: x is not a function"), false);
    assert.equal(parseHealthReport({ kind: "error", tool: "app", message: "ResizeObserver loop limit exceeded", route: "/" }), null);
  });

  it("bare Script error. without filename is masked cross-origin noise", () => {
    assert.equal(isMaskedCrossOriginError("Script error.", ""), true);
    assert.equal(isMaskedCrossOriginError("Script error"), true);
    assert.equal(isMaskedCrossOriginError("Script error.", "https://cdn.jsdelivr.net/ort.js"), false);
    assert.equal(isMaskedCrossOriginError("TypeError: boom", ""), false);
  });

  it("stack frame is file:line only, personal data never stored", () => {
    const stack = [
      "SyntaxError: Unexpected token '{' for ali@example.com",
      "    at parse (https://noquitai.com/assets/chat-abc123.js?token=secret123:10:5)",
      "    at run (src/lib/chat.ts:42:7)",
    ].join("\n");
    const frame = sanitizeStackLine(stack);
    assert.equal(frame, "assets/chat-abc123.js:10:5");
    const r = parseHealthReport({ kind: "error", tool: "app", message: "Unexpected token '{'", route: "/", stack });
    assert.ok(r?.message.includes("@ assets/chat-abc123.js:10:5"));
    assert.ok(!r?.message.includes("ali@example.com"));
    assert.ok(!r?.message.includes("secret123"));
    assert.equal(sanitizeStackLine("no frames here"), "");
    assert.equal(sanitizeStackLine(undefined), "");
  });

  it("rate limiter allows up to limit per window", () => {
    const rl = new HealthRateLimiter(3, 1000);
    assert.equal(rl.allow("k", 0), true);
    assert.equal(rl.allow("k", 1), true);
    assert.equal(rl.allow("k", 2), true);
    assert.equal(rl.allow("k", 3), false);
    assert.equal(rl.allow("other", 3), true);
    assert.equal(rl.allow("k", 2000), true);
  });
});

describe("health dedupe across page loads (×75 wala count)", () => {
  it("ek browser se ek ghalti 24 ghantay mein ek dafa, phir dobara", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const t0 = Date.parse("2026-12-30T04:42:00+04:00");
    assert.equal(claimHealthReport(storage, "abc", t0), true);
    // Har reload par naya page load — phir bhi dobara report nahi.
    for (let i = 1; i <= 74; i++) assert.equal(claimHealthReport(storage, "abc", t0 + i * 60_000), false);
    assert.equal(claimHealthReport(storage, "doosri-ghalti", t0 + 60_000), true);
    assert.equal(claimHealthReport(storage, "abc", t0 + 25 * 60 * 60 * 1000), true);
  });
  it("blocked storage par report rukti nahi", () => {
    const storage = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    assert.equal(claimHealthReport(storage, "abc", 0), true);
  });
});
