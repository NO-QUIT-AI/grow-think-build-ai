import { useEffect } from "react";
import { isDownloadAnchor, isSameDownloadEvent } from "@/lib/download-ad";
import { injectWebAdTag } from "@/lib/web-ad-tag";

const EVT = "nqai-show-forced-ad";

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
  useEffect(() => {
    installDownloadAdHook();
    // Web par koi khaali "Advertisement" box nahi: Monetag tag OnClick
    // type ka hai, iframe box mein kabhi ad nahi banta tha (blank box,
    // zero earning). Download/coin-mining ke baad tag main page ke head
    // mein ek dafa load hota hai aur Monetag apne format mein ad
    // dikhata hai — tafseel src/lib/web-ad-tag.ts mein.
    const on = () => {
      try {
        injectWebAdTag();
      } catch {
        /* ad tag fail ho to download/mining kabhi nahi rukta */
      }
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return null;
}
