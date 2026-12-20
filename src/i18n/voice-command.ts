import type { Lang } from "./translations";

// Bol Kar Kaam Karo strings in every app language. Roman Urdu for ur.
const en = {
  title: "Bol Kar Kaam Karo",
  subtitle: "Just say it — invoice, WhatsApp order, logo or CV opens ready-filled",
  privacy:
    "Your words stay on this phone. Nothing is uploaded and no account is needed — check the filled form before you download.",
  speak: "Tap and speak",
  listening: "Listening… speak now",
  stop: "Stop",
  placeholder: "Or type here: Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  examplesTitle: "Try saying",
  example1: "Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  example2: "WhatsApp order link banao, chai 50 ka",
  example3: "Al Noor Mart ka logo banao",
  example4: "Mera naam Imran hai, main driver hun, CV banao",
  understood: "Understood — this will open:",
  openTool: "Open it ready-filled",
  unknown: "I could not tell which tool you want. Say invoice, WhatsApp order, logo or CV.",
  micUnsupported:
    "Voice typing is not available in this browser — type your words below instead, it works the same.",
  micDenied: "Microphone permission was refused — type your words below instead.",
  tools: {
    invoice: "Invoice / Bill Maker",
    "whatsapp-order": "WhatsApp Order Link",
    logo: "Logo Maker",
    cv: "CV Maker",
  },
};

type Texts = typeof en;

const ur: Texts = {
  title: "Bol Kar Kaam Karo",
  subtitle: "Bas bolo — invoice, WhatsApp order, logo ya CV tayyar bhara hua khulega",
  privacy:
    "Tumhare alfaaz is phone par hi rehte hain. Kuch upload nahi hota, account bhi nahi chahiye — download se pehle bhara hua form check kar lo.",
  speak: "Tap karke bolo",
  listening: "Sun raha hun… ab bolo",
  stop: "Roko",
  placeholder: "Ya yahan likho: Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  examplesTitle: "Aise bol kar dekho",
  example1: "Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  example2: "WhatsApp order link banao, chai 50 ka",
  example3: "Al Noor Mart ka logo banao",
  example4: "Mera naam Imran hai, main driver hun, CV banao",
  understood: "Samajh gaya — ye khulega:",
  openTool: "Tayyar bhara hua kholo",
  unknown: "Samajh nahi aaya konsa tool chahiye. Bolo: invoice, WhatsApp order, logo ya CV.",
  micUnsupported:
    "Is browser mein bol kar likhna nahi chalta — neeche likh do, kaam waisa hi hoga.",
  micDenied: "Microphone ki ijazat nahi mili — neeche likh do.",
  tools: {
    invoice: "Invoice / Bill Maker",
    "whatsapp-order": "WhatsApp Order Link",
    logo: "Logo Maker",
    cv: "CV Maker",
  },
};

const hi: Texts = {
  title: "Bol Kar Kaam Karo",
  subtitle: "बस बोलिए — इनवॉइस, WhatsApp ऑर्डर, लोगो या CV तैयार भरा हुआ खुलेगा",
  privacy:
    "आपके शब्द इसी फ़ोन पर रहते हैं। कुछ अपलोड नहीं होता, अकाउंट भी नहीं चाहिए — डाउनलोड से पहले भरा हुआ फ़ॉर्म देख लें।",
  speak: "टैप करके बोलिए",
  listening: "सुन रहा हूं… अब बोलिए",
  stop: "रोकें",
  placeholder: "या यहां लिखिए: Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  examplesTitle: "ऐसे बोलकर देखिए",
  example1: "Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  example2: "WhatsApp order link banao, chai 50 ka",
  example3: "Al Noor Mart ka logo banao",
  example4: "Mera naam Imran hai, main driver hun, CV banao",
  understood: "समझ गया — यह खुलेगा:",
  openTool: "तैयार भरा हुआ खोलें",
  unknown: "समझ नहीं आया कौन सा टूल चाहिए। बोलिए: invoice, WhatsApp order, logo या CV।",
  micUnsupported: "इस ब्राउज़र में बोलकर लिखना नहीं चलता — नीचे लिख दीजिए, काम वैसा ही होगा।",
  micDenied: "माइक्रोफ़ोन की अनुमति नहीं मिली — नीचे लिख दीजिए।",
  tools: {
    invoice: "Invoice / Bill Maker",
    "whatsapp-order": "WhatsApp Order Link",
    logo: "Logo Maker",
    cv: "CV Maker",
  },
};

const ar: Texts = {
  title: "Bol Kar Kaam Karo",
  subtitle: "قلها فقط — ستفتح الفاتورة أو طلب WhatsApp أو الشعار أو السيرة الذاتية جاهزة ومملوءة",
  privacy:
    "تبقى كلماتك على هذا الهاتف. لا يُرفع أي شيء ولا تحتاج إلى حساب — تحقق من النموذج المملوء قبل التنزيل.",
  speak: "اضغط وتكلم",
  listening: "أستمع… تكلم الآن",
  stop: "إيقاف",
  placeholder: "أو اكتب هنا: Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  examplesTitle: "جرّب أن تقول",
  example1: "Meri dukan ka invoice banao, Ahmed ko 500 ka samaan",
  example2: "WhatsApp order link banao, chai 50 ka",
  example3: "Al Noor Mart ka logo banao",
  example4: "Mera naam Imran hai, main driver hun, CV banao",
  understood: "فهمت — سيُفتح:",
  openTool: "افتحه جاهزاً ومملوءاً",
  unknown: "لم أفهم أي أداة تريد. قل: invoice أو WhatsApp order أو logo أو CV.",
  micUnsupported: "الكتابة بالصوت غير متاحة في هذا المتصفح — اكتب كلماتك بالأسفل، وسيعمل الأمر نفسه.",
  micDenied: "تم رفض إذن الميكروفون — اكتب كلماتك بالأسفل.",
  tools: {
    invoice: "Invoice / Bill Maker",
    "whatsapp-order": "WhatsApp Order Link",
    logo: "Logo Maker",
    cv: "CV Maker",
  },
};

const all: Record<Lang, Texts> = { en, ur, hi, ar };

export const voiceCommandTexts = (lang: Lang): Texts => all[lang];
