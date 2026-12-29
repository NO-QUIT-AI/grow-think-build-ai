import { describe, expect, test } from "bun:test";
import {
  admobUnits,
  emptyCapState,
  localDay,
  markInterstitialShown,
  recordTaskFinish,
} from "./admob";

const T0 = new Date("2026-12-29T10:00:00").getTime();
const MIN = 60_000;

function finishNTimes(n: number, start = emptyCapState(localDay(T0)), now = T0) {
  let state = start;
  let shows = 0;
  for (let i = 0; i < n; i++) {
    const r = recordTaskFinish(state, now);
    state = r.state;
    if (r.show) {
      shows++;
      state = markInterstitialShown(state, now);
    }
  }
  return { state, shows };
}

describe("admob units", () => {
  test("test flag demo units, warna asal units", () => {
    expect(admobUnits(true).interstitial).toContain("3940256099942544");
    expect(admobUnits(false).interstitial).toBe("ca-app-pub-2482034823952749/2736802916");
    expect(admobUnits(false).banner).toBe("ca-app-pub-2482034823952749/3494963774");
    expect(admobUnits(false).rewarded).toBe("ca-app-pub-2482034823952749/8854177564");
  });
});

describe("admob caps", () => {
  test("pehle 3 tasks grace, phir har 3 tasks par 1 ad", () => {
    expect(finishNTimes(3).shows).toBe(0);
    expect(finishNTimes(4).shows).toBe(1);
    // 3 minute gap ki wajah se foran doosra nahi, gap ke baad 7th task par
    const first = finishNTimes(4);
    expect(finishNTimes(3, first.state, T0 + 1 * MIN).shows).toBe(0);
    expect(finishNTimes(3, first.state, T0 + 4 * MIN).shows).toBe(1);
  });

  test("roz max 4 ads", () => {
    let state = emptyCapState(localDay(T0));
    let shows = 0;
    for (let i = 0; i < 40; i++) {
      const now = T0 + i * 10 * MIN;
      const r = recordTaskFinish(state, now);
      state = r.state;
      if (r.show) {
        shows++;
        state = markInterstitialShown(state, now);
      }
    }
    expect(shows).toBe(4);
    expect(state.shownToday).toBe(4);
  });

  test("naya din shownToday reset karta hai", () => {
    const capped = { ...emptyCapState(localDay(T0)), totalTasks: 20, tasksSinceAd: 5, shownToday: 4, lastShownAt: T0 };
    const nextDay = T0 + 24 * 60 * MIN;
    const r = recordTaskFinish(capped, nextDay);
    expect(r.state.shownToday).toBe(0);
    expect(r.show).toBe(true);
  });
});
