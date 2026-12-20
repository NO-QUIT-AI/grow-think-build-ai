// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { applyProjectImages, cleanImageSlots, needsProjectImages, projectImagePlaceholder } from "./project-images";

describe("images-first project flow", () => {
  test("visual builds collect images first, games/edits skip", () => {
    expect(needsProjectImages("Make a complete restaurant app with menu and cart")).toBe(true);
    expect(needsProjectImages("Meri dukaan ki website banao")).toBe(true);
    expect(needsProjectImages("Build a racing game")).toBe(false);
    expect(needsProjectImages("Fix the bug in my website")).toBe(false);
    expect(needsProjectImages("continue")).toBe(false);
    expect(needsProjectImages("What is the capital of France?")).toBe(false);
  });

  test("slots are deduped and capped at 6", () => {
    const slots = Array.from({ length: 9 }, (_, i) => ({ label: `S${i}`, prompt: i === 1 ? "hero" : `p${i}` }));
    slots[0].prompt = "hero";
    const cleaned = cleanImageSlots(slots);
    expect(cleaned.length).toBe(6);
    expect(cleaned.filter(s => s.prompt === "hero").length).toBe(1);
  });

  test("placeholders swap in, failed slots become gradient not broken img", () => {
    const html = `<img src="${projectImagePlaceholder(0)}"><img src="${projectImagePlaceholder(1)}">`;
    const out = applyProjectImages(html, new Map([[projectImagePlaceholder(0), "https://img.example/hero.jpg"]]));
    expect(out).toContain("https://img.example/hero.jpg");
    expect(out).not.toContain("PROJECT_IMG_");
    expect(out).toContain("data:image/svg+xml");
  });
});
