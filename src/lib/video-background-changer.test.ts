// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import {
  BG_CHOICES,
  clampExportEnd,
  coverRect,
  exportSize720,
  maskAlpha,
  maskToRgba,
  validateVideo, personGrade, bgBlurPx, personBounds, contactShadow,
} from "./video-background-changer";

describe("video background changer", () => {
  test("720p cap keeps aspect, even dims", () => {
    expect(exportSize720(1920, 1080)).toEqual({ width: 1280, height: 720 });
    expect(exportSize720(1080, 1920)).toEqual({ width: 406, height: 720 });
    expect(exportSize720(640, 480)).toEqual({ width: 960, height: 720 });
  });
  test("30s export clamp", () => {
    expect(clampExportEnd(45)).toBe(30);
    expect(clampExportEnd(12)).toBe(12);
    expect(clampExportEnd(0)).toBe(0);
  });
  test("mask alpha feathers", () => {
    expect(maskAlpha(0)).toBe(0);
    expect(maskAlpha(1)).toBe(255);
    expect(maskAlpha(0.56)).toBeGreaterThan(100);
    expect(maskAlpha(0.56)).toBeLessThan(160);
    expect(maskAlpha(0.42)).toBe(0); // tighter: fringe cut
  });
  test("category mask 1=person", () => {
    const rgba = maskToRgba(new Uint8Array([0, 1]), "category");
    expect(rgba[3]).toBe(0);
    expect(rgba[7]).toBe(255);
  });
  test("confidence mask soft", () => {
    const rgba = maskToRgba(new Float32Array([0, 0.56, 1]), "confidence");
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

describe("realism", () => {
  test("grade + bg blur only for photo bgs", () => {
    expect(personGrade("office")).toContain("brightness");
    expect(bgBlurPx("office", 1280)).toBeGreaterThan(0);
    expect(bgBlurPx("green", 1280)).toBe(0);
  });
  test("bounds + contact shadow under person", () => {
    const m = new Float32Array(16); m[5]=m[6]=m[9]=m[10]=0.9;
    const b = personBounds(m, 4, 4, "confidence")!;
    expect(b.x0).toBe(0.25); expect(b.y1).toBe(0.75);
    const sh = contactShadow(b, 400, 400);
    expect(sh.cx).toBe(200); expect(sh.cy).toBeGreaterThan(300); expect(sh.rx).toBeGreaterThan(0);
    expect(personBounds(new Float32Array(4), 2, 2, "confidence")).toBeNull();
  });
});

import { maskToRgbaWithBounds, validatePhoto } from "./video-background-changer";
describe("polish", () => {
  test("single-pass mask+bounds reuses buffer", () => {
    const m = new Float32Array(16); m[5]=m[6]=0.9;
    const a = maskToRgbaWithBounds(m,4,4,"confidence");
    expect(a.bounds?.x0).toBe(0.25); expect(a.rgba[5*4+3]).toBe(255);
    const b = maskToRgbaWithBounds(m,4,4,"confidence",a.rgba);
    expect(b.rgba).toBe(a.rgba);
    expect(maskToRgbaWithBounds(new Float32Array(4),2,2,"confidence").bounds).toBeNull();
  });
  test("photo validation + infinity duration", () => {
    expect(validatePhoto({type:"image/png",size:10})).toBe("ok");
    expect(validatePhoto({type:"video/mp4",size:10})).toBe("not-image");
    expect(validatePhoto({type:"image/png",size:26*1024*1024})).toBe("too-big");
    expect(clampExportEnd(Infinity)).toBe(30);
    expect(validateVideo({type:"video/mp4",size:0})).toBe("not-video");
  });
});

import { maskBlurPx, shouldAbortSegmentation, SEGMENT_FAILURE_LIMIT, LIGHT_WRAP_ALPHA, lightWrapGrowPx } from "./video-background-changer";
describe("export robustness", () => {
  test("segment failure abort threshold", () => {
    expect(shouldAbortSegmentation(SEGMENT_FAILURE_LIMIT - 1)).toBe(false);
    expect(shouldAbortSegmentation(SEGMENT_FAILURE_LIMIT)).toBe(true);
  });
  test("mask blur + light wrap reduced (halo)", () => {
    expect(maskBlurPx(1280, 720)).toBeLessThanOrEqual(1.1);
    expect(maskBlurPx(406, 720)).toBeLessThan(0.8);
    expect(LIGHT_WRAP_ALPHA).toBeLessThan(0.1);
    expect(lightWrapGrowPx(1280)).toBeLessThanOrEqual(3);
  });
});
