import type { Lang } from "./translations";

// Video Voice Cleaner + Captions strings. Roman Urdu for ur, matching the
// rest of the app; full Hindi and Arabic below. The limits copy is honest:
// browser filters cut pause noise and rumble, they are not AI denoising,
// and auto-captions depend on the browser's SpeechRecognition.
const en = {
  title: "Video Voice Cleaner",
  subtitle: "Clean background noise, add captions at the bottom, download — free on your phone",
  privacy: "Your video never leaves this device. No upload, no account needed.",
  choose: "Choose a video",
  change: "Choose another video",
  original: "Original",
  cleanedPreview: "Cleaned preview (play to hear)",
  strength: "Noise cleaning strength",
  boost: "Voice clarity / loudness",
  honestNote:
    "This uses phone/browser audio filters: it cuts fan/car rumble and mutes noise in pauses, and lifts your voice. Noise that overlaps your speech cannot be fully removed without AI denoising.",
  captionsTitle: "Captions (text at the bottom)",
  autoCaptions: "Auto captions from speech",
  autoListening: "Listening… keep the video playing",
  autoStop: "Stop auto captions",
  autoUnsupported:
    "This browser cannot do auto captions. Type or paste what is spoken below — captions will be timed for you, and you can edit each line.",
  autoMicNote:
    "Auto captions use your browser's speech recognition. If it cannot hear the video directly, it listens through the microphone — play the video on speaker in a quiet place.",
  transcript: "Spoken words (type or paste)",
  transcriptPlaceholder: "e.g. Hi, I am Imran Jamil. I create modern websites and professional CVs.",
  makeCues: "Make caption lines",
  cueStart: "Start (sec)",
  cueEnd: "End (sec)",
  cueText: "Caption text",
  addCue: "Add line",
  removeCue: "Remove",
  captionSize: "Caption size",
  downloadSrt: "Download captions (.srt)",
  export: "Export cleaned video with captions",
  exporting: "Exporting… keep this page open",
  exportNote:
    "Export plays the video once in real time (a 1-minute video takes about 1 minute). Keep the tab open and the screen on.",
  cancel: "Cancel export",
  done: "Done — check your gallery / downloads.",
  needVideo: "Choose a video first.",
  notVideo: "That file is not a video. Choose an MP4/WebM/MOV video.",
  tooBig: "Video is too large (max 200 MB). Try a shorter video.",
  tooLong: "Long video: export takes as long as the video. Short clips work best.",
  failed: "Export failed on this browser. Try Chrome, or a shorter video.",
  noRecorder: "This browser cannot export video. Try Chrome on Android or a computer.",
  langLabel: "Speech language",
};

type Texts = typeof en;

const ur: Texts = {
  title: "Video Voice Cleaner",
  subtitle: "Background shor saaf karo, neeche captions lagao, download karo — phone par free",
  privacy: "Tumhari video is device se bahar nahi jati. Upload nahi, account bhi nahi chahiye.",
  choose: "Video choose karo",
  change: "Doosri video choose karo",
  original: "Original",
  cleanedPreview: "Saaf awaaz preview (play karke suno)",
  strength: "Shor saaf karne ki taqat",
  boost: "Awaaz ki safai / bulandi",
  honestNote:
    "Ye phone/browser ke audio filters hain: pankha/gaari ki goonj kat ti hai, khamoshi mein shor band hota hai, awaaz ubharti hai. Jo shor bolne ke saath mila ho, wo AI ke baghair poora nahi nikalta.",
  captionsTitle: "Captions (neeche text)",
  autoCaptions: "Bolne se auto captions",
  autoListening: "Sun raha hai… video chalti rakho",
  autoStop: "Auto captions roko",
  autoUnsupported:
    "Is browser mein auto captions nahi hote. Neeche jo bola gaya hai wo likh ya paste kar do — captions ka time khud lag jayega, har line edit bhi kar sakte ho.",
  autoMicNote:
    "Auto captions browser ki speech recognition use karte hain. Agar video seedha na sun sake to microphone se sunta hai — video speaker par khamosh jagah chalao.",
  transcript: "Bole gaye alfaaz (likho ya paste karo)",
  transcriptPlaceholder: "e.g. Hi, I am Imran Jamil. I create modern websites and professional CVs.",
  makeCues: "Caption lines banao",
  cueStart: "Shuru (sec)",
  cueEnd: "Khatam (sec)",
  cueText: "Caption text",
  addCue: "Line add karo",
  removeCue: "Hatao",
  captionSize: "Caption size",
  downloadSrt: "Captions download karo (.srt)",
  export: "Saaf video captions ke saath export karo",
  exporting: "Export ho raha hai… ye page khula rakho",
  exportNote:
    "Export mein video ek dafa asal time mein chalti hai (1 minute ki video = takreeban 1 minute). Tab khula aur screen on rakho.",
  cancel: "Export roko",
  done: "Ho gaya — gallery / downloads mein dekho.",
  needVideo: "Pehle video choose karo.",
  notVideo: "Ye file video nahi hai. MP4/WebM/MOV video choose karo.",
  tooBig: "Video bohat bari hai (max 200 MB). Chhoti video try karo.",
  tooLong: "Lambi video: export utna hi time lega jitni video hai. Chhoti clips best hain.",
  failed: "Is browser par export fail ho gaya. Chrome try karo, ya chhoti video.",
  noRecorder: "Ye browser video export nahi kar sakta. Android par Chrome ya computer try karo.",
  langLabel: "Bolne ki zubaan",
};

