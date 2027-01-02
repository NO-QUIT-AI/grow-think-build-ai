/**
 * Band hai (2027-01-02 blank-ad fix): ye sidebar Monetag tag ko
 * sandboxed iframe box mein 5-minute timer par chalata tha. Woh tag
 * OnClick type ka hai — iframe box mein ad kabhi nahi banta, sirf
 * khaali safed dabba dikhta tha, aur timer owner rule (ad sirf
 * download/coin-mining ke baad, koi timer nahi) ke bhi khilaf tha.
 * Web ad ab RewardAdHost + src/lib/web-ad-tag.ts se chalta hai.
 * Component kahin istemal nahi hota; dobara lagana ho to pehle
 * Monetag dashboard se Vignette/In-Page zone confirm karo.
 */
export function AdSidebar() {
  return null;
}
