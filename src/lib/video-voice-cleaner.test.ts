import assert from "node:assert/strict";
import test from "node:test";

import {
  activeCue,
  clampCue,
  cleanSettings,
  cuesToSrt,
  cuesToVtt,
  exportSize,
  extensionForMime,
  formatTimestamp,
  gateGainStep,
  pickExportMime,
  rmsOf,
  transcriptToCues,
  validateVideoFile,
  wrapCaption,
} from "./video-voice-cleaner";

test("transcript splits into ordered cues inside the duration", () => {
  const cues = transcriptToCues(
    "Hi, I am Imran Jamil. I create modern websites for small businesses and professional CVs. Message me your project.",
    12,
  );
  assert.ok(cues.length >= 3);
  for (let i = 0; i < cues.length; i++) {
    assert.ok(cues[i]!.start >= 0 && cues[i]!.end <= 12 && cues[i]!.end > cues[i]!.start);
    if (i) assert.ok(cues[i]!.start >= cues[i - 1]!.start);
  }
  assert.deepEqual(transcriptToCues("", 12), []);
  assert.deepEqual(transcriptToCues("hello", 0), []);
});

test("active cue + clamp keep captions sane", () => {
  const cues = transcriptToCues("one two three four five six seven eight", 8, 4);
  assert.equal(activeCue(cues, cues[0]!.start + 0.1)?.id, cues[0]!.id);
  assert.equal(activeCue(cues, 99), null);
  const clamped = clampCue({ id: "x", start: -5, end: 999, text: " hi " }, 10);
  assert.deepEqual([clamped.start, clamped.end, clamped.text], [0, 10, "hi"]);
});

test("srt/vtt export formats timestamps", () => {
  assert.equal(formatTimestamp(65.25), "00:01:05,250");
  assert.equal(formatTimestamp(65.25, true), "00:01:05.250");
  const cues = [{ id: "a", start: 0.5, end: 2, text: "Hello" }];
  assert.match(cuesToSrt(cues), /1\n00:00:00,500 --> 00:00:02,000\nHello/);
  assert.match(cuesToVtt(cues), /^WEBVTT\n\n00:00:00\.500 --> 00:00:02\.000\nHello/);
});

test("wrapCaption keeps every word within line limit", () => {
  const lines = wrapCaption("I create modern websites for small businesses and professional CVs every day", 20, 2);
  assert.equal(lines.length, 2);
  assert.equal(lines.join(" ").split(" ").length, 12);
  assert.deepEqual(wrapCaption("  "), []);
});

test("clean settings scale with strength and gate opens on speech", () => {
  const soft = cleanSettings(0, 0);
  const strong = cleanSettings(100, 100);
  assert.ok(strong.highpassHz > soft.highpassHz);
  assert.ok(strong.gateThresholdRms > soft.gateThresholdRms);
  assert.ok(strong.gateFloorGain < soft.gateFloorGain);
  assert.ok(strong.presenceDb > soft.presenceDb);
  // Loud sample opens the gate quickly; silence releases it slowly.
  assert.ok(gateGainStep(0.05, 0.2, strong) > 0.5);
  const closing = gateGainStep(1, 0, strong);
  assert.ok(closing < 1 && closing > 0.85);
  assert.ok(Math.abs(rmsOf([0.5, -0.5]) - 0.5) < 1e-9);
  assert.equal(rmsOf([]), 0);
});

test("export size caps the long edge and stays even", () => {
  assert.deepEqual(exportSize(478, 850), { width: 478, height: 850 });
  const big = exportSize(3840, 2160);
  assert.equal(Math.max(big.width, big.height), 1280);
  assert.equal(big.width % 2 + big.height % 2, 0);
});

test("mime pick prefers mp4, falls back to webm", () => {
  assert.equal(pickExportMime((m) => m === "video/webm"), "video/webm");
  assert.equal(extensionForMime("video/mp4"), "mp4");
  assert.equal(extensionForMime("video/webm;codecs=vp9,opus"), "webm");
  assert.equal(pickExportMime(() => false), null);
});

test("file validation rejects non-video and oversize", () => {
  assert.equal(validateVideoFile({ type: "video/mp4", size: 1000 }), "ok");
  assert.equal(validateVideoFile({ type: "image/png", size: 1000 }), "not-video");
  assert.equal(validateVideoFile({ type: "video/mp4", size: 201 * 1024 * 1024 }), "too-big");
});

test("polish: timestamp rounding, overlap cue, long word wrap, cue end clamp", () => {
  assert.equal(formatTimestamp(1.9999), "00:00:02,000");
  assert.equal(formatTimestamp(59.9996), "00:01:00,000");
  const cues = [
    { id: "a", start: 0, end: 5, text: "a" },
    { id: "b", start: 2, end: 4, text: "b" },
  ];
  assert.equal(activeCue(cues, 3)?.id, "b");
  assert.ok(wrapCaption("x".repeat(50), 20, 3).every((l) => l.length <= 20));
  for (const c of transcriptToCues("one two three four five six seven eight nine ten", 1)) {
    assert.ok(c.end <= 1 && c.end > c.start);
  }
  assert.equal(validateVideoFile({ type: "video/mp4", size: 0 }), "not-video");
});

import { clampExportDuration, escapeCueText, exportBitrate, MAX_EXPORT_VIDEO_BITRATE, roundedRectPath } from "./video-voice-cleaner";
test("export cap 180s + bitrate <=6Mbps scaled", () => {
  assert.equal(clampExportDuration(600), 180);
  assert.equal(clampExportDuration(60), 60);
  assert.equal(clampExportDuration(Infinity), 180);
  assert.ok(exportBitrate(1280, 720, 60) <= MAX_EXPORT_VIDEO_BITRATE);
  assert.ok(exportBitrate(3840, 2160, 10) <= 6_000_000);
  assert.ok(exportBitrate(1280, 720, 180) < exportBitrate(1280, 720, 30) || exportBitrate(1280,720,180) <= 5_600_000);
  assert.ok(exportBitrate(320, 240, 30) >= 600_000);
});
test("transcript cues fit span without pile-up", () => {
  const long = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
  const cues = transcriptToCues(long, 10);
  assert.ok(cues.length <= 25);
  for (let i = 0; i < cues.length; i++) {
    assert.ok(cues[i]!.end > cues[i]!.start && cues[i]!.end <= 10);
    if (i) assert.ok(cues[i]!.start >= cues[i - 1]!.end - 0.01, "no overlap pile-up");
  }
  assert.equal(cues.flatMap((c) => c.text.split(" ")).length, 200);
});
test("srt/vtt escape --> in caption text", () => {
  const cues = [{ id: "a", start: 0, end: 1, text: "a --> b" }];
  assert.equal(escapeCueText("a --> b"), "a -- > b");
  assert.ok(!cuesToSrt(cues).includes("a --> b"));
  assert.ok(!cuesToVtt(cues).includes("a --> b"));
});
test("roundedRectPath falls back to rect", () => {
  const calls: string[] = [];
  const fake = { beginPath: () => calls.push("begin"), rect: () => calls.push("rect") };
  roundedRectPath(fake as never, 0, 0, 10, 10, 2);
  assert.deepEqual(calls, ["begin", "rect"]);
  const calls2: string[] = [];
  roundedRectPath({ beginPath: () => calls2.push("begin"), rect: () => calls2.push("rect"), roundRect: () => calls2.push("round") } as never, 0, 0, 10, 10, 2);
  assert.deepEqual(calls2, ["begin", "round"]);
});