const hi: Texts = {
  title: "Video Voice Cleaner",
  subtitle: "बैकग्राउंड शोर साफ़ करें, नीचे कैप्शन लगाएं, डाउनलोड करें — फ़ोन पर मुफ़्त",
  privacy: "आपका वीडियो इस डिवाइस से बाहर नहीं जाता। अपलोड नहीं, अकाउंट भी नहीं चाहिए।",
  choose: "वीडियो चुनें",
  change: "दूसरा वीडियो चुनें",
  original: "मूल",
  cleanedPreview: "साफ़ आवाज़ प्रीव्यू (चलाकर सुनें)",
  strength: "शोर साफ़ करने की ताक़त",
  boost: "आवाज़ की सफ़ाई / ऊँचाई",
  honestNote:
    "ये फ़ोन/ब्राउज़र के ऑडियो फ़िल्टर हैं: पंखे/गाड़ी की गूँज कटती है, ख़ामोशी में शोर बंद होता है, आवाज़ उभरती है। जो शोर बोलने के साथ मिला हो, वह AI के बिना पूरा नहीं निकलता।",
  captionsTitle: "कैप्शन (नीचे टेक्स्ट)",
  autoCaptions: "बोलने से ऑटो कैप्शन",
  autoListening: "सुन रहा है… वीडियो चलता रखें",
  autoStop: "ऑटो कैप्शन रोकें",
  autoUnsupported:
    "इस ब्राउज़र में ऑटो कैप्शन नहीं होते। नीचे जो बोला गया है वह लिखें या पेस्ट करें — कैप्शन का समय खुद लग जाएगा, हर लाइन बदल भी सकते हैं।",
  autoMicNote:
    "ऑटो कैप्शन ब्राउज़र की स्पीच रिकग्निशन इस्तेमाल करते हैं। अगर वीडियो सीधे न सुन सके तो माइक्रोफ़ोन से सुनता है — वीडियो स्पीकर पर शांत जगह चलाएं।",
  transcript: "बोले गए शब्द (लिखें या पेस्ट करें)",
  transcriptPlaceholder: "जैसे Hi, I am Imran Jamil. I create modern websites and professional CVs.",
  makeCues: "कैप्शन लाइनें बनाएं",
  cueStart: "शुरू (सेकंड)",
  cueEnd: "ख़त्म (सेकंड)",
  cueText: "कैप्शन टेक्स्ट",
  addCue: "लाइन जोड़ें",
  removeCue: "हटाएं",
  captionSize: "कैप्शन आकार",
  downloadSrt: "कैप्शन डाउनलोड करें (.srt)",
  export: "साफ़ वीडियो कैप्शन के साथ एक्सपोर्ट करें",
  exporting: "एक्सपोर्ट हो रहा है… यह पेज खुला रखें",
  exportNote:
    "एक्सपोर्ट में वीडियो एक बार असली समय में चलता है (1 मिनट का वीडियो = लगभग 1 मिनट)। टैब खुला और स्क्रीन ऑन रखें।",
  cancel: "एक्सपोर्ट रोकें",
  done: "हो गया — गैलरी / डाउनलोड में देखें।",
  needVideo: "पहले वीडियो चुनें।",
  notVideo: "यह फ़ाइल वीडियो नहीं है। MP4/WebM/MOV वीडियो चुनें।",
  tooBig: "वीडियो बहुत बड़ा है (अधिकतम 200 MB)। छोटा वीडियो आज़माएं।",
  tooLong: "लंबा वीडियो: एक्सपोर्ट उतना ही समय लेगा जितना वीडियो है। छोटी क्लिप सबसे अच्छी हैं।",
  failed: "इस ब्राउज़र पर एक्सपोर्ट विफल हो गया। Chrome आज़माएं, या छोटा वीडियो।",
  noRecorder: "यह ब्राउज़र वीडियो एक्सपोर्ट नहीं कर सकता। Android पर Chrome या कंप्यूटर आज़माएं।",
  langLabel: "बोलने की भाषा",
};

