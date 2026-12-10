// @ts-nocheck -- Bun test runner, matching adjacent tests.
import { describe, expect, it } from "bun:test";
import { appendStreamedCode, createChunkAssembler } from "./build-chunks";

describe("big builds in parts", () => {
  it("returns the whole file only when the last part arrives", () => {
    const a = createChunkAssembler(1000);
    expect(a.add("build", "<html>", 1, false)).toEqual({ complete: false, received: 1, totalChars: 6, nextPart: 2 });
    expect(a.add("build", "<body>", 2, false).complete).toBe(false);
    expect(a.add("build", "</html>", 3, true)).toEqual({ complete: true, content: "<html><body></html>" });
    expect(a.pending()).toEqual([]);
  });
  it("still accepts a small build in one call", () => {
    expect(createChunkAssembler(1000).add("build", "<html></html>")).toEqual({ complete: true, content: "<html></html>" });
  });
  it("rejects a skipped part instead of saving a broken file", () => {
    const a = createChunkAssembler(1000);
    a.add("build", "a", 1, false);
    const r = a.add("build", "c", 3, true);
    expect("error" in r && r.error).toContain("Expected part 2");
  });
  it("rejects files over the size limit", () => {
    const a = createChunkAssembler(5);
    a.add("build", "abc", 1, false);
    expect("error" in a.add("build", "def", 2, true)).toBe(true);
  });
  it("shows earlier parts plus the part being written", () => {
    expect(appendStreamedCode("<html>", { part: 2 }, "<body>")).toBe("<html><body>");
    expect(appendStreamedCode("old", { part: 1 }, "<new>")).toBe("<new>");
  });
});
