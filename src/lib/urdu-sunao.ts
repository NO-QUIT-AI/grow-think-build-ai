// Urdu Sunao / Sunao: likha hua text awaaz mein suno.
//
// Language hamesha user ki selected language hoti hai (owner rule
// 2026-12-30: "all language as per users select"):
// - Urdu: on-device Matcha-TTS model (riddleswan/urdu-voice, Apache-2.0),
//   opt-in ~63 MB WiFi download, phir cache/offline, voice-note download.
//   Roman Urdu pehle Urdu script mein badalta hai (free AI, server route).
// - English/Hindi/Arabic: phone/browser ki built-in awaazein ($0, koi
//   download nahi; quality phone par depend karti hai, download nahi hota).
// Har language ki barabar offline quality ka wada nahi hai.

import type { Lang } from "@/i18n/translations";

export const URDU_TTS_BASE = "https://huggingface.co/riddleswan/urdu-voice/resolve/main";
export const URDU_TTS_MATCHA_URL = `${URDU_TTS_BASE}/matcha_tts.wfp16.onnx`;
export const URDU_TTS_VOCOS_URL = `${URDU_TTS_BASE}/vocos.wfp16.onnx`;
export const URDU_TTS_VOCAB_URL = `${URDU_TTS_BASE}/vocab.json`;
export const URDU_TTS_DOWNLOAD_MB = 63;
export const URDU_TTS_SAMPLE_RATE = 22050;
export const URDU_TTS_CREDIT =
  "Urdu voice: Matcha-TTS (AhsanTalal) + Vocos (BSC-LT), Apache-2.0, via riddleswan/urdu-voice. Credit: https://huggingface.co/riddleswan/urdu-voice";

export type SunaoPlan =
  | { engine: "urdu-model"; speechLang: "ur-PK"; needsScriptConversion: boolean; downloadable: true }
  | { engine: "browser-voice"; speechLang: string; needsScriptConversion: false; downloadable: false };

const BROWSER_SPEECH_LANG: Record<Exclude<Lang, "ur">, string> = {
  en: "en-US",
  hi: "hi-IN",
  ar: "ar-AE",
};

const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** True jab text mein Urdu/Arabic script ke haroof hon. */
export function hasUrduScript(text: string): boolean {
  return ARABIC_SCRIPT.test(text);
}

/** Selected language ke hisaab se engine ka faisla — kabhi Urdu force nahi. */
export function sunaoPlan(lang: Lang, text: string): SunaoPlan {
  if (lang === "ur") {
    return {
      engine: "urdu-model",
      speechLang: "ur-PK",
      needsScriptConversion: !hasUrduScript(text),
      downloadable: true,
    };
  }
  return {
    engine: "browser-voice",
    speechLang: BROWSER_SPEECH_LANG[lang],
    needsScriptConversion: false,
    downloadable: false,
  };
}

export function validSunaoInput(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 2 && t.length <= 1000 ? t : null;
}

/** Roman Urdu -> Urdu script conversion (server free AI). Sirf script, koi lecture nahi. */
export const ROMAN_TO_URDU_SYSTEM = `Tum Roman Urdu ko Urdu script (Nastaliq) mein badalne wale helper ho.
User Roman Urdu (ya mili-juli Roman/English) likhega. Sirf JSON return karo, koi markdown nahi: {"urdu":"..."}
urdu: wahi baat saaf Urdu script mein, matlab bilkul wahi, kuch add ya kam nahi. Naam, number aur English lafz (masalan WhatsApp, invoice) Urdu script mein hi likho jaise bole jate hain.
Hindi/Devanagari kabhi nahi. Koi explanation, koi sawal nahi — sirf Urdu script wali baat.`;

export function parseRomanToUrdu(text: string): string | null {
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const p = JSON.parse(json) as Record<string, unknown>;
    const urdu = typeof p["urdu"] === "string" ? p["urdu"].trim().slice(0, 1200) : "";
    if (!urdu || !hasUrduScript(urdu) || /[\u0900-\u097F]/.test(urdu)) return null;
    return urdu;
  } catch {
    return null;
  }
}

/** Lambay text ko jumlon ke hisaab se chhote tukron mein todo (model/browser dono ke liye). */
export function chunkText(text: string, maxChars = 180): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?؟۔\n]+[.!?؟۔]?/g) ?? [clean];
  const chunks: string[] = [];
  let current = "";
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      push();
      let rest = sentence;
      while (rest.length > maxChars) {
        let cut = rest.lastIndexOf(" ", maxChars);
        if (cut < maxChars * 0.4) cut = maxChars;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) current = rest;
      continue;
    }
    if (current && current.length + 1 + sentence.length > maxChars) push();
    current = current ? `${current} ${sentence}` : sentence;
  }
  push();
  return chunks;
}

