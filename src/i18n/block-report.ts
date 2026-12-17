import type { Lang } from "./translations";

const ur = {
  block: "Block karo",
  report: "Report karo",
  unblock: "Unblock karo",
  blockedUsers: "Blocked users",
  noBlocked: "Koi blocked user nahi hai.",
  blockTitle: "{name} ko block karein?",
  blockBody:
    "Ye banda aapko message, call ya friend request nahi bhej sakega. Dosti bhi khatam ho jayegi. Use pata nahi chalega ke aapne block kiya hai.",
  blockConfirm: "Haan, block karo",
  blockedDone: "Block ho gaya. Ab ye aapko tang nahi kar sakta.",
  unblockedDone: "Unblock ho gaya.",
  youBlocked: "Aapne is user ko block kiya hua hai. Message aur call band hain.",
  reportTitle: "{name} ki report karein",
  reportBody: "Wajah chunein. Report sirf NO QUIT AI team dekhegi, is bande ko pata nahi chalega.",
  reasonHarassment: "Tang karna / gaali galoch",
  reasonSpam: "Spam / fraud / scam",
  reasonSexual: "Ghalat / na-munasib baatein ya photo",
  reasonThreats: "Dhamki / darana",
  reasonFake: "Jhooti pehchan (fake account)",
  reasonOther: "Koi aur wajah",
  detailsPlaceholder: "Agar chaaho to tafseel likho (zaroori nahi)",
  alsoBlock: "Saath mein block bhi kar do",
  reportSend: "Report bhejo",
  reportDone: "Report bhej di. Shukriya, hum check karenge.",
  failed: "Kaam nahi hua, dobara try karo.",
  cancel: "Cancel",
  safety: "Safety",
};

type Texts = typeof ur;

const en: Texts = {
  block: "Block",
  report: "Report",
  unblock: "Unblock",
  blockedUsers: "Blocked users",
  noBlocked: "You have not blocked anyone.",
  blockTitle: "Block {name}?",
  blockBody:
    "This person will not be able to message, call or send you a friend request. Your friendship will also end. They will not be told you blocked them.",
  blockConfirm: "Yes, block",
  blockedDone: "Blocked. This person can no longer contact you.",
  unblockedDone: "Unblocked.",
  youBlocked: "You have blocked this user. Messages and calls are off.",
  reportTitle: "Report {name}",
  reportBody: "Choose a reason. Only the NO QUIT AI team sees the report; this person will not be told.",
  reasonHarassment: "Harassment / abusive language",
  reasonSpam: "Spam / fraud / scam",
  reasonSexual: "Sexual or inappropriate content",
  reasonThreats: "Threats / intimidation",
  reasonFake: "Fake identity",
  reasonOther: "Another reason",
  detailsPlaceholder: "Add details if you like (optional)",
  alsoBlock: "Also block this person",
  reportSend: "Send report",
  reportDone: "Report sent. Thank you, we will review it.",
  failed: "That did not work, please try again.",
  cancel: "Cancel",
  safety: "Safety",
};

const hi: Texts = {
  block: "ब्लॉक करें",
  report: "रिपोर्ट करें",
  unblock: "अनब्लॉक करें",
  blockedUsers: "ब्लॉक किए गए उपयोगकर्ता",
  noBlocked: "आपने किसी को ब्लॉक नहीं किया है।",
  blockTitle: "{name} को ब्लॉक करें?",
  blockBody:
    "यह व्यक्ति आपको संदेश, कॉल या मित्र अनुरोध नहीं भेज सकेगा। दोस्ती भी समाप्त हो जाएगी। उसे पता नहीं चलेगा कि आपने ब्लॉक किया है।",
  blockConfirm: "हाँ, ब्लॉक करें",
  blockedDone: "ब्लॉक हो गया। अब यह व्यक्ति आपसे संपर्क नहीं कर सकता।",
  unblockedDone: "अनब्लॉक हो गया।",
  youBlocked: "आपने इस उपयोगकर्ता को ब्लॉक किया है। संदेश और कॉल बंद हैं।",
  reportTitle: "{name} की रिपोर्ट करें",
  reportBody: "कारण चुनें। रिपोर्ट केवल NO QUIT AI टीम देखेगी; इस व्यक्ति को पता नहीं चलेगा।",
  reasonHarassment: "परेशान करना / गाली-गलौज",
  reasonSpam: "स्पैम / धोखाधड़ी / स्कैम",
  reasonSexual: "अनुचित बातें या तस्वीर",
  reasonThreats: "धमकी / डराना",
  reasonFake: "झूठी पहचान (फेक अकाउंट)",
  reasonOther: "कोई अन्य कारण",
  detailsPlaceholder: "चाहें तो विवरण लिखें (वैकल्पिक)",
  alsoBlock: "साथ में ब्लॉक भी कर दें",
  reportSend: "रिपोर्ट भेजें",
  reportDone: "रिपोर्ट भेज दी। धन्यवाद, हम जाँच करेंगे।",
  failed: "काम नहीं हुआ, दोबारा कोशिश करें।",
  cancel: "रद्द करें",
  safety: "सुरक्षा",
};

const ar: Texts = {
  block: "حظر",
  report: "إبلاغ",
  unblock: "إلغاء الحظر",
  blockedUsers: "المستخدمون المحظورون",
  noBlocked: "لم تحظر أي شخص.",
  blockTitle: "حظر {name}؟",
  blockBody:
    "لن يتمكن هذا الشخص من مراسلتك أو الاتصال بك أو إرسال طلب صداقة. ستنتهي الصداقة أيضاً. ولن يعرف أنك حظرته.",
  blockConfirm: "نعم، احظر",
  blockedDone: "تم الحظر. لن يتمكن هذا الشخص من التواصل معك.",
  unblockedDone: "تم إلغاء الحظر.",
  youBlocked: "لقد حظرت هذا المستخدم. الرسائل والمكالمات متوقفة.",
  reportTitle: "الإبلاغ عن {name}",
  reportBody: "اختر السبب. فريق NO QUIT AI فقط يرى البلاغ، ولن يعرف هذا الشخص.",
  reasonHarassment: "مضايقة / ألفاظ مسيئة",
  reasonSpam: "رسائل مزعجة / احتيال",
  reasonSexual: "محتوى غير لائق",
  reasonThreats: "تهديد / تخويف",
  reasonFake: "هوية مزيفة",
  reasonOther: "سبب آخر",
  detailsPlaceholder: "اكتب التفاصيل إن أردت (اختياري)",
  alsoBlock: "احظر هذا الشخص أيضاً",
  reportSend: "إرسال البلاغ",
  reportDone: "تم إرسال البلاغ. شكراً، سنراجعه.",
  failed: "لم ينجح الأمر، حاول مجدداً.",
  cancel: "إلغاء",
  safety: "الأمان",
};

const byLang: Record<Lang, Texts> = { en, ur, hi, ar };

export function blockReportTexts(lang: Lang): Texts {
  return byLang[lang] ?? en;
}
