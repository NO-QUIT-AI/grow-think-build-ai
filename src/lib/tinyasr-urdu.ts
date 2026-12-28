// TinyASR Urdu voice-to-text (opt-in, on-device).
//
// Engine + model: dkaraush/tinyasr, GPL-3.0-or-later (incl. model files).
// Nothing downloads until the user opts in and confirms WiFi (~30 MB model
// + ~2 MB VAD/WASM, cached on the phone afterwards). Audio never leaves
// the device. Language code is forced to "ur" (Nastaliq script); the same
// pack's Hindi/Marathi codes are never used. Browser speech recognition
// stays as the fallback when this is off or fails.
//
// Flag: VITE_TINYASR_URDU=true enables the UI at publish time; ?tinyasr=1
// enables it for a single test visit. Default off.

export const TINYASR_BASE = "https://dkaraush.github.io/tinyasr";
export const TINYASR_WASM_URL = `${TINYASR_BASE}/web/tinyasr.wasm`;
export const TINYASR_MODEL_URL = `${TINYASR_BASE}/models/hi-mr-ur.tzf.gz`;
export const TINYASR_VAD_URL = `${TINYASR_BASE}/models/silero_vad.onnx.gz`;
export const TINYASR_LANG = "ur"; // forced: Nastaliq, never hi/mr codes
export const TINYASR_DOWNLOAD_MB = 32;

export const TINYASR_GPL_NOTICE =
  "Urdu voice engine: TinyASR by dkaraush, GPL-3.0-or-later. Source: https://github.com/dkaraush/tinyasr — NO QUIT AI source: https://github.com/NO-QUIT-AI/grow-think-build-ai";

export function tinyAsrEnabled(search = ""): boolean {
  const env = (import.meta.env as Record<string, string | undefined>)["VITE_TINYASR_URDU"];
  if (env === "true") return true;
  return /(?:^|[?&])tinyasr=1(?:&|$)/.test(search);
}

// English loanwords the Urdu model hears wrong (seen in 2026-12-28 test).
const LOANWORDS: Record<string, string> = {
  "ون وائز": "انوائس",
  "ان وائس": "انوائس",
  "سیوی": "سی وی",
  "واٹس اپ": "واٹس ایپ",
  "وٹس اپ": "واٹس ایپ",
  "آرڈرر": "آرڈر",
};

export function fixUrduLoanwords(text: string): string {
  let out = text;
  for (const [wrong, right] of Object.entries(LOANWORDS)) {
    out = out.split(wrong).join(right);
  }
  return out.replace(/\s+/g, " ").trim();
}

// Extract plain text from TinyASR session events (commit/partial words).
export function tinyAsrEventsToText(events: unknown): string {
  if (!Array.isArray(events)) return "";
  const parts: string[] = [];
  for (const ev of events as Array<Record<string, unknown>>) {
    if (typeof ev?.text === "string") parts.push(ev.text);
    const words = ev?.words ?? ev?.open;
    if (Array.isArray(words)) {
      for (const w of words as Array<Record<string, unknown> | string>) {
        if (typeof w === "string") parts.push(w);
        else if (typeof w?.text === "string") parts.push(w.text);
        else if (typeof w?.word === "string") parts.push(w.word);
      }
    }
  }
  return fixUrduLoanwords(parts.join(" "));
}

