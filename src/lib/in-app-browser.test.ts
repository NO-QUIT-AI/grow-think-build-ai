// @ts-nocheck -- Bun test runner.
import { describe, expect, it } from "bun:test";
import {
  authBrowserKind,
  chromeIntentUrl,
  googleSignInBlocked,
  isInAppBrowser,
} from "./in-app-browser";

const NATIVE_APP_UA =
  "Mozilla/5.0 (Linux; Android 14; REDMI 15C Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";
const WHATSAPP_UA = "Mozilla/5.0 (Linux; Android 14) WhatsApp/2.24";
const CHROME_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";

describe("isInAppBrowser", () => {
  it("flags WhatsApp, Instagram and Android WebView", () => {
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14) WhatsApp/2.24")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone) Instagram 300.0")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120")).toBe(true);
  });
  it("allows normal Chrome and Safari", () => {
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36")).toBe(false);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
  it("never calls our own native app an in-app browser", () => {
    // Regression 2026-12-30: the Play Store app showed the WhatsApp/Instagram
    // warning because the Capacitor WebView UA matches "; wv)".
    expect(authBrowserKind(NATIVE_APP_UA, true)).toBe("native-app");
    // The Capacitor bridge only exists in our app, so it wins over the UA.
    expect(authBrowserKind(WHATSAPP_UA, true)).toBe("native-app");
    expect(authBrowserKind(CHROME_UA, true)).toBe("native-app");
  });
  it("still flags real in-app browsers and allows real browsers", () => {
    expect(authBrowserKind(WHATSAPP_UA, false)).toBe("in-app");
    expect(authBrowserKind(NATIVE_APP_UA, false)).toBe("in-app");
    expect(authBrowserKind(CHROME_UA, false)).toBe("browser");
  });
  it("blocks Google OAuth in every WebView, allows it in a real browser", () => {
    expect(googleSignInBlocked("native-app")).toBe(true);
    expect(googleSignInBlocked("in-app")).toBe(true);
    expect(googleSignInBlocked("browser")).toBe(false);
  });
  it("builds a Chrome intent link", () => {
    expect(chromeIntentUrl("https://noquitai.com/auth")).toBe(
      "intent://noquitai.com/auth#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fnoquitai.com%2Fauth;end",
    );
  });
});
