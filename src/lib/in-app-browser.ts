// Google blocks sign-in inside embedded browsers (WhatsApp, Instagram, Facebook,
// Android WebViews) with "403 disallowed_useragent". Detect them so we can send
// the user to a real browser instead of failing silently.
//
// Our own Capacitor app is also an Android WebView ("; wv)"), so Google blocks
// OAuth there too — but it must NOT be treated as WhatsApp/Instagram: the
// warning text would be wrong and "Open in Chrome" would strand the session in
// Chrome instead of the app. The native app gets its own kind so the auth page
// can show the honest in-app path (email/password, or set a password first).
// Real Google sign-in inside the app needs a system-browser + deep-link flow
// shipped in a new AAB; detection alone cannot make Google accept a WebView.
const IN_APP_PATTERNS = [
  /FBAN|FBAV|FB_IAB|FBIOS/i, // Facebook / Messenger
  /Instagram/i,
  /WhatsApp/i,
  /Line\//i,
  /Snapchat/i,
  /TikTok|musical_ly|BytedanceWebview/i,
  /Twitter/i,
  /LinkedInApp/i,
  /; wv\)/i, // Android WebView (includes our own Android app)
];

export function isInAppBrowser(ua: string): boolean {
  return IN_APP_PATTERNS.some((re) => re.test(ua));
}

export type AuthBrowserKind = "native-app" | "in-app" | "browser";

/**
 * Where the auth page is running. `isNativeApp` comes from the Capacitor
 * bridge (Capacitor.isNativePlatform()) and wins over the user agent: the
 * bridge only exists inside our own app, whose WebView UA otherwise matches
 * the generic Android WebView pattern above.
 */
export function authBrowserKind(ua: string, isNativeApp: boolean): AuthBrowserKind {
  if (isNativeApp) return "native-app";
  return isInAppBrowser(ua) ? "in-app" : "browser";
}

/** Google OAuth only works in a real browser, never in a WebView. */
export function googleSignInBlocked(kind: AuthBrowserKind): boolean {
  return kind !== "browser";
}

export function chromeIntentUrl(url: string): string {
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
