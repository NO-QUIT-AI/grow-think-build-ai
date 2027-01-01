import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { isDownloadAnchor, isSameDownloadEvent } from "@/lib/download-ad";

const EVT = "nqai-show-forced-ad";
const tag = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;overflow:hidden;background:transparent"><script src="https://quge5.com/88/tag.min.js" data-zone="11875406" async data-cfasync="false"><\/script></body></html>`;

/**
 * Owner rule (2027-01-01): forced ad SIRF download ke baad (har download
 * par) aur coin mining start/claim kamyab honay ke baad. Koi timer/task
 * cap nahi, aur action se pehle ad kabhi nahi — file/mining/coins pehle,
 * ad us ke baad.
 * Native Android app mein AdMob interstitial; third-party web tag app ke
 * andar kabhi nahi (double network + policy risk). Web par purana tag.
 */
function showForcedAd(kind: "download" | "coin-mining") {
  if (typeof window === "undefined") return;
  // Action ko pehle mukammal honay do, phir ad.
  window.setTimeout(() => {
    void (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.isNativePlatform()) {
          const admob = await import("@/lib/admob");
          if (kind === "coin-mining") await admob.showInterstitialAfterCoinMining();
          else await admob.showInterstitialAfterDownload();
          return;
        }
      } catch {
        return; // native check fail ho to app mein web tag kabhi nahi
      }
      window.dispatchEvent(new Event(EVT));
    })();
  }, 600);
}

export function showAdAfterDownload() {
  showForcedAd("download");
}

export function showAdAfterCoinMining() {
  showForcedAd("coin-mining");
}

let downloadHookInstalled = false;
let lastProgrammaticAnchor: object | null = null;
let lastProgrammaticAt = 0;

/**
 * App ke tamam download raste ek jagah se pakro: visible a[download]
 * click bhi, aur code se bana kar a.click() kiya gaya anchor bhi
 * (CV/logo/invoice/passport/data-table waghera sab yahi karte hain).
 * Ek hi click do dafa count nahi hota; har alag download count hota hai.
 */
function installDownloadAdHook() {
  if (downloadHookInstalled || typeof document === "undefined") return;
  downloadHookInstalled = true;

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[download]") as HTMLAnchorElement | null;
      if (!anchor || !isDownloadAnchor(anchor)) return;
      if (isSameDownloadEvent(lastProgrammaticAnchor, lastProgrammaticAt, anchor, Date.now())) return;
      showAdAfterDownload();
    },
    true,
  );

  const originalClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    const isDownload = isDownloadAnchor(this);
    originalClick.call(this);
    if (isDownload) {
      lastProgrammaticAnchor = this;
      lastProgrammaticAt = Date.now();
      showAdAfterDownload();
    }
  };
}

export function RewardAdHost() {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  useEffect(() => {
    installDownloadAdHook();
    const on = () => {
      setKey((k) => k + 1);
      setOpen(true);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  if (!open) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-[320px] max-w-[92vw] -translate-x-1/2 rounded-xl border border-border bg-card p-2.5 shadow-lg">
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground">Advertisement</p>
        <button aria-label="Close ad" onClick={() => setOpen(false)} className="rounded p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <iframe
        key={key}
        title="Advertisement"
        srcDoc={tag}
        sandbox="allow-scripts allow-same-origin"
        scrolling="no"
        className="block h-[250px] w-full border-0"
      />
    </div>
  );
}
