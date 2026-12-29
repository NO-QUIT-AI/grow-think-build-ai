import { Capacitor } from "@capacitor/core";
import { AdMob, BannerAdPosition, BannerAdSize } from "@capacitor-community/admob";

// AdMob (Android app only). Owner rule: ads kabhi kabhi — kaam khatam /
// download ke baad. Kaam ke beech, chat/call, app open/exit par kabhi nahi.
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

// ---- Frequency caps (pure, tested) -------------------------------------
export type AdCapState = {
  totalTasks: number;
  tasksSinceAd: number;
  shownToday: number;
  day: string; // YYYY-MM-DD local
  lastShownAt: number; // epoch ms, 0 = kabhi nahi
};

export const AD_CAPS = {
  graceTasks: 3, // pehle 3 completed tasks: koi interstitial nahi
  tasksPerAd: 3, // us ke baad max 1 ad per 3 completed tasks
  minGapMs: 3 * 60_000, // do ads ke beech kam se kam 3 minute
  maxPerDay: 4,
} as const;

export function emptyCapState(day: string): AdCapState {
  return { totalTasks: 0, tasksSinceAd: 0, shownToday: 0, day, lastShownAt: 0 };
}

export function localDay(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Ek task khatam hua — state update + kya ab interstitial dikhana hai. */
export function recordTaskFinish(
  prev: AdCapState,
  now: number,
): { state: AdCapState; show: boolean } {
  const day = localDay(now);
  const state: AdCapState = {
    ...prev,
    day,
    shownToday: prev.day === day ? prev.shownToday : 0,
    totalTasks: prev.totalTasks + 1,
    tasksSinceAd: prev.tasksSinceAd + 1,
  };
  const show =
    state.totalTasks > AD_CAPS.graceTasks &&
    state.tasksSinceAd >= AD_CAPS.tasksPerAd &&
    state.shownToday < AD_CAPS.maxPerDay &&
    now - state.lastShownAt >= AD_CAPS.minGapMs;
  return { state, show };
}

export function markInterstitialShown(prev: AdCapState, now: number): AdCapState {
  const day = localDay(now);
  return {
    ...prev,
    day,
    shownToday: (prev.day === day ? prev.shownToday : 0) + 1,
    tasksSinceAd: 0,
    lastShownAt: now,
  };
}

const CAP_KEY = "nqai-admob-caps-v1";

function loadCaps(): AdCapState {
  try {
    const raw = localStorage.getItem(CAP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdCapState>;
      return { ...emptyCapState(localDay(Date.now())), ...parsed };
    }
  } catch {
    /* storage band ho to caps memory mein hi rahenge */
  }
  return emptyCapState(localDay(Date.now()));
}

function saveCaps(state: AdCapState) {
  try {
    localStorage.setItem(CAP_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

// ---- Plugin wrapper ------------------------------------------------------
let initPromise: Promise<boolean> | null = null;
let interstitialReady = false;
let rewardedReady = false;

async function preloadInterstitial(): Promise<void> {
  try {
    await AdMob.prepareInterstitial({
      adId: admobUnits(isAdMobTest()).interstitial,
      isTesting: isAdMobTest(),
    });
    interstitialReady = true;
  } catch {
    interstitialReady = false;
  }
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
 * Kaam khatam / download ke baad bulao. Caps ke andar ho aur ad ready ho
 * tabhi dikhega; ready na ho to skip — user ko kabhi wait nahi karwana.
 */
export async function maybeShowInterstitialAfterTask(): Promise<boolean> {
  if (!isNativeAdMob()) return false;
  const { state, show } = recordTaskFinish(loadCaps(), Date.now());
  saveCaps(state);
  if (!show) {
    void initAdMob();
    return false;
  }
  if (!(await initAdMob()) || !interstitialReady) {
    void preloadInterstitial();
    return false; // cap consume nahi hua, agle task par phir mauqa
  }
  try {
    interstitialReady = false;
    await AdMob.showInterstitial();
    saveCaps(markInterstitialShown(loadCaps(), Date.now()));
    void preloadInterstitial();
    return true;
  } catch {
    void preloadInterstitial();
    return false;
  }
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

/** Halka banner — sirf Tools/Earn jaisi list screens par, bottom nav se upar. */
export async function showAdMobBanner(): Promise<void> {
  if (!isNativeAdMob()) return;
  if (!(await initAdMob())) return;
  try {
    await AdMob.showBanner({
      adId: admobUnits(isAdMobTest()).banner,
      isTesting: isAdMobTest(),
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 84, // bottom tabs ke upar rahe, button na dhake
    });
  } catch {
    /* banner na aaye to app chalta rahe */
  }
}

export async function hideAdMobBanner(): Promise<void> {
  if (!isNativeAdMob()) return;
  try {
    await AdMob.hideBanner();
  } catch {
    /* ignore */
  }
}
