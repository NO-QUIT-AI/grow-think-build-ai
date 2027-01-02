// Website (web) ad tag — Monetag zone 11875406.
//
// Ye zone banner-box wala ad NAHI hai: quge5.com/88/tag.min.js OnClick
// type ka tag hai. Monetag ki apni guide kehti hai ke OnClick/In-Page/
// Vignette tag page ke <head> mein top-level lagta hai, iframe ke andar
// nahi. Pehle ye tag sandboxed iframe (320x250 box) mein chal raha tha,
// jahan popups/top-navigation band thay — is liye box hamesha khaali
// safed dikhta tha aur earning bhi zero thi (live test 2027-01-02).
//
// Fix: koi khaali box nahi. Tag sirf owner rule ke mutabiq download ya
// coin-mining kamyab honay ke BAAD main page ke head mein ek dafa load
// hota hai (page load/timer par kabhi nahi), phir Monetag apne format
// ke mutabiq ad dikhata hai. Native Android app mein ye tag kabhi nahi
// chalta — wahan AdMob hai (RewardAd showForcedAd pehle check karta hai).
export const MONETAG_ZONE = "11875406";
export const MONETAG_TAG_SRC = "https://quge5.com/88/tag.min.js";
export const MONETAG_SCRIPT_ID = "nqai-monetag-tag";

/** Tag ek page session mein sirf ek dafa load ho — dobara download par
 *  script stack nahi hota, Monetag ki apni frequency cap chalti hai. */
export function shouldInjectWebAdTag(alreadyInjected: boolean): boolean {
  return !alreadyInjected;
}

/** Main page ke head mein tag load karo (iframe kabhi nahi). */
export function injectWebAdTag(doc: Document = document): boolean {
  if (!shouldInjectWebAdTag(Boolean(doc.getElementById(MONETAG_SCRIPT_ID)))) return false;
  const script = doc.createElement("script");
  script.id = MONETAG_SCRIPT_ID;
  script.src = MONETAG_TAG_SRC;
  script.async = true;
  script.dataset.zone = MONETAG_ZONE;
  script.dataset.cfasync = "false";
  (doc.head ?? doc.documentElement).appendChild(script);
  return true;
}
