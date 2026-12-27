// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { studioPreviewKey, studioPreviewSource } from "./studio-preview";

describe("studioPreviewSource (blank preview on entry/edit fix)", () => {
  test("entry: current build renders immediately, never empty srcDoc", () => {
    expect(studioPreviewSource("build1", "<h1>App</h1>", { buildId: "", code: "" })).toBe("<h1>App</h1>");
    expect(studioPreviewSource("build1", "", { buildId: "", code: "" })).toBe("");
  });
  test("build switch: previous build's debounced code never shows", () => {
    expect(
      studioPreviewSource("build2", "<h1>Two</h1>", { buildId: "build1", code: "<h1>One</h1>" }),
    ).toBe("<h1>Two</h1>");
  });
  test("typing: same-build debounced code wins until debounce catches up", () => {
    expect(
      studioPreviewSource("build1", "<h1>New</h1>", { buildId: "build1", code: "<h1>Old</h1>" }),
    ).toBe("<h1>Old</h1>");
    expect(
      studioPreviewSource("build1", "<h1>New</h1>", { buildId: "build1", code: "<h1>New</h1>" }),
    ).toBe("<h1>New</h1>");
  });
  test("iframe key changes exactly when preview content/build/reload changes", () => {
    const a = studioPreviewKey("build1", 0, "<h1>App</h1>");
    expect(studioPreviewKey("build1", 0, "<h1>App</h1>")).toBe(a);
    expect(studioPreviewKey("build1", 0, "<h1>Edited</h1>")).not.toBe(a);
    expect(studioPreviewKey("build2", 0, "<h1>App</h1>")).not.toBe(a);
    expect(studioPreviewKey("build1", 1, "<h1>App</h1>")).not.toBe(a);
  });
});
