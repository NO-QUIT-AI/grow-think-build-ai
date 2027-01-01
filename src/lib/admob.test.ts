import { describe, expect, test } from "bun:test";
import { admobUnits, shouldShowAdAfterCoinMining, shouldShowAdAfterDownload } from "./admob";

describe("admob units", () => {
  test("test flag demo units, warna asal units", () => {
    expect(admobUnits(true).interstitial).toContain("3940256099942544");
    expect(admobUnits(false).interstitial).toBe("ca-app-pub-2482034823952749/2736802916");
    expect(admobUnits(false).banner).toBe("ca-app-pub-2482034823952749/3494963774");
    expect(admobUnits(false).rewarded).toBe("ca-app-pub-2482034823952749/8854177564");
  });
});

describe("download + coin mining rule", () => {
  test("har download par ad attempt, koi cap nahi", () => {
    // Owner rule 2027-01-01: grace/task/time/daily cap khatam.
    for (let i = 0; i < 20; i++) expect(shouldShowAdAfterDownload()).toBe(true);
  });

  test("har coin mining start/claim par ad attempt, koi cap nahi", () => {
    for (let i = 0; i < 20; i++) expect(shouldShowAdAfterCoinMining()).toBe(true);
  });
});
