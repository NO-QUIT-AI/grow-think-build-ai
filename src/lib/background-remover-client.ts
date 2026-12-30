// Browser-only runner for the Background Remover.
//
// The ONNX runtime (onnxruntime-web, MIT) is lazy-loaded from a pinned
// jsDelivr CDN build only when the tool is first used, so it adds nothing
// to the app bundle. Its WASM binaries also come from that CDN folder
// (wasmPaths). The U2Netp model itself is served from our own site
// (public/models/u2netp.onnx, ~4.6 MB, Apache-2.0) and cached in the
// Cache Storage API after the first download, so repeat use is instant
// and works offline. Inference runs single-threaded WASM on the device:
// the photo is never uploaded anywhere.

import {
  MAX_IMAGE_FILE_BYTES,
  MAX_WORKING_DIMENSION,
  MODEL_INPUT_SIZE,
  MODEL_URL,
  applyMaskToRgba,
  capDimensions,
  normalizeMask,
  resizeMask,
  rgbaToModelInput,
} from "./background-remover";
import { cleanCutoutEdges } from "./background-merge";

const ORT_VERSION = "1.31.1";
const ORT_CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MODEL_CACHE = "nqai-models-v1";

type OrtTensor = { data: Float32Array };
type OrtSession = {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
};
type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
  InferenceSession: {
    create(model: ArrayBuffer, options: { executionProviders: string[] }): Promise<OrtSession>;
  };
};

declare global {
  interface Window {
    ort?: Ort;
  }
}

let ortPromise: Promise<Ort> | null = null;
let sessionPromise: Promise<OrtSession> | null = null;

