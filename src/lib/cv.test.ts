// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { emptyCv, normalizeCv, renderCvHtml } from "./cv";

describe("normalizeCv", () => {
  test("malformed records do not crash rendering", () => {
    const data = normalizeCv({
      name: 42,
      experience: [null, { role: "Dev" }, "junk"],
      education: "nope",
      accent: "red; } body{display:none",
      photo: 'x" onerror="alert(1)',
    });
    expect(data.name).toBe("");
    expect(data.experience).toEqual([{ role: "Dev", company: "", period: "", points: "" }]);
    expect(data.education.length).toBe(1);
    expect(data.accent).toBe("#10b981");
    expect(data.photo).toBe("");
    expect(() => renderCvHtml(data)).not.toThrow();
  });

  test("hostile accent/photo cannot break out of style or attribute", () => {
    const html = renderCvHtml({
      ...emptyCv(),
      name: "Ali",
      accent: "#fff}</style><script>alert(1)</script>",
      photo: 'data:image/png;base64,AAAA" onerror="alert(1)',
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("onerror");
  });

  test("valid photo and accent survive", () => {
    const photo = "data:image/jpeg;base64,/9j/abc123+/==";
    const data = normalizeCv({ accent: "#2563eb", photo });
    expect(data.accent).toBe("#2563eb");
    expect(data.photo).toBe(photo);
    expect(renderCvHtml({ ...emptyCv(), name: "Ali", photo })).toContain(photo);
  });
});
