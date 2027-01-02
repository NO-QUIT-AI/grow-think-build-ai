import { describe, expect, test } from "bun:test";
import {
  MONETAG_SCRIPT_ID,
  MONETAG_TAG_SRC,
  MONETAG_ZONE,
  injectWebAdTag,
  shouldInjectWebAdTag,
} from "./web-ad-tag";

describe("web ad tag (blank-box fix)", () => {
  test("tag ek dafa hi load hota hai, dobara stack nahi", () => {
    expect(shouldInjectWebAdTag(false)).toBe(true);
    expect(shouldInjectWebAdTag(true)).toBe(false);
  });

  test("script main page ke head mein lagta hai, iframe mein kabhi nahi", () => {
    const appended: Array<Record<string, unknown>> = [];
    const fakeDoc = {
      getElementById: () => null,
      createElement: () => ({ dataset: {} }) as Record<string, unknown>,
      head: { appendChild: (el: Record<string, unknown>) => appended.push(el) },
      documentElement: { appendChild: () => {} },
    } as unknown as Document;

    expect(injectWebAdTag(fakeDoc)).toBe(true);
    expect(appended).toHaveLength(1);
    expect(appended[0]?.id).toBe(MONETAG_SCRIPT_ID);
    expect(appended[0]?.src).toBe(MONETAG_TAG_SRC);
    expect((appended[0]?.dataset as Record<string, string>)?.zone).toBe(MONETAG_ZONE);
  });

  test("pehle se laga tag dobara nahi lagta", () => {
    const fakeDoc = {
      getElementById: () => ({}),
      createElement: () => ({ dataset: {} }),
      head: { appendChild: () => { throw new Error("dobara nahi lagna chahiye"); } },
      documentElement: { appendChild: () => {} },
    } as unknown as Document;

    expect(injectWebAdTag(fakeDoc)).toBe(false);
  });
});