function loadOrt(): Promise<Ort> {
  if (window.ort) return Promise.resolve(window.ort);
  ortPromise ??= new Promise<Ort>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${ORT_CDN}ort.wasm.min.js`;
    script.async = true;
    // CORS mode: warna cross-origin script ki har ghalti browser
    // "Script error." bana kar chhupa deta hai (health x1, wajah gayab).
    // jsDelivr ACAO:* deta hai, asal message/stack ab nazar aayega.
    script.crossOrigin = "anonymous";
    script.onload = () => {
      if (!window.ort) {
        reject(new Error("ort missing after load"));
        return;
      }
      window.ort.env.wasm.wasmPaths = ORT_CDN;
      // No cross-origin isolation on the site, so threads stay off.
      window.ort.env.wasm.numThreads = 1;
      resolve(window.ort);
    };
    script.onerror = () => {
      ortPromise = null;
      reject(new Error("ort failed to load"));
    };
    document.head.appendChild(script);
  });
  return ortPromise;
}

async function fetchModel(onProgress?: (percent: number) => void): Promise<ArrayBuffer> {
  const cache = "caches" in window ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const cached = cache ? await cache.match(MODEL_URL).catch(() => undefined) : undefined;
  if (cached) {
    onProgress?.(100);
    return cached.arrayBuffer();
  }
  const response = await fetch(MODEL_URL);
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
    if (total > 0) onProgress?.(Math.min(100, Math.round((received / total) * 100)));
  }
  const buffer = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  if (cache) {
    await cache
      .put(
        MODEL_URL,
        new Response(buffer.slice().buffer, {
          headers: { "content-type": "application/octet-stream" },
        }),
      )
      .catch(() => undefined);
  }
  onProgress?.(100);
  return buffer.buffer;
}

async function getSession(onProgress?: (percent: number) => void): Promise<OrtSession> {
  sessionPromise ??= (async () => {
    const [ort, model] = await Promise.all([loadOrt(), fetchModel(onProgress)]);
    return ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
  })().catch((error: unknown) => {
    sessionPromise = null;
    throw error;
  });
  return sessionPromise;
}

/** Natural size via an <img> probe: the browser reports dimensions
 *  from the header without us materialising a full-res bitmap, so we
 *  know the decode target (and never upscale a small photo). */
function probeDimensions(file: Blob): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? { width: img.naturalWidth, height: img.naturalHeight }
          : null,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Decode an image file capped at `max` px on the long side, resizing
 * during decode (createImageBitmap resize options) when the source
 * is larger than the cap, so a 48 MP phone photo never lands in
 * memory at full size. Falls back to a plain decode wherever resize
 * options are unsupported or return unexpected dimensions; callers
 * still cap on canvas. Caller must close() the bitmap.
 */
export async function decodeImageCapped(
  file: Blob,
  max: number = MAX_WORKING_DIMENSION,
): Promise<ImageBitmap> {
  const plain = () =>
    createImageBitmap(file, { imageOrientation: "from-image" }).catch(() =>
      createImageBitmap(file),
    );
  const natural = await probeDimensions(file).catch(() => null);
  if (!natural) return plain();
  const target = capDimensions(natural.width, natural.height, max);
  if (target.width === natural.width && target.height === natural.height) return plain();
  try {
    // Resize only the long edge and let the browser keep the aspect
    // ratio: asking for both dimensions could stretch an EXIF-rotated
    // photo in browsers whose natural size ignores orientation.
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
      ...(natural.width >= natural.height ? { resizeWidth: max } : { resizeHeight: max }),
      resizeQuality: "high",
    });
    if (Math.max(bitmap.width, bitmap.height) > max + 2) {
      bitmap.close();
      return plain();
    }
    return bitmap;
  } catch {
    return plain();
  }
}

export type CutoutResult = {
  /** Canvas holding the cut-out photo (transparent background). */
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
};

/**
 * Remove the background of an image file entirely on-device.
 * `onModelProgress` reports the one-time model download (0-100);
 * it is 100 immediately when the model is already cached.
 */
export async function removeBackground(
  file: Blob,
  onModelProgress?: (percent: number) => void,
): Promise<CutoutResult> {
  if (file.size > MAX_IMAGE_FILE_BYTES) throw new Error("image file too large");
  const bitmap = await decodeImageCapped(file);
  let width: number;
  let height: number;
  let work: HTMLCanvasElement;
  let workCtx: CanvasRenderingContext2D;
  let smallData: ImageData;
  try {
    ({ width, height } = capDimensions(bitmap.width, bitmap.height));
    work = document.createElement("canvas");
    work.width = width;
    work.height = height;
    const ctx = work.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("canvas unavailable");
    workCtx = ctx;
    workCtx.drawImage(bitmap, 0, 0, width, height);

    const small = document.createElement("canvas");
    small.width = MODEL_INPUT_SIZE;
    small.height = MODEL_INPUT_SIZE;
    const smallCtx = small.getContext("2d", { willReadFrequently: true });
    if (!smallCtx) throw new Error("canvas unavailable");
    smallCtx.drawImage(bitmap, 0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
    smallData = smallCtx.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
  } finally {
    // Source pixels now live on the work/model canvases; free the
    // decoded bitmap before the (slow) model download + inference.
    bitmap.close();
  }

  const [ort, session] = await Promise.all([loadOrt(), getSession(onModelProgress)]);
  const input = rgbaToModelInput(smallData.data, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
  const tensor = new ort.Tensor("float32", input, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]);
  const inputName = session.inputNames[0] ?? "input";
  const outputs = await session.run({ [inputName]: tensor });
  const rawMask = outputs[session.outputNames[0] ?? ""]?.data;
  if (!rawMask || rawMask.length < MODEL_INPUT_SIZE * MODEL_INPUT_SIZE) {
    throw new Error("model output missing");
  }
  const mask = resizeMask(
    normalizeMask(rawMask.slice(0, MODEL_INPUT_SIZE * MODEL_INPUT_SIZE)),
    MODEL_INPUT_SIZE,
    MODEL_INPUT_SIZE,
    width,
    height,
  );
  const imageData = workCtx.getImageData(0, 0, width, height);
  const cutout = cleanCutoutEdges(applyMaskToRgba(imageData.data, mask), width, height);
  workCtx.putImageData(new ImageData(cutout, width, height), 0, 0);
  return { canvas: work, width, height };
}
