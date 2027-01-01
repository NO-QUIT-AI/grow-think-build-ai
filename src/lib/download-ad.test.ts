import { describe, expect, test } from "bun:test";
import { isDownloadAnchor, isSameDownloadEvent } from "./download-ad";

describe("download-only ad trigger", () => {
  test("download anchor pehchanta hai, aam link nahi", () => {
    expect(isDownloadAnchor({ download: "cv.pdf", href: "blob:https://noquitai.com/x" })).toBe(true);
    expect(isDownloadAnchor({ download: "", href: "/file.zip" })).toBe(true);
    expect(isDownloadAnchor({ download: null, href: "https://noquitai.com" })).toBe(false);
    expect(isDownloadAnchor({ download: "x", href: "javascript:void(0)" })).toBe(false);
    expect(isDownloadAnchor(null)).toBe(false);
  });

  test("ek hi programmatic click do dafa nahi, dobara download count hota hai", () => {
    const a = {};
    const b = {};
    expect(isSameDownloadEvent(a, 1000, a, 1050)).toBe(true);
    expect(isSameDownloadEvent(a, 1000, a, 1200)).toBe(false);
    expect(isSameDownloadEvent(a, 1000, b, 1050)).toBe(false);
  });
});