// Single-thread worker: own glue around the upstream WASM exports
// (tinyasr_alloc/load/session_new/session_push/session_finish).
const WORKER_SRC = `
let x=null, MEM=null, model=0, session=0;
const mem=()=>new Uint8Array(MEM.buffer);
function str(p){if(!p)return "";const m=mem();let e=p;while(m[e])e++;return new TextDecoder().decode(m.slice(p,e));}
function put(b){const p=x.tinyasr_alloc(b.length);mem().set(b,p);return[p,b.length];}
async function gunzip(buf){
  if(typeof DecompressionStream==="undefined")return buf;
  const s=new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(s).arrayBuffer();
}
onmessage=async(ev)=>{
  const m=ev.data;
  try{
    if(m.type==="init"){
      const [wasm,modelBuf,vadBuf]=await Promise.all([m.wasm,m.model,m.vad].map(async u=>{
        const r=await fetch(u); if(!r.ok)throw new Error("download "+r.status+" "+u);
        return await r.arrayBuffer();
      }));
      x=new WebAssembly.Instance(new WebAssembly.Module(wasm),{env:{now:()=>performance.now()/1000}}).exports;
      MEM=x.memory;
      const a=put(new Uint8Array(await gunzip(modelBuf)));
      const v=put(new Uint8Array(await gunzip(vadBuf)));
      const err=x.tinyasr_alloc(256);
      model=x.tinyasr_load(a[0],a[1],v[0],v[1],err,256);
      const e=str(err); x.tinyasr_dealloc(err,256);
      x.tinyasr_dealloc(a[0],a[1]); x.tinyasr_dealloc(v[0],v[1]);
      if(!model)throw new Error(e||"model load failed");
      postMessage({type:"ready"});
    }else if(m.type==="transcribe"){
      const langBytes=new TextEncoder().encode(m.lang+"\\0");
      const l=put(langBytes); const err=x.tinyasr_alloc(512); mem()[err]=0;
      session=x.tinyasr_session_new(model,l[0],x.tinyasr_clock(),1,0,err,512);
      const e=str(err); x.tinyasr_dealloc(err,512); x.tinyasr_dealloc(l[0],l[1]);
      if(!session)throw new Error(e||"session failed");
      const pcm=new Float32Array(m.pcm); const events=[];
      for(let off=0;off<pcm.length;off+=16000){
        const chunk=pcm.subarray(off,Math.min(off+16000,pcm.length));
        const p=x.tinyasr_alloc(chunk.length*4);
        new Float32Array(MEM.buffer,p,chunk.length).set(chunk);
        const r=x.tinyasr_session_push(session,p,chunk.length);
        x.tinyasr_dealloc(p,chunk.length*4);
        if(r)events.push(...JSON.parse(str(r)||"[]"));
      }
      const fin=x.tinyasr_session_finish(session);
      if(fin)events.push(...JSON.parse(str(fin)||"[]"));
      x.tinyasr_session_free(session); session=0;
      postMessage({type:"done",events});
    }
  }catch(err){postMessage({type:"error",text:String(err&&err.message||err)});}
};
`;

export type TinyAsrStatus = "downloading" | "ready" | "listening" | "thinking";

let workerPromise: Promise<Worker> | null = null;

function getWorker(onStatus?: (s: TinyAsrStatus) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
      const worker = new Worker(url);
      onStatus?.("downloading");
      worker.onmessage = (ev) => {
        if (ev.data?.type === "ready") resolve(worker);
        else if (ev.data?.type === "error") reject(new Error(ev.data.text));
      };
      worker.onerror = () => reject(new Error("TinyASR worker failed"));
      worker.postMessage({
        type: "init",
        wasm: TINYASR_WASM_URL,
        model: TINYASR_MODEL_URL,
        vad: TINYASR_VAD_URL,
      });
    }).catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

function resampleTo16k(input: Float32Array, fromRate: number): Float32Array {
  if (fromRate === 16000) return input;
  const ratio = fromRate / 16000;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) out[i] = input[Math.floor(i * ratio)] ?? 0;
  return out;
}

/** Record from mic until stop() is called, then transcribe on-device. */
export async function recordUrduOnce(
  onStatus?: (s: TinyAsrStatus) => void,
): Promise<{ stop: () => Promise<string> }> {
  const worker = await getWorker(onStatus);
  onStatus?.("ready");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  processor.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  source.connect(processor);
  processor.connect(ctx.destination);
  onStatus?.("listening");

  return {
    stop: async () => {
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const rate = ctx.sampleRate;
      await ctx.close();
      onStatus?.("thinking");
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const joined = new Float32Array(total);
      let off = 0;
      for (const c of chunks) {
        joined.set(c, off);
        off += c.length;
      }
      const pcm = resampleTo16k(joined, rate);
      const events = await new Promise<unknown>((resolve, reject) => {
        worker.onmessage = (ev) => {
          if (ev.data?.type === "done") resolve(ev.data.events);
          else if (ev.data?.type === "error") reject(new Error(ev.data.text));
        };
        worker.postMessage({ type: "transcribe", lang: TINYASR_LANG, pcm: pcm.buffer }, [pcm.buffer]);
      });
      return tinyAsrEventsToText(events);
    },
  };
}
