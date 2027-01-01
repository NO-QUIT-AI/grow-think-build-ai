import { Capacitor } from "@capacitor/core";
import { AdMob } from "@capacitor-community/admob";

// AdMob (Android app only). Owner rule (2027-01-01): forced ad sirf
// download ke baad (har download par) aur coin mining start/claim kamyab
// honay ke baad. Time/task caps nahi; kaam ke beech, chat/call ya
// app open/exit par kabhi nahi. Mining/coins pehle milte hain, ad baad
// mein — reward ad dekhne par bandha nahi hai.
// Web par ye module kabhi plugin call nahi karta (native guard har jagah).
// Test: VITE_ADMOB_TEST=true (ya ?admob_test=1) -> Google demo units,
// warna asal units. Release se pehle flag check lazmi hai.

export const ADMOB_APP_ID = "ca-app-pub-2482034823952749~1060372129";

const REAL_UNITS = {
  banner: "ca-app-pub-2482034823952749/3494963774",
  interstitial: "ca-app-pub-2482034823952749/2736802916",
  rewarded: "ca-app-pub-2482034823952749/8854177564",
} as const;

// Google demo units — test build mein sirf yehi, invalid traffic se bachna hai.
const TEST_UNITS = {
  banner: "ca-app-pub-3940256099942544/9214589741",
  interstitial: "ca-app-pub-3940256099942544/1033173712",
  rewarded: "ca-app-pub-3940256099942544/5224354917",
} as const;

export function admobUnits(test: boolean) {
  return test ? TEST_UNITS : REAL_UNITS;
}

export function isAdMobTest(): boolean {
  const env = (import.meta.env as Record<string, string | undefined>)["VITE_ADMOB_TEST"];
  if (env === "true") return true;
  if (typeof window !== "undefined") {
    return new URLSearchParams(window.location.search).get("admob_test") === "1";
  }
  return false;
}

export function isNativeAdMob(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === "android" &&
    Capacitor.isPluginAvailable("AdMob")
  );
}

// Download-only rule: koi grace/task/time/daily cap nahi. Har completed
// download ek interstitial attempt hai; ad fill na ho to download rukta nahi.
export function shouldShowAdAfterDownload(): boolean {
  return true;
}

// Coin mining par bhi har kamyab start/claim ke baad ek ad attempt.
export function shouldShowAdAfterCoinMining(): boolean {
  return true;
}

// ---- Plugin wrapper ------------------------------------------------------
let initPromise: Promise<boolean> | null = null;
let interstitialReady = false;
let rewardedReady = false;
let interstitialLoad: Promise<boolean> | null = null;
let interstitialShowing = false;
let pendingInterstitialAds = 0;

function preloadInterstitial(): Promise<boolean> {
  if (interstitialReady) return Promise.resolve(true);
  if (!interstitialLoad) {
    interstitialLoad = (async () => {
      try {
        await AdMob.prepareInterstitial({
          adId: admobUnits(isAdMobTest()).interstitial,
          isTesting: isAdMobTest(),
        });
        interstitialReady = true;
      } catch {
        interstitialReady = false;
      } finally {
        interstitialLoad = null;
      }
      return interstitialReady;
    })();
  }
  return interstitialLoad;
}

async function waitForInterstitial(ms = 3000): Promise<boolean> {
  if (interstitialReady) return true;
  return Promise.race([
    preloadInterstitial(),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(interstitialReady), ms)),
  ]);
}

async function preloadRewarded(): Promise<void> {
  try {
    await AdMob.prepareRewardVideoAd({
      adId: admobUnits(isAdMobTest()).rewarded,
      isTesting: isAdMobTest(),
    });
    rewardedReady = true;
  } catch {
    rewardedReady = false;
  }
}

/** Consent (UMP) pehle, phir initialize, phir preload. Web par no-op. */
export function initAdMob(): Promise<boolean> {
  if (!isNativeAdMob()) return Promise.resolve(false);
  if (!initPromise) {
    initPromise = (async () => {
      try {
        let consent = await AdMob.requestConsentInfo();
        if (!consent.canRequestAds && consent.isConsentFormAvailable) {
          consent = await AdMob.showConsentForm();
        }
        if (!consent.canRequestAds) return false;
        await AdMob.initialize({ initializeForTesting: isAdMobTest() });
        void preloadInterstitial();
        void preloadRewarded();
        return true;
      } catch {
        return false;
      }
    })();
  }
  return initPromise;
}

/**
 * Sirf download ya coin mining start/claim kamyab honay ke baad bulao.
 * Har aisi action par ek attempt; koi 5/10-minute timer ya task cap
 * nahi. Ad ready na ho to thoda wait karke load try hota hai, phir
 * skip — file/mining/coins kabhi ad ki wajah se nahi rukte. Ad ke
 * doran doosri action ho to queue mein rehti hai aur agla ad tayyar
 * hotay hi dikhta hai.
 */
async function showInterstitialAttempt(): Promise<boolean> {
  if (!isNativeAdMob()) return false;
  if (interstitialShowing) {
    pendingInterstitialAds += 1;
    return true;
  }
  if (!(await initAdMob())) return false;
  let shownAny = false;
  do {
    if (!(await waitForInterstitial())) break;
    interstitialShowing = true;
    interstitialReady = false;
    try {
      await AdMob.showInterstitial();
      shownAny = true;
    } catch {
      break;
    } finally {
      interstitialShowing = false;
    }
    void preloadInterstitial();
    if (pendingInterstitialAds > 0) pendingInterstitialAds -= 1;
    else break;
  } while (true);
  void preloadInterstitial();
  return shownAny;
}

export async function showInterstitialAfterDownload(): Promise<boolean> {
  if (!shouldShowAdAfterDownload()) return false;
  return showInterstitialAttempt();
}

export async function showInterstitialAfterCoinMining(): Promise<boolean> {
  if (!shouldShowAdAfterCoinMining()) return false;
  return showInterstitialAttempt();
}

/** User ki marzi wala rewarded ad. Poora dekhe to reward item, warna null. */
export async function showRewardedAd(): Promise<{ type: string; amount: number } | null> {
  if (!isNativeAdMob()) return null;
  if (!(await initAdMob())) return null;
  if (!rewardedReady) await preloadRewarded();
  if (!rewardedReady) return null;
  try {
    rewardedReady = false;
    const reward = await AdMob.showRewardVideoAd();
    void preloadRewarded();
    return reward ? { type: reward.type, amount: reward.amount } : null;
  } catch {
    void preloadRewarded();
    return null;
  }
}
