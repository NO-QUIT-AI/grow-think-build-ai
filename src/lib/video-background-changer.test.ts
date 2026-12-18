// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import {
  BG_CHOICES,
  clampExportEnd,
  coverRect,
  exportSize720,
  maskAlpha,
  maskToRgba,
  validateVideo,
} from "./video-background-changer";

describe("video background changer", () => {
  test("720p cap keeps aspect, even dims", () => {
    expect(exportSize720(1920, 1080)).toEqual({ width: 1280, height: 720 });
    expect(exportSize720(1080, 1920)).toEqual({ width: 406, height: 720 });
    expect(exportSize720(640, 480)).toEqual({ width: 640, height: 480 });
  });
  test("30s export clamp", () => {
    expect(clampExportEnd(45)).toBe(30);
    expect(clampExportEnd(12)).toBe(12);
    expect(clampExportEnd(0)).toBe(0);
  });
  test("mask alpha feathers", () => {
    expect(maskAlpha(0)).toBe(0);
    expect(maskAlpha(1)).toBe(255);
    expect(maskAlpha(0.5)).toBeGreaterThan(100);
    expect(maskAlpha(0.5)).toBeLessThan(160);
  });
  test("category mask 1=person", () => {
    const rgba = maskToRgba(new Uint8Array([0, 1]), "category");
    expect(rgba[3]).toBe(0);
    expect(rgba[7]).toBe(255);
  });
  test("confidence mask soft", () => {
    const rgba = maskToRgba(new Float32Array([0, 0.5, 1]), "confidence");
    expect(rgba[3]).toBe(0);
    expect(rgba[11]).toBe(255);
  });
  test("validate + choices + cover", () => {
    expect(validateVideo({ type: "video/mp4", size: 10 })).toBe("ok");
    expect(validateVideo({ type: "image/png", size: 10 })).toBe("not-video");
    expect(BG_CHOICES).toContain("office");
    expect(BG_CHOICES).toContain("custom");
    const r = coverRect(100, 100, 200, 100);
    expect(r.width).toBe(200);
    expect(r.height).toBe(200);
  });
});
