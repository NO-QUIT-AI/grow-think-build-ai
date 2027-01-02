// Website (web) ad — Monetag Direct Link (SmartLink) zone 11883852.
//
// Kyun Direct Link, OnClick tag kyun nahi (2027-01-02 live tests):
// 1) OnClick zone 11875406 (quge5.com/88/tag.min.js) sandboxed iframe
//    box mein chala to sirf khaali safed "Advertisement" dabba aaya.
// 2) Tag ko download ke BAAD head mein load kiya to bhi ad nahi aaya —
//    Monetag guide ke mutabiq OnClick sirf page click par khulta hai
//    aur tag ko click se PEHLE loaded hona chahiye; download wala
//    click guzar chuka hota hai. Tag page-load par lagana owner rule
//    ke khilaf hai (ad sirf download/coin-mining ke baad, kaam ke
//    beech kabhi nahi — armed tag kisi bhi aglay click par phat sakta
//    hai).
// Direct Link official tareeqa plain <a target="_blank"> hai: sirf
// user ke saaf click par khulta hai, automatic kabhi nahi. Is liye
// download/coin-mining kamyab honay ke baad (file/coins pehle) ek
// safed ad-screen aati hai; Continue dabane par sponsored ad naye
// tab mein khulta hai, Close se bina ad wapas. Har download par
// screen aati hai (owner rule, koi cap/timer nahi). Native Android
// app mein ye kabhi nahi chalta — wahan AdMob hai.
export const MONETAG_DIRECT_LINK_URL = "https://omg10.com/4/11883852";

export type WebAdKind = "download" | "coin-mining";

export type WebAdCopy = {
  title: string;
  body: string;
  continueLabel: string;
  closeLabel: string;
  sponsoredLabel: string;
};

/** Ad-screen ka text user ki selected language mein (en/ur Roman/hi/ar). */
export function webAdCopy(lang: string, kind: WebAdKind): WebAdCopy {
  const done =
    kind === "coin-mining"
      ? {
          en: "Coins mil gaye ✅",
          ur: "Coins mil gaye ✅",
          hi: "Coins मिल गए ✅",
          ar: "وصلتك العملات ✅",
        }
      : {
          en: "Download ho gaya ✅",
          ur: "Download ho gaya ✅",
          hi: "Download हो गया ✅",
          ar: "اكتمل التنزيل ✅",
        };
  const body = {
    en: "File aap ko mil gayi hai. Jaari rakhne ke liye Continue dabayein — ek sponsored ad naye tab mein khulega. Isi ad se NO QUIT AI sab ke liye free rehta hai.",
    ur: "File aap ko mil gayi hai. Jaari rakhne ke liye Continue dabayein — ek sponsored ad naye tab mein khulega. Isi ad se NO QUIT AI sab ke liye free rehta hai.",
    hi: "File आपको मिल गई है। जारी रखने के लिए Continue दबाएँ — एक sponsored ad नए tab में खुलेगा। इसी ad से NO QUIT AI सब के लिए free रहता है।",
    ar: "وصلك الملف. اضغط Continue للمتابعة — سيفتح إعلان مدعوم في تبويب جديد. بهذا الإعلان يبقى NO QUIT AI مجانيًا للجميع.",
  };
  const coinBody = {
    en: "Coins aap ke account mein aa gaye hain. Jaari rakhne ke liye Continue dabayein — ek sponsored ad naye tab mein khulega. Isi ad se NO QUIT AI sab ke liye free rehta hai.",
    ur: "Coins aap ke account mein aa gaye hain. Jaari rakhne ke liye Continue dabayein — ek sponsored ad naye tab mein khulega. Isi ad se NO QUIT AI sab ke liye free rehta hai.",
    hi: "Coins आपके account में आ गए हैं। जारी रखने के लिए Continue दबाएँ — एक sponsored ad नए tab में खुलेगा। इसी ad से NO QUIT AI सब के लिए free रहता है।",
    ar: "وصلت العملات إلى حسابك. اضغط Continue للمتابعة — سيفتح إعلان مدعوم في تبويب جديد. بهذا الإعلان يبقى NO QUIT AI مجانيًا للجميع.",
  };
  const key = (["en", "ur", "hi", "ar"] as const).includes(lang as never)
    ? (lang as "en" | "ur" | "hi" | "ar")
    : "en";
  return {
    title: done[key],
    body: kind === "coin-mining" ? coinBody[key] : body[key],
    continueLabel: "Continue",
    closeLabel: key === "ar" ? "إغلاق" : key === "hi" ? "बंद करें" : "Close",
    sponsoredLabel: "Sponsored ad",
  };
}
