// Browser-only runner for Urdu Sunao.
//
// Urdu: Matcha-TTS + Vocos ONNX models (Apache-2.0) lazy-download hote hain
// sirf user ke opt-in (WiFi checkbox) ke baad, Cache Storage mein save ho
// jate hain, phir awaaz phone ke andar banti hai — text bahar nahi jata.
// ONNX runtime background-remover ki tarah pinned jsDelivr CDN se aata hai,
// single-thread WASM (site par cross-origin isolation nahi hai).
//
// English/Hindi/Arabic: phone/browser ki built-in speechSynthesis awaaz,
// $0, koi download nahi — lekin is awaaz ki file download nahi ho sakti.

import {
  URDU_TTS_MATCHA_URL,
  URDU_TTS_SAMPLE_RATE,
  URDU_TTS_VOCAB_URL,
  URDU_TTS_VOCOS_URL,
  chunkText,
  encodeUrduText,
  joinPcm,
  pcmToWav,
  pickBrowserVoice,
  vocosIstft,
} from "./urdu-sunao";

const ORT_VERSION = "1.31.1";
const ORT_CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MODEL_CACHE = "nqai-models-v1";

type OrtTensor = { data: Float32Array | BigInt64Array; dims: number[] };
type OrtSession = {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
};
type SunaoOrt = {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => unknown;
  InferenceSession: {
    create(model: ArrayBuffer, options: { executionProviders: string[] }): Promise<OrtSession>;
  };
};

type OrtWindow = Window & { ort?: SunaoOrt };

let ortPromise: Promise<SunaoOrt> | null = null;
let sessionsPromise: Promise<{ matcha: OrtSession; vocos: OrtSession; vocab: Record<string, number> }> | null = null;

