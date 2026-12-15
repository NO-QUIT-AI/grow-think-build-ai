// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { CV_TEMPLATES, WEBSITE_TEMPLATES, normalizeColor, readableOn, resolveBrand } from "./template-studio";

describe("template studio", () => {
  it("offers the six website and six CV designs the owner asked for", () => {
    expect(WEBSITE_TEMPLATES.map((t) => t.name)).toEqual(["Shop", "Restaurant", "Salon", "Clinic", "Company", "Portfolio"]);
    expect(CV_TEMPLATES.map((t) => t.name)).toEqual(["Simple", "Modern", "Driver", "Salesman", "Office", "Creative"]);
  });

  it("puts the person's own name, work and colour on every design", () => {
    for (const template of [...WEBSITE_TEMPLATES, ...CV_TEMPLATES]) {
      const brand = resolveBrand({ name: "  Ali Traders ", work: "Hardware", color: "#DC2626" }, template);
      expect(brand).toMatchObject({ name: "Ali Traders", work: "Hardware", color: "#dc2626", initials: "AT" });
    }
  });

  it("shows sample text until a name is typed, and rejects an invalid colour", () => {
    const shop = WEBSITE_TEMPLATES[0]!;
    expect(resolveBrand({ name: " ", work: "", color: "red" }, shop)).toMatchObject({ name: "Your Shop Name", work: "General Store", color: "#0f766e" });
    expect(normalizeColor("#12345")).toBe("#0f766e");
  });

  it("keeps text readable on light and dark colours", () => {
    expect(readableOn("#fde047")).toBe("#111827");
    expect(readableOn("#1f2937")).toBe("#ffffff");
  });
});
