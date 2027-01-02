import { useCallback, useEffect, useState } from "react";
import { isDownloadAnchor, isSameDownloadEvent } from "@/lib/download-ad";
import { MONETAG_DIRECT_LINK_URL, webAdCopy, type WebAdKind } from "@/lib/web-ad-tag";
import { useLanguage } from "@/i18n/LanguageContext";

const EVT = "nqai-show-forced-ad";

/**
 * Owner rule (2027-01-01): forced ad SIRF download ke baad (har download
 * par) aur coin mining start/claim kamyab honay ke baad. Koi timer/task
 * cap nahi, aur action se pehle ad kabhi nahi — file/mining/coins pehle,
 * ad us ke baad.
 * Native Android app mein AdMob interstitial; third-party web ad app ke
 * andar kabhi nahi (double network + policy risk). Web par Monetag
 * Direct Link wali ad-screen (web-ad-tag.ts mein wajah).
 */
function showForcedAd(kind: WebAdKind) {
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
        return; // native check fail ho to app mein web ad kabhi nahi
      }
      window.dispatchEvent(new CustomEvent<WebAdKind>(EVT, { detail: kind }));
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
  const { lang } = useLanguage();
  // Har download/coin-mining ki apni ad-screen queue mein: screen khuli
  // ho aur doosra download ho jaye to woh bhi baad mein aayegi.
  const [queue, setQueue] = useState<WebAdKind[]>([]);
  const kind = queue[0] ?? null;

  useEffect(() => {
    installDownloadAdHook();
    const on = (event: Event) => {
      const detail = (event as CustomEvent<WebAdKind>).detail;
      setQueue((q) => [...q, detail === "coin-mining" ? "coin-mining" : "download"]);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);

  const close = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => {
    if (!kind) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kind, close]);

  if (!kind) return null;
  const copy = webAdCopy(lang, kind);

  // Safed screen, saaf kaala text (2027-01-02 readability rule) — theme
  // ke dark rangon par bharosa nahi, rang yahin pakke likhe hain.
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.sponsoredLabel}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0,0,0,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          background: "#ffffff",
          color: "#111111",
          borderRadius: 16,
          maxWidth: 420,
          width: "100%",
          padding: 24,
          boxShadow: "0 12px 40px rgba(0,0,0,0.35)",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 12, letterSpacing: 1, color: "#666666", textTransform: "uppercase" }}>
          {copy.sponsoredLabel}
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: "10px 0 8px", color: "#111111" }}>
          {copy.title}
        </h2>
        <p style={{ fontSize: 15, lineHeight: 1.55, color: "#222222", margin: "0 0 20px" }}>
          {copy.body}
        </p>
        <a
          href={MONETAG_DIRECT_LINK_URL}
          target="_blank"
          rel="noopener noreferrer sponsored nofollow"
          onClick={close}
          style={{
            display: "block",
            background: "#0a7d4f",
            color: "#ffffff",
            fontSize: 17,
            fontWeight: 700,
            borderRadius: 12,
            padding: "14px 20px",
            textDecoration: "none",
          }}
        >
          {copy.continueLabel}
        </a>
        <button
          type="button"
          onClick={close}
          style={{
            marginTop: 12,
            background: "#ffffff",
            color: "#111111",
            border: "1px solid #cccccc",
            fontSize: 15,
            borderRadius: 12,
            padding: "10px 20px",
            cursor: "pointer",
            width: "100%",
          }}
        >
          {copy.closeLabel}
        </button>
      </div>
    </div>
  );
}
