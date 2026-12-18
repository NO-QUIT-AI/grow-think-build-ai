// Video Voice Cleaner + Captions — pure helpers (no DOM), unit-tested.
//
// The browser work (WebAudio chain, canvas burn-in, MediaRecorder export,
// SpeechRecognition) lives in the route. Everything that can be decided
// without a browser lives here so it can be tested on any machine.

export type CaptionCue = { id: string; start: number; end: number; text: string };

export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_EXPORT_EDGE = 1280;
export const SOFT_DURATION_LIMIT_S = 180;

let cueSeq = 0;
export function newCueId(): string {
  cueSeq += 1;
  return `cue-${Date.now().toString(36)}-${cueSeq}`;
}

/** Split a transcript into timed cues spread over the video duration,
 *  weighted by word count so longer lines get more screen time. */
export function transcriptToCues(transcript: string, durationS: number, maxWords = 7): CaptionCue[] {
  const clean = transcript.replace(/\s+/g, " ").trim();
  if (!clean || !(durationS > 0)) return [];
  const sentences = clean.match(/[^.!?۔؟]+[.!?۔؟]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [clean];
  let chunks: string[] = [];
  for (const sentence of sentences) {
    const words = sentence.split(" ");
    for (let i = 0; i < words.length; i += maxWords) chunks.push(words.slice(i, i + maxWords).join(" "));
  }
  // Fit the span exactly: if there are more chunks than the duration can
  // show (>=0.4s each), merge words into fewer chunks instead of piling
  // cues up overlapping at the end of the video.
  const usable = Math.max(0.1, durationS - 0.2);
  const maxCues = Math.max(1, Math.floor(usable / 0.4));
  if (chunks.length > maxCues) {
    const words = clean.split(" ");
    const per = Math.ceil(words.length / maxCues);
    chunks = [];
    for (let i = 0; i < words.length; i += per) chunks.push(words.slice(i, i + per).join(" "));
  }
  const totalWords = chunks.reduce((n, c) => n + c.split(" ").length, 0) || 1;
  let cursor = Math.min(0.1, durationS * 0.05);
  return chunks.map((text, i) => {
    const span = (usable * text.split(" ").length) / totalWords;
    const start = cursor;
    const end = i === chunks.length - 1 ? Math.min(durationS, cursor + span) : cursor + span;
    cursor = end;
    return { id: newCueId(), start: round2(start), end: round2(Math.max(end, start + 0.05)), text };
  });
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function activeCue(cues: CaptionCue[], timeS: number): CaptionCue | null {
  // Latest-starting active cue wins when cues overlap (user-edited timings).
  let best: CaptionCue | null = null;
  for (const c of cues) {
    if (timeS >= c.start && timeS < c.end && (!best || c.start >= best.start)) best = c;
  }
  return best;
}

export function sortCues(cues: CaptionCue[]): CaptionCue[] {
  return [...cues].sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Clamp a cue into [0, duration] and keep end after start. */
export function clampCue(cue: CaptionCue, durationS: number): CaptionCue {
  const max = Number.isFinite(durationS) && durationS > 0 ? durationS : Math.max(cue.end || 0, 1);
  const start = Math.min(Math.max(0, Number.isFinite(cue.start) ? cue.start : 0), Math.max(0, max - 0.3));
  const end = Math.min(Math.max(start + 0.3, Number.isFinite(cue.end) ? cue.end : start + 0.3), max);
  return { ...cue, start: round2(start), end: round2(end), text: cue.text.trim() };
}

export function formatTimestamp(seconds: number, vtt = false): string {
  const totalMs = Math.round(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const sec = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  const sep = vtt ? "." : ",";
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(sec)}${sep}${pad(ms, 3)}`;
}

/** "-->" inside caption text would corrupt SRT/VTT cue parsing. */
export function escapeCueText(text: string): string {
  return text.trim().replace(/-->/g, "-- >");
}

export function cuesToSrt(cues: CaptionCue[]): string {
  return sortCues(cues)
    .filter((c) => c.text.trim())
    .map((c, i) => `${i + 1}\n${formatTimestamp(c.start)} --> ${formatTimestamp(c.end)}\n${escapeCueText(c.text)}\n`)
    .join("\n");
}

export function cuesToVtt(cues: CaptionCue[]): string {
  const body = sortCues(cues)
    .filter((c) => c.text.trim())
    .map((c) => `${formatTimestamp(c.start, true)} --> ${formatTimestamp(c.end, true)}\n${escapeCueText(c.text)}\n`)
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

/** Wrap caption text into at most `maxLines` lines of ~`maxChars`. */
export function wrapCaption(text: string, maxChars = 34, maxLines = 2): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean)
    .flatMap((w) => w.length > maxChars ? (w.match(new RegExp(`.{1,${maxChars}}`, "g")) ?? [w]) : [w]);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  // Merge overflow into the last allowed line instead of dropping words.
  return [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(" ")];
}

// --- Noise gate / EQ tuning -------------------------------------------------
// strength 0..100 from the slider. These are honest WebAudio filter settings:
// high-pass removes rumble/fan hum, a low-shelf cut thins background boom, a
// presence peak lifts speech clarity, and the gate mutes pauses where most
// background noise is heard. It cannot remove noise that overlaps speech the
// way a trained AI denoiser can — the UI says so.
export type CleanSettings = {
  highpassHz: number;
  lowShelfDb: number;
  presenceDb: number;
  presenceHz: number;
  gateThresholdRms: number;
  gateFloorGain: number;
  compressorThresholdDb: number;
  makeupGain: number;
};

export function cleanSettings(strength: number, voiceBoost = 50): CleanSettings {
  const s = Math.min(100, Math.max(0, strength)) / 100;
  const b = Math.min(100, Math.max(0, voiceBoost)) / 100;
  return {
    highpassHz: Math.round(60 + s * 90), // 60..150 Hz
    lowShelfDb: -(s * 10), // 0..-10 dB under 250 Hz
    presenceDb: 2 + b * 6, // +2..+8 dB around 3 kHz
    presenceHz: 3000,
    gateThresholdRms: 0.004 + s * 0.03, // pauses below this fade down
    gateFloorGain: Math.max(0.02, 0.35 - s * 0.33), // how quiet pauses get
    compressorThresholdDb: -18 - s * 10,
    makeupGain: 1 + b * 0.9,
  };
}

/** One gate step: smooth gain toward open (1) or floor based on RMS level.
 *  Attack is fast so speech starts are not clipped; release is slower so
 *  word endings are not chopped. */
export function gateGainStep(current: number, rms: number, settings: CleanSettings): number {
  const open = rms >= settings.gateThresholdRms;
  const target = open ? 1 : settings.gateFloorGain;
  const rate = open ? 0.55 : 0.08;
  return current + (target - current) * rate;
}

export function rmsOf(samples: ArrayLike<number>): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

// --- Export sizing / format ---------------------------------------------------
export function exportSize(videoW: number, videoH: number, maxEdge = MAX_EXPORT_EDGE): { width: number; height: number } {
  const w = Math.max(2, Math.round(videoW) || 720);
  const h = Math.max(2, Math.round(videoH) || 1280);
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { width: even(w * scale), height: even(h * scale) };
}

export const EXPORT_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
] as const;

export function pickExportMime(isSupported: (mime: string) => boolean): string | null {
  for (const mime of EXPORT_MIME_CANDIDATES) {
    try {
      if (isSupported(mime)) return mime;
    } catch {
      /* keep trying */
    }
  }
  return null;
}

export function extensionForMime(mime: string | null): string {
  return mime?.startsWith("video/mp4") ? "mp4" : "webm";
}

export function validateVideoFile(file: { type: string; size: number }): "ok" | "not-video" | "too-big" {
  if (!file.size) return "not-video";
  if (file.size > MAX_VIDEO_BYTES) return "too-big";
  if (file.type && !file.type.startsWith("video/")) return "not-video";
  return "ok";
}

// --- Export limits ------------------------------------------------------------
/** Hard cap: realtime export of longer videos risks OOM from held chunks. */
export const MAX_EXPORT_DURATION_S = 180;
export function clampExportDuration(durationS: number): number {
  if (!(durationS > 0)) return 0;
  return Math.min(durationS, MAX_EXPORT_DURATION_S);
}
export const MAX_EXPORT_VIDEO_BITRATE = 6_000_000;
/** Bitrate scaled by resolution and duration, capped at 6 Mbps and by a
 *  ~120 MB total budget so long exports do not exhaust phone memory. */
export function exportBitrate(width: number, height: number, durationS: number): number {
  const pixels = Math.max(1, width) * Math.max(1, height);
  const byResolution = Math.round(pixels * 30 * 0.14); // ~3.9 Mbps at 720p
  const byBudget = durationS > 0 ? Math.floor((120 * 1024 * 1024 * 8) / durationS) : MAX_EXPORT_VIDEO_BITRATE;
  return Math.max(600_000, Math.min(MAX_EXPORT_VIDEO_BITRATE, byResolution, byBudget));
}
/** roundRect path with fallback for older Safari/WebViews. */
export function roundedRectPath(
  ctx: Pick<CanvasRenderingContext2D, "beginPath" | "rect"> & { roundRect?: CanvasRenderingContext2D["roundRect"] },
  x: number, y: number, w: number, h: number, r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}
