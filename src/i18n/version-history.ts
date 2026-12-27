import type { Lang } from "./translations";

// "Purani Version Wapas Lao" strings — follow the selected language fully.
type Texts = {
  button: string; title: string; hint: string; empty: string;
  restore: string; restoring: string; restored: string; failed: string;
  olderVersion: string; currentSafe: string; close: string;
};

const en: Texts = {
  button: "Old versions", title: "Bring back an old version",
  hint: "Tap Restore and that version becomes live. Your current version is saved first, so you can always come back.",
  empty: "No old versions yet. When you edit and save, the previous version will appear here.",
  restore: "Restore", restoring: "Restoring…", restored: "Old version is back. Your previous version was saved too.",
  failed: "Couldn't restore. Your current version is safe — try again.",
  olderVersion: "Older version", currentSafe: "Current version stays saved", close: "Close",
};
const ur: Texts = {
  button: "Purani versions", title: "Purani Version Wapas Lao",
  hint: "Restore dabao, woh version live ho jayegi. Tumhari maujooda version pehle save ho jati hai, is liye wapas aana hamesha mumkin hai.",
  empty: "Abhi koi purani version nahi. Jab tum edit karke save karoge, pehli version yahan aa jayegi.",
  restore: "Wapas lao", restoring: "Wapas la raha hun…", restored: "Purani version wapas aa gayi. Tumhari pehli version bhi save hai.",
  failed: "Wapas nahi aayi. Tumhari maujooda version mehfooz hai — dobara try karo.",
  olderVersion: "Purani version", currentSafe: "Maujooda version save rahegi", close: "Band karo",
};
const hi: Texts = {
  button: "पुराने वर्शन", title: "पुराना वर्शन वापस लाएं",
  hint: "Restore दबाएं, वह वर्शन लाइव हो जाएगा। आपका मौजूदा वर्शन पहले सेव हो जाता है, इसलिए वापस आना हमेशा संभव है।",
  empty: "अभी कोई पुराना वर्शन नहीं है। जब आप एडिट करके सेव करेंगे, पिछला वर्शन यहां आएगा।",
  restore: "वापस लाएं", restoring: "वापस ला रहे हैं…", restored: "पुराना वर्शन वापस आ गया। आपका पिछला वर्शन भी सेव है।",
  failed: "वापस नहीं आया। आपका मौजूदा वर्शन सुरक्षित है — फिर कोशिश करें।",
  olderVersion: "पुराना वर्शन", currentSafe: "मौजूदा वर्शन सेव रहेगा", close: "बंद करें",
};
const ar: Texts = {
  button: "الإصدارات القديمة", title: "استعادة إصدار قديم",
  hint: "اضغط استعادة وسيصبح ذلك الإصدار مباشرًا. يُحفظ إصدارك الحالي أولاً، لذا يمكنك دائمًا الرجوع.",
  empty: "لا توجد إصدارات قديمة بعد. عندما تعدّل وتحفظ، سيظهر الإصدار السابق هنا.",
  restore: "استعادة", restoring: "جارٍ الاستعادة…", restored: "عاد الإصدار القديم. وحُفظ إصدارك السابق أيضًا.",
  failed: "تعذّرت الاستعادة. إصدارك الحالي آمن — حاول مرة أخرى.",
  olderVersion: "إصدار أقدم", currentSafe: "سيبقى الإصدار الحالي محفوظًا", close: "إغلاق",
};

const all: Record<Lang, Texts> = { en, ur, hi, ar };
export const versionHistoryTexts = (lang: Lang): Texts => all[lang] ?? en;