/** Matcha grapheme encoding: har harf ka id, beech mein blank (0). Unknown -> space. */
export function encodeUrduText(text: string, vocab: Record<string, number>): BigInt64Array {
  const spaceId = vocab[" "] ?? 17;
  const ids = [...text].map((ch) => vocab[ch] ?? spaceId);
  const out = new BigInt64Array(ids.length * 2 + 1);
  ids.forEach((id, i) => {
    out[i * 2 + 1] = BigInt(id);
  });
  return out;
}

// --- Vocos ISTFT (n_fft 1024, hop 256) — prototype synth.py ka JS version ---

function fftInverse(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI) / len; // inverse: positive exponent
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1;
      let cwi = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = i + k + len / 2;
        const vr = re[b]! * cwr - im[b]! * cwi;
        const vi = re[b]! * cwi + im[b]! * cwr;
        re[b] = re[a]! - vr;
        im[b] = im[a]! - vi;
        re[a] = re[a]! + vr;
        im[a] = im[a]! + vi;
        const nextWr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr;
        cwr = nextWr;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    re[i] = re[i]! / n;
    im[i] = im[i]! / n;
  }
}

/**
 * Vocos head (mag + cos/sin phase, [513, frames] row-major) se PCM banao.
 * Periodic Hann window, overlap-add, center padding trim — bilkul prototype jaisa.
 */
export function vocosIstft(
  mag: Float32Array,
  cos: Float32Array,
  sin: Float32Array,
  frames: number,
  nFft = 1024,
  hop = 256,
): Float32Array {
  const freqs = nFft / 2 + 1;
  const win = new Float64Array(nFft);
  for (let i = 0; i < nFft; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nFft);
  const outLen = nFft + hop * Math.max(0, frames - 1);
  const out = new Float64Array(outLen);
  const norm = new Float64Array(outLen);
  const re = new Float64Array(nFft);
  const im = new Float64Array(nFft);
  for (let f = 0; f < frames; f++) {
    for (let k = 0; k < freqs; k++) {
      const idx = k * frames + f;
      const m = mag[idx] ?? 0;
      re[k] = m * (cos[idx] ?? 0);
      im[k] = m * (sin[idx] ?? 0);
    }
    for (let k = 1; k < freqs - 1; k++) {
      re[nFft - k] = re[k]!;
      im[nFft - k] = -im[k]!;
    }
    fftInverse(re, im);
    const start = f * hop;
    for (let i = 0; i < nFft; i++) {
      out[start + i] = out[start + i]! + re[i]! * win[i]!;
      norm[start + i] = norm[start + i]! + win[i]! * win[i]!;
    }
  }
  const trim = nFft / 2;
  const result = new Float32Array(Math.max(0, outLen - 2 * trim));
  for (let i = 0; i < result.length; i++) {
    const idx = i + trim;
    result[i] = norm[idx]! > 1e-10 ? out[idx]! / norm[idx]! : 0;
  }
  return result;
}

/** PCM tukre jodo, beech mein chhota pause. */
export function joinPcm(parts: Float32Array[], sampleRate: number, pauseSeconds = 0.35): Float32Array {
  const pause = Math.round(sampleRate * pauseSeconds);
  const total = parts.reduce((n, p) => n + p.length, 0) + pause * Math.max(0, parts.length - 1);
  const out = new Float32Array(total);
  let offset = 0;
  parts.forEach((part, i) => {
    out.set(part, offset);
    offset += part.length;
    if (i < parts.length - 1) offset += pause;
  });
  return out;
}

/** 16-bit mono WAV bytes (voice note download ke liye). */
export function pcmToWav(pcm: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const view = new DataView(bytes.buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeText(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const sample = Math.max(-1, Math.min(1, pcm[i] ?? 0));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  return bytes;
}

/** Browser voices mein se selected language ki sab se qareebi awaaz chuno. */
export function pickBrowserVoice<T extends { lang: string; default?: boolean }>(
  voices: T[],
  speechLang: string,
): T | null {
  if (!voices.length) return null;
  const wanted = speechLang.toLowerCase();
  const prefix = wanted.split("-")[0]!;
  return (
    voices.find((v) => v.lang.toLowerCase() === wanted) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ??
    voices.find((v) => v.lang.toLowerCase() === prefix) ??
    null
  );
}