const ar: Texts = {
  title: "Video Voice Cleaner",
  subtitle: "نظّف ضوضاء الخلفية، أضف ترجمة في الأسفل، ونزّل — مجاناً على هاتفك",
  privacy: "لا يغادر الفيديو هذا الجهاز أبداً. لا رفع ولا حاجة إلى حساب.",
  choose: "اختر فيديو",
  change: "اختر فيديو آخر",
  original: "الأصلي",
  cleanedPreview: "معاينة الصوت النظيف (شغّل للاستماع)",
  strength: "قوة تنظيف الضوضاء",
  boost: "وضوح الصوت / ارتفاعه",
  honestNote:
    "هذه مرشحات صوت في الهاتف/المتصفح: تقطع هدير المروحة/السيارة، وتكتم الضوضاء في الصمت، وتبرز صوتك. الضوضاء المختلطة مع الكلام لا تزول كلياً دون ذكاء اصطناعي.",
  captionsTitle: "الترجمة (نص في الأسفل)",
  autoCaptions: "ترجمة تلقائية من الكلام",
  autoListening: "يستمع… أبقِ الفيديو يعمل",
  autoStop: "أوقف الترجمة التلقائية",
  autoUnsupported:
    "هذا المتصفح لا يدعم الترجمة التلقائية. اكتب أو الصق ما قيل في الأسفل — سيُضبط توقيت الترجمة تلقائياً ويمكنك تعديل كل سطر.",
  autoMicNote:
    "تستخدم الترجمة التلقائية تعرّف المتصفح على الكلام. إذا لم يسمع الفيديو مباشرة فإنه يستمع عبر الميكروفون — شغّل الفيديو على مكبر الصوت في مكان هادئ.",
  transcript: "الكلمات المنطوقة (اكتب أو الصق)",
  transcriptPlaceholder: "مثال: Hi, I am Imran Jamil. I create modern websites and professional CVs.",
  makeCues: "اصنع أسطر الترجمة",
  cueStart: "البداية (ثانية)",
  cueEnd: "النهاية (ثانية)",
  cueText: "نص الترجمة",
  addCue: "أضف سطراً",
  removeCue: "احذف",
  captionSize: "حجم الترجمة",
  downloadSrt: "نزّل الترجمة (.srt)",
  export: "صدّر الفيديو النظيف مع الترجمة",
  exporting: "جارٍ التصدير… أبقِ هذه الصفحة مفتوحة",
  exportNote:
    "يشغّل التصدير الفيديو مرة واحدة في الوقت الحقيقي (فيديو دقيقة واحدة يستغرق نحو دقيقة). أبقِ التبويب مفتوحاً والشاشة مضيئة.",
  cancel: "ألغِ التصدير",
  done: "تم — تحقق من المعرض / التنزيلات.",
  needVideo: "اختر فيديو أولاً.",
  notVideo: "هذا الملف ليس فيديو. اختر فيديو MP4/WebM/MOV.",
  tooBig: "الفيديو كبير جداً (الحد 200 MB). جرّب فيديو أقصر.",
  tooLong: "فيديو طويل: يستغرق التصدير مدة الفيديو نفسها. المقاطع القصيرة أفضل.",
  failed: "فشل التصدير في هذا المتصفح. جرّب Chrome أو فيديو أقصر.",
  noRecorder: "هذا المتصفح لا يستطيع تصدير الفيديو. جرّب Chrome على Android أو حاسوباً.",
  langLabel: "لغة الكلام",
} as Texts;

const all: Record<Lang, Texts> = { en, ur, hi, ar };

export const videoVoiceCleanerTexts = (lang: Lang): Texts => all[lang];
