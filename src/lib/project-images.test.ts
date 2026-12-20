// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { applyProjectImages, cleanImageSlots, collectedImagesFromParts, needsProjectImages, projectImagePlaceholder } from "./project-images";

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

  test("collected images are guaranteed to appear even if placeholders omitted", () => {
    const images = new Map([["PROJECT_IMG_1", "https://img.example/hero.jpg"], ["PROJECT_IMG_2", "https://img.example/food.jpg"]]);
    const template = `<body><header><img class="logo" src="logo.png"></header><main><img src="https://images.unsplash.com/stock.jpg"><h1>Restaurant</h1></main></body>`;
    const out = applyProjectImages(template, images);
    expect(out).toContain("https://img.example/hero.jpg");
    expect(out).toContain("https://img.example/food.jpg");
    expect(out).toContain('src="logo.png"');
    expect(out).not.toContain("unsplash");
  });

  test("emoji-as-image blocks become real img tags in place", () => {
    const images = new Map([["PROJECT_IMG_1", "https://img.example/hero.jpg"], ["PROJECT_IMG_2", "https://img.example/burger.jpg"]]);
    const html = `<main><div class="hero-emoji">🍔</div><div class="card"><span class="thumb">🍕</span><h3>Pizza</h3></div><div class="stars">⭐⭐⭐⭐⭐</div><button><span>📞</span> Call</button></main>`;
    const out = applyProjectImages(html, images);
    expect(out).toContain('<img src="https://img.example/hero.jpg"');
    expect(out).toContain('<img src="https://img.example/burger.jpg"');
    expect(out).not.toContain("🍔");
    expect(out).not.toContain("🍕");
    expect(out).toContain("⭐⭐⭐⭐⭐");
    expect(out).toContain("📞");
    expect(out).not.toContain("<section style=\"display:grid");
  });

  test("emoji cards reuse collected images even when placeholders placed; JS emoji fields swap", () => {
    const images = new Map([["PROJECT_IMG_1", "https://img.example/hero.jpg"]]);
    const html = `<img src="PROJECT_IMG_1"><div style="font-size:64px">☕</div><script>const items=[{name:"Burger",emoji:"🍔"}];document.body.innerHTML=items.map(i=>i.emoji).join("")</script>`;
    const out = applyProjectImages(html, images);
    expect(out).not.toContain("☕");
    expect(out).not.toContain("🍔");
    expect(out.match(/hero\.jpg/g)?.length).toBe(3);
  });

  test("placeholder variants and restore from prior tool output", () => {
    const out = applyProjectImages(`<div style="background:url({{PROJECT_IMG_1}})"></div>`, new Map([["PROJECT_IMG_1", "https://img.example/a.jpg"]]));
    expect(out).toContain("https://img.example/a.jpg");
    const restored = collectedImagesFromParts([{ type: "tool-collect_project_images", output: { collected: [{ placeholder: "PROJECT_IMG_1", url: "https://img.example/a.jpg" }, { placeholder: "PROJECT_IMG_2", url: "data:image/jpeg;base64,xx" }] } }]);
    expect(restored.get("PROJECT_IMG_1")).toBe("https://img.example/a.jpg");
    expect(restored.size).toBe(1);
  });

  test("emoji/img rewriting never touches JS strings (dead script = blank body)", () => {
    const images = new Map([["PROJECT_IMG_1", "https://img.example/hero.jpg"]]);
    const script = `<script>const card="<div class=\"thumb\">\u{1F354}</div>";const pic="<img src=\"stock.jpg\">";document.body.innerHTML=card+pic;</script>`;
    const out = applyProjectImages(`<main><div class="hero-emoji">\u{1F355}</div></main>${script}`, images);
    // Body emoji became a real image; the script is byte-identical.
    expect(out).toContain('<img src="https://img.example/hero.jpg"');
    expect(out).toContain(script);
  });
});
