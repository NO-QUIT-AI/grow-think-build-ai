// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import {
  chunkText,
  encodeUrduText,
  hasUrduScript,
  joinPcm,
  parseRomanToUrdu,
  pcmToWav,
  pickBrowserVoice,
  sunaoPlan,
  validSunaoInput,
  vocosIstft,
} from "./urdu-sunao";
import { toolsMenuTexts } from "@/i18n/tools-menu";
import { isGuestToolPath } from "./guest-tools";

describe("urdu-sunao selected language", () => {
  test("Urdu selected = on-device model, Roman needs script conversion", () => {
    expect(sunaoPlan("ur", "Assalam o alaikum")).toEqual({
      engine: "urdu-model", speechLang: "ur-PK", needsScriptConversion: true, downloadable: true,
    });
    expect(sunaoPlan("ur", "السلام علیکم").needsScriptConversion).toBe(false);
  });
  test("English/Hindi/Arabic selected = phone voice, Urdu kabhi force nahi", () => {
    expect(sunaoPlan("en", "Hello").speechLang).toBe("en-US");
    expect(sunaoPlan("hi", "नमस्ते").speechLang).toBe("hi-IN");
    expect(sunaoPlan("ar", "السلام عليكم").speechLang).toBe("ar-AE");
    for (const lang of ["en", "hi", "ar"] as const) {
      expect(sunaoPlan(lang, "kuch bhi").engine).toBe("browser-voice");
      expect(sunaoPlan(lang, "kuch bhi").downloadable).toBe(false);
    }
  });
  test("tool naam har selected language mein hai, guest khul sakta hai", () => {
    for (const lang of ["en", "ur", "hi", "ar"] as const) {
      expect(toolsMenuTexts(lang).tools["urdu-sunao"].length).toBeGreaterThan(2);
    }
    expect(isGuestToolPath("/urdu-sunao")).toBe(true);
  });
});

describe("urdu-sunao text", () => {
  test("script pehchan + input limits", () => {
    expect(hasUrduScript("دکان کھلے گی")).toBe(true);
    expect(hasUrduScript("dukaan khulegi")).toBe(false);
    expect(validSunaoInput(" ok ")).toBe("ok");
    expect(validSunaoInput("a")).toBeNull();
    expect(validSunaoInput("x".repeat(1001))).toBeNull();
    expect(validSunaoInput(42)).toBeNull();
  });
  test("Roman conversion parse: sirf Urdu script, Devanagari reject", () => {
    expect(parseRomanToUrdu('{"urdu":"دکان صبح نو بجے کھلے گی۔"}')).toBe("دکان صبح نو بجے کھلے گی۔");
    expect(parseRomanToUrdu('{"urdu":"दुकान खुलेगी"}')).toBeNull();
    expect(parseRomanToUrdu('{"urdu":"shop opens"}')).toBeNull();
    expect(parseRomanToUrdu("no json")).toBeNull();
  });
  test("chunking jumle nahi torta, lambay jumle kaat deta hai", () => {
    expect(chunkText("Pehla jumla. Dusra jumla!")).toEqual(["Pehla jumla. Dusra jumla!"]);
    const long = chunkText(`${"lafz ".repeat(80).trim()}.`, 100);
    expect(long.length).toBeGreaterThan(1);
    expect(long.every((c) => c.length <= 101)).toBe(true);
    expect(chunkText("   ")).toEqual([]);
    expect(chunkText("دکان کھلے گی۔ بچے پڑھیں گے۔")).toEqual(["دکان کھلے گی۔ بچے پڑھیں گے۔"]);
  });
  test("encode: blank interspersed, unknown = space", () => {
    const vocab = { " ": 17, "ا": 100, "ب": 101 };
    expect([...encodeUrduText("ابx", vocab)]).toEqual([0n, 100n, 0n, 101n, 0n, 17n, 0n]);
  });
});

describe("urdu-sunao audio math", () => {
  test("ISTFT silence = silence, sahi lambai", () => {
    const frames = 10;
    const zeros = new Float32Array(513 * frames);
    const pcm = vocosIstft(zeros, zeros, zeros, frames);
    expect(pcm.length).toBe(256 * (frames - 1));
    expect(Math.max(...pcm.map(Math.abs))).toBe(0);
  });
  test("ISTFT ek frequency se awaaz banti hai, clipping nahi", () => {
    const frames = 40;
    const mag = new Float32Array(513 * frames);
    const cos = new Float32Array(513 * frames);
    const sin = new Float32Array(513 * frames);
    // Bin 20 (~430 Hz), har frame mein phase aage badhta hua.
    for (let f = 0; f < frames; f++) {
      const phase = (2 * Math.PI * 20 * 256 * f) / 1024;
      mag[20 * frames + f] = 8;
      cos[20 * frames + f] = Math.cos(phase);
      sin[20 * frames + f] = Math.sin(phase);
    }
    const pcm = vocosIstft(mag, cos, sin, frames);
    const peak = Math.max(...pcm.map(Math.abs));
    const rms = Math.sqrt(pcm.reduce((n, v) => n + v * v, 0) / pcm.length);
    expect(peak).toBeGreaterThan(0.005);
    expect(peak).toBeLessThan(0.2);
    expect(rms).toBeGreaterThan(0.001);
  });
  test("joinPcm pause + WAV header", () => {
    const joined = joinPcm([new Float32Array([0.5, -0.5]), new Float32Array([0.25])], 1000, 0.01);
    expect(joined.length).toBe(2 + 10 + 1);
    const wav = pcmToWav(new Float32Array([0, 0.5, -1, 2]), 22050);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    const view = new DataView(wav.buffer);
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getInt16(44 + 2, true)).toBe(16384);
    expect(view.getInt16(44 + 6, true)).toBe(32767); // clamp
  });
  test("browser voice selection exact phir prefix", () => {
    const voices = [{ lang: "en-GB" }, { lang: "ar-EG" }, { lang: "hi-IN" }];
    expect(pickBrowserVoice(voices, "hi-IN")?.lang).toBe("hi-IN");
    expect(pickBrowserVoice(voices, "ar-AE")?.lang).toBe("ar-EG");
    expect(pickBrowserVoice(voices, "ur-PK")).toBeNull();
    expect(pickBrowserVoice([], "en-US")).toBeNull();
  });
});