function loadOrt(): Promise<SunaoOrt> {
  const w = window as unknown as OrtWindow;
  if (w.ort) return Promise.resolve(w.ort);
  ortPromise ??= new Promise<SunaoOrt>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${ORT_CDN}ort.wasm.min.js`;
    script.async = true;
    // CORS mode: warna cross-origin script ki har ghalti browser
    // "Script error." bana kar chhupa deta hai (health x1, wajah gayab).
    // jsDelivr ACAO:* deta hai, asal message/stack ab nazar aayega.
    script.crossOrigin = "anonymous";
    script.onload = () => {
      if (!w.ort) {
        reject(new Error("ort missing after load"));
        return;
      }
      w.ort.env.wasm.wasmPaths = ORT_CDN;
      w.ort.env.wasm.numThreads = 1;
      resolve(w.ort);
    };
    script.onerror = () => {
      ortPromise = null;
      reject(new Error("ort failed to load"));
    };
    document.head.appendChild(script);
  });
  return ortPromise;
}

async function fetchCached(
  url: string,
  onBytes?: (received: number, total: number) => void,
): Promise<ArrayBuffer> {
  const cache = "caches" in window ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const cached = cache ? await cache.match(url).catch(() => undefined) : undefined;
  if (cached) {
    const buffer = await cached.arrayBuffer();
    onBytes?.(buffer.byteLength, buffer.byteLength);
    return buffer;
  }
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`model fetch ${response.status}`);
  const total = Number(response.headers.get("content-length")) || 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onBytes?.(received, total);
  }
  const buffer = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  if (cache) {
    await cache
      .put(url, new Response(buffer.slice().buffer, { headers: { "content-type": "application/octet-stream" } }))
      .catch(() => undefined);
  }
  return buffer.buffer;
}

/** Urdu model pehle se phone par save hai? (WiFi checkbox ki zaroorat nahi phir) */
export async function urduModelCached(): Promise<boolean> {
  if (!("caches" in window)) return false;
  try {
    const cache = await caches.open(MODEL_CACHE);
    const [matcha, vocos] = await Promise.all([cache.match(URDU_TTS_MATCHA_URL), cache.match(URDU_TTS_VOCOS_URL)]);
    return Boolean(matcha && vocos);
  } catch {
    return false;
  }
}

async function getSessions(onProgress?: (percent: number) => void) {
  sessionsPromise ??= (async () => {
    const progress = new Map<string, { received: number; total: number }>();
    const report = () => {
      let received = 0;
      let total = 0;
      for (const p of progress.values()) {
        received += p.received;
        total += Math.max(p.total, p.received);
      }
      if (total > 0) onProgress?.(Math.min(100, Math.round((received / total) * 100)));
    };
    const fetchWithProgress = (url: string) =>
      fetchCached(url, (received, total) => {
        progress.set(url, { received, total });
        report();
      });
    const [ort, matchaBuf, vocosBuf, vocabBuf] = await Promise.all([
      loadOrt(),
      fetchWithProgress(URDU_TTS_MATCHA_URL),
      fetchWithProgress(URDU_TTS_VOCOS_URL),
      fetchWithProgress(URDU_TTS_VOCAB_URL),
    ]);
    const vocab = JSON.parse(new TextDecoder().decode(vocabBuf)) as Record<string, number>;
    const [matcha, vocos] = await Promise.all([
      ort.InferenceSession.create(matchaBuf, { executionProviders: ["wasm"] }),
      ort.InferenceSession.create(vocosBuf, { executionProviders: ["wasm"] }),
    ]);
    onProgress?.(100);
    return { matcha, vocos, vocab };
  })().catch((error: unknown) => {
    sessionsPromise = null;
    throw error;
  });
  return sessionsPromise;
}

/**
 * Urdu script text se voice-note WAV banao, poora phone ke andar.
 * `onProgress` pehli dafa ke ~63 MB download ka percent deta hai.
 */
export async function synthesizeUrduWav(
  urduScriptText: string,
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  const chunks = chunkText(urduScriptText);
  if (!chunks.length) throw new Error("empty text");
  const ort = await loadOrt();
  const { matcha, vocos, vocab } = await getSessions(onProgress);
  const parts: Float32Array[] = [];
  for (const chunk of chunks) {
    const ids = encodeUrduText(chunk, vocab);
    const matchaOut = await matcha.run({
      x: new ort.Tensor("int64", ids, [1, ids.length]),
      x_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor("float32", Float32Array.from([0.667, 1.0]), [2]),
    });
    const mel = matchaOut["mel"];
    const melLen = Number((matchaOut["mel_lengths"]?.data as BigInt64Array | undefined)?.[0] ?? mel?.dims[2] ?? 0);
    if (!mel || melLen <= 0) throw new Error("matcha output missing");
    const melFrames = mel.dims[2] ?? melLen;
    const melData = mel.data as Float32Array;
    const trimmed = new Float32Array(80 * melLen);
    for (let row = 0; row < 80; row++) {
      trimmed.set(melData.subarray(row * melFrames, row * melFrames + melLen), row * melLen);
    }
    const vocosOut = await vocos.run({
      mels: new ort.Tensor("float32", trimmed, [1, 80, melLen]),
    });
    const mag = vocosOut["mag"];
    const cos = vocosOut["x"];
    const sin = vocosOut["y"];
    if (!mag || !cos || !sin) throw new Error("vocos output missing");
    const frames = mag.dims[2] ?? 0;
    if (frames <= 0) throw new Error("vocos frames missing");
    parts.push(
      vocosIstft(mag.data as Float32Array, cos.data as Float32Array, sin.data as Float32Array, frames),
    );
  }
  const pcm = joinPcm(parts, URDU_TTS_SAMPLE_RATE);
  const wav = pcmToWav(pcm, URDU_TTS_SAMPLE_RATE);
  return new Blob([wav.buffer as ArrayBuffer], { type: "audio/wav" });
}

/** Browser awaaz available hai is language ke liye? */
export function browserVoiceAvailable(speechLang: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const voices = window.speechSynthesis.getVoices();
  // Kuch phones par voices dair se load hoti hain — khaali list par mana na karo.
  if (!voices.length) return true;
  return pickBrowserVoice(voices, speechLang) !== null;
}

/** Selected language mein phone ki awaaz se sunao. Rukne par stopBrowserVoice(). */
export function speakWithBrowserVoice(text: string, speechLang: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!("speechSynthesis" in window)) {
      reject(new Error("speechSynthesis unsupported"));
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const chunks = chunkText(text, 220);
    if (!chunks.length) {
      resolve();
      return;
    }
    let remaining = chunks.length;
    let settled = false;
    const voice = pickBrowserVoice(synth.getVoices(), speechLang);
    for (const chunk of chunks) {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = speechLang;
      if (voice) utterance.voice = voice;
      utterance.rate = 0.95;
      utterance.onend = () => {
        remaining -= 1;
        if (remaining <= 0 && !settled) {
          settled = true;
          resolve();
        }
      };
      utterance.onerror = (event) => {
        if (settled) return;
        if (event.error === "canceled" || event.error === "interrupted") {
          settled = true;
          resolve();
          return;
        }
        settled = true;
        reject(new Error(event.error || "speech failed"));
      };
      synth.speak(utterance);
    }
  });
}

export function stopBrowserVoice(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
