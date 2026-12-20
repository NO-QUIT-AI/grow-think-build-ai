import type { Lang } from "./translations";

// Help Assistant strings. The panel must follow the selected language fully:
// English selected = everything English, Urdu = Roman Urdu (app convention),
// Hindi/Arabic in their own script. Guide entry text for en lives in
// src/lib/help-guide.ts; ur/hi/ar overrides live here, keyed by entry id.
const en = {
  title: "NO QUIT Help Assistant",
  subtitle: "Tell me what you want to do — I'll open the page and guide you",
  greeting:
    "Hello! Tell me what you want to do — I'll open that page and guide you step by step. For example:",
  placeholder: "What do you want to do?",
  send: "Send",
  openPage: "Open page",
  proTip: "Pro Tip: ",
  fallback:
    "I didn't understand. Try saying: 'I want to make an invoice', 'make a logo', 'passport photo', 'call a friend' — I'll take you straight to that page.",
  suggestions: [
    "I want to make an invoice",
    "Make a logo",
    "I need a passport photo",
    "Call a friend",
    "I want to build a website",
    "How do I make a CV?",
  ],
};

export type HelpAssistantTexts = typeof en;

const ur: HelpAssistantTexts = {
  title: "NO QUIT Help Assistant",
  subtitle: "Batao kya karna hai — main page khol kar guide karunga",
  greeting:
    "Assalam-o-Alaikum! Batao kya karna hai — main seedha usi page par le jaunga aur step by step guide karunga. Masalan:",
  placeholder: "Kya karna hai?",
  send: "Bhejo",
  openPage: "Page kholo",
  proTip: "Pro Tip: ",
  fallback:
    "Samajh nahi aya bhai. Aise bolo: 'invoice banana hai', 'logo banana hai', 'passport photo', 'dost ko call' — main seedha usi page par le jaunga.",
  suggestions: [
    "Invoice banana hai",
    "Logo banana hai",
    "Passport photo chahiye",
    "Dost ko call karna hai",
    "Website banana hai",
    "CV kaise banau?",
  ],
};

const hi: HelpAssistantTexts = {
  title: "NO QUIT हेल्प असिस्टेंट",
  subtitle: "बताइए क्या करना है — मैं पेज खोलकर गाइड करूंगा",
  greeting:
    "नमस्ते! बताइए क्या करना है — मैं सीधे उसी पेज पर ले जाऊंगा और कदम-दर-कदम गाइड करूंगा। उदाहरण:",
  placeholder: "क्या करना है?",
  send: "भेजें",
  openPage: "पेज खोलें",
  proTip: "प्रो टिप: ",
  fallback:
    "समझ नहीं आया। ऐसे कहें: 'मुझे इनवॉइस बनाना है', 'लोगो बनाना है', 'पासपोर्ट फोटो', 'दोस्त को कॉल' — मैं सीधे उसी पेज पर ले जाऊंगा।",
  suggestions: [
    "मुझे इनवॉइस बनाना है",
    "लोगो बनाना है",
    "पासपोर्ट फोटो चाहिए",
    "दोस्त को कॉल करना है",
    "वेबसाइट बनाना है",
    "CV कैसे बनाऊं?",
  ],
};

const ar: HelpAssistantTexts = {
  title: "مساعد NO QUIT",
  subtitle: "أخبرني بما تريد فعله — سأفتح الصفحة وأرشدك",
  greeting:
    "مرحباً! أخبرني بما تريد فعله — سآخذك مباشرة إلى تلك الصفحة وأرشدك خطوة بخطوة. على سبيل المثال:",
  placeholder: "ماذا تريد أن تفعل؟",
  send: "إرسال",
  openPage: "افتح الصفحة",
  proTip: "نصيحة: ",
  fallback:
    "لم أفهم. جرّب أن تقول: 'أريد إنشاء فاتورة'، 'اصنع شعاراً'، 'صورة جواز سفر'، 'اتصل بصديق' — سآخذك مباشرة إلى تلك الصفحة.",
  suggestions: [
    "أريد إنشاء فاتورة",
    "اصنع شعاراً",
    "أحتاج صورة جواز سفر",
    "اتصل بصديق",
    "أريد إنشاء موقع",
    "كيف أنشئ سيرة ذاتية؟",
  ],
};

const all: Record<Lang, HelpAssistantTexts> = { en, ur, hi, ar };

export const helpAssistantTexts = (lang: Lang): HelpAssistantTexts => all[lang];

export type HelpEntryText = {
  title: string;
  what: string;
  steps: [string, string, string];
  tip: string;
};

// Localized guide text per entry id. English is the base in help-guide.ts.
export const helpEntryTexts: Record<"ur" | "hi" | "ar", Record<string, HelpEntryText>> = {
  ur: {
    invoice: { title: "Invoice / Bill Maker", what: "Apni dukaan ya customer ke liye bill/invoice banao.", steps: ["Invoice Maker kholo aur customer ka naam likho.", "Items, quantity aur price add karo.", "Total check karke bill download/share karo."], tip: "Bol Kar Kaam se bol kar bhi invoice bhar sakte ho." },
    "whatsapp-order": { title: "WhatsApp Order Link Maker", what: "Dukaan ke liye WhatsApp order link banao, customer ek tap mein order kare.", steps: ["WhatsApp Order Link Maker kholo.", "Dukaan ka naam, number aur products likho.", "Link copy karke customers ko share karo."], tip: "Link ko dukaan ke status aur page par lagao." },
    logo: { title: "Logo Maker", what: "Apni dukaan ya brand ke liye logo banao.", steps: ["Logo Maker kholo aur dukaan/brand ka naam likho.", "Pasandeeda style aur rang chuno.", "Logo download karo."], tip: "Saaf aur chhota naam logo mein sab se acha lagta hai." },
    "business-card": { title: "Business Card Maker", what: "Naam aur number ke sath business/visiting card banao.", steps: ["Business Card Maker kholo.", "Naam, kaam aur phone number likho.", "Card download karke share/print karo."], tip: "Number dobara check karke download karo." },
    passport: { title: "Passport Photo Maker", what: "Apni tasveer se passport-size photo banao.", steps: ["Passport Photo Maker kholo aur photo chuno.", "Check karo poora chehra frame ke andar hai.", "Passport photo download karo."], tip: "Saaf roshni wali seedhi photo sab se achi banti hai." },
    "background-remover": { title: "Background Remover", what: "Photo ka background hatao ya naye scene mein merge karo.", steps: ["Background Remover kholo aur photo chuno.", "Background hatne ka intezar karo.", "Download karo, ya naye background mein merge karo."], tip: "Poora banda saaf nazar aye to result behtar hota hai." },
    "qr-shop": { title: "QR Shop Maker", what: "Dukaan ke liye QR catalog/menu banao.", steps: ["QR Shop Maker kholo.", "Apne products aur prices add karo.", "QR download karke dukaan mein lagao."], tip: "QR print karke counter par lagao, customer scan karke dekhega." },
    "bol-kar-kaam": { title: "Bol Kar Kaam Karo", what: "Roman Urdu mein bolo, sahi tool bhara hua khul jayega.", steps: ["Bol Kar Kaam Karo kholo.", "Mic dabao aur bolo, masalan 'Ahmed ka invoice 500'.", "Bhara hua tool check karke mukammal karo."], tip: "Invoice, WhatsApp order, logo aur CV bol kar ban sakte hain." },
    "video-voice-cleaner": { title: "Video Voice Cleaner + Captions", what: "Video ki awaz saaf karo aur captions lagao.", steps: ["Video Voice Cleaner kholo aur video chuno.", "Awaz saaf karo aur captions lagao.", "Tayyar video download karo."], tip: "Pehle chhoti video try karo, phir bari video lagao." },
    "video-background": { title: "Video Background Changer", what: "Apni video ka background badlo.", steps: ["Video Background Changer kholo aur video chuno.", "Naya background chuno.", "Tayyar video download karo."], tip: "Saaf deewar ke samne wali video ka result behtar hota hai." },
    "auto-video": { title: "Auto Video (Kahani Video)", what: "Script likho aur kahani ki video banao.", steps: ["Auto Video kholo aur kahani/script likho.", "Style chuno aur rendering shuru karo.", "Video tayyar ho to download karo."], tip: "Chhoti aur saaf kahani sab se achi video banati hai." },
    templates: { title: "Template Studio", what: "Tayyar template design se shuru karo.", steps: ["Template Studio kholo.", "Pasandeeda template chuno.", "Apne lafzon aur rangon se edit karo."], tip: "Template se shuru karna khali page se asaan hota hai." },
    "website-maker": { title: "Website Maker", what: "Step by step dukaan ya business ki website banao.", steps: ["Website Maker kholo.", "Dukaan/business ki tafseel likho.", "Preview check karke publish karo."], tip: "Dukaan ki asal photo aur price likho, website zyada bharosay wali lagegi." },
    security: { title: "Security Center", what: "Safety settings, block aur report ke options.", steps: ["Security Center kholo.", "Apni safety settings check karo.", "Tang karne wale ko block ya report karo."], tip: "Kisi ajnabi ke link ya attachment ko kabhi mat kholo." },
    games: { title: "Games", what: "NO QUIT AI ke andar games khelo.", steps: ["Games page kholo.", "Game aur level chuno.", "Khelo aur agla level unlock karo."], tip: "Level poora karne se agla level khulta hai." },
    leaderboard: { title: "Leaderboard (Top Builders)", what: "Top builders ki ranking dekho.", steps: ["Leaderboard page kholo.", "Dekho is haftay kaun sab se upar hai.", "Community mein kaam share karke upar jao."], tip: "Roz kaam share karne se ranking upar jati hai." },
    login: { title: "Login / Sign Up", what: "Login karo ya NO QUIT AI account banao.", steps: ["Login page kholo.", "Google ya email se aage barho.", "Password bhool gaye? Wahi forgot-password link use karo."], tip: "Wahi account use karo jis se pehle kaam banaya tha." },
    "call-friends": { title: "Doston se Chat aur Call", what: "App ke andar doston ko message aur call karo.", steps: ["Messages kholo aur dost chuno.", "Chat ke liye tap karo, ya call button se call karo.", "Blocked user tumhein message ya call nahi kar sakta."], tip: "Achi call ke liye acha internet rakho." },
    chat: { title: "Quick Chat (AI Assistant)", what: "AI se kuch bhi poochho — website, code, ideas aur bohat kuch.", steps: ["Chat tab kholo aur apna sawal ya idea likho.", "Enter dabao — AI jawab dega ya kaam shuru karega.", "Jawab pasand na aye to dobara samjha kar bhejo."], tip: "Language menu se apni language chuno — AI usi language mein jawab dega." },
    builds: { title: "Meri Builds (Website Builder)", what: "Chat se poori website banao aur publish karo.", steps: ["Chat mein likho: 'Meri website banao...' aur apna idea batao.", "Builds tab mein apni websites aur live preview dekho.", "Publish karke muft subdomain link copy/share karo."], tip: "Jitni zyada tafseel doge (rang, sections, prices), result utna behtar hoga." },
    cv: { title: "Meri CVs (CV Maker)", what: "Mintoon mein professional CV banao aur download karo.", steps: ["CV page kholo aur taleem, tajruba aur skills bharo.", "Preview check karke tabdeeli karo.", "PDF download karo, ZIP lo, ya Copy Link se employer ko bhejo."], tip: "Har nayi skill ya project ke baad CV update karo — saved CV edit karna seconds ka kaam hai." },
    domains: { title: "Mere Domains (Domain Search)", what: "Apne idea ke liye sahi domain naam dhoondo aur check karo.", steps: ["Builds mein apni website kholo aur Domain section mein jao.", "Jo naam chahiye search karo — availability foran nazar ayegi.", "Muft subdomain se shuru karo; apna .com baad mein connect kar sakte ho."], tip: "Chhota aur yaad rehne wala naam chuno jo bolne mein asaan ho." },
    "phone-tools": { title: "Phone Tools", what: "WhatsApp Sender, Call Dialer, Music, Flashlight, Camera, Instagram — sab ek jagah.", steps: ["Chat mein Tools menu (side menu) kholo.", "Jo tool chahiye tap karo — masalan WhatsApp Sender ya Flashlight.", "Tool ki screen par di gayi hidayat follow karo."], tip: "WhatsApp Sender mein number likho, message WhatsApp mein khul jayega — contact save karne ki zaroorat nahi." },
    jalsa: { title: "Jalsa Mode (Local Chat)", what: "QR code se do phone seedha joro aur private chat karo.", steps: ["Jalsa Chat page kholo aur apna QR code dikhao.", "Doosre phone se QR scan karo — dono jud jayenge.", "Message bhejo — connection wapas aye to offline queue sync ho jati hai."], tip: "Jalsa chat local connection par chalti hai — bina internet paas wale phone se chat kar sakte ho." },
    "scott-coach": { title: "Scott Coach aur Scout Research", what: "Scott hosla deta hai; Scout Research ideas, plans aur clients dhoondta hai.", steps: ["Scott Coach page kholo (All Tools menu ya /scout).", "Scott Coach tab mein likho, ya Scout Research tab chuno.", "Jawab aur purani guftagu wahi save rehti hai."], tip: "Haar manne ka dil kare to foran Scott ko message karo." },
    "ai-tools": { title: "AI Tools (Image, Video, Research)", what: "AI se tasveer banao, kahani video render karo, ya kisi topic par research karo.", steps: ["Chat ko batao kya chahiye: 'Tasveer banao...' ya 'Is topic par research karo'.", "Result chat mein hi ayega — tasveer ke sath download button hoga.", "Kahani video ke liye /auto-video page par script likh kar render karo."], tip: "Style, rang aur mood batao. 'Lahore skyline par sunset, cinematic' jaisa prompt best chalta hai." },
    memory: { title: "Memory", what: "Dekho AI tumhare bare mein kya yaad rakhta hai — jo na chaho delete kar do.", steps: ["Memory tab kholo, saved pasand aur facts dekho.", "Kisi item par tap karke tafseel dekho.", "Jo bhulana hai delete kar do — AI phir use nahi karega."], tip: "Memory se AI tumhari pasand yaad rakhta hai — brand rang, naam, style." },
    studio: { title: "Studio (Code Editor)", what: "Apni builds ka code dekho aur Cursor style mein edit karo.", steps: ["Studio tab kholo aur build chuno, live preview nazar ayega.", "Code ka hissa select karke Ctrl+K dabao aur tabdeeli batao.", "Diff dekho — Apply ya Undo, tumhari marzi."], tip: "Chhoti tabdeeli ke liye Ctrl+K use karo — poora page dobara likhne se behtar hai." },
    community: { title: "Community / Feed / Top Builders", what: "Apne projects share karo, doosre builders se feedback lo aur leaderboard par upar jao.", steps: ["Community page kholo aur feed dekho.", "Apni build screenshot ya link ke sath share karo.", "Doosron ke projects par feedback do taake Top Builders mein upar jao."], tip: "Jo builders roz madadgar feedback dete hain woh sab se upar rehte hain." },
    mining: { title: "NQAI Test Points", what: "Roz ki activity se NQAI Test Points. Ye sirf test points hain — paisay ka koi wada nahi.", steps: ["Earn page kholo aur mining session shuru karo.", "Points jama karo aur progress dekho — ye sirf test points hain.", "Doston ko invite karo — har invite par points milte hain."], tip: "Apna referral code share karo. Test points paisa nahi hain, koi wada nahi." },
    messages: { title: "Messages (Doston ki Chat)", what: "Sirf accepted doston se private messaging — koi ajnabi nahi.", steps: ["Messages page kholo, doston ki list nazar ayegi.", "Dost chuno aur message bhejo.", "Naye dost ko pehle invite accept karna hoga — tumhari privacy mehfooz hai."], tip: "Jab tak tum invite accept na karo, koi ajnabi message nahi kar sakta." },
    guide: { title: "How to Use Guide", what: "Har feature ki tafseeli, searchable guide.", steps: ["How to Use page kholo.", "Upar search box mein feature ka naam likho.", "Card kholo aur steps 1-2-3 follow karo."], tip: "Left side table of contents se kisi bhi section par jao." },
  },
  hi: {
    invoice: { title: "इनवॉइस / बिल मेकर", what: "अपनी दुकान या ग्राहक के लिए बिल/इनवॉइस बनाएं।", steps: ["इनवॉइस मेकर खोलें और ग्राहक का नाम लिखें।", "आइटम, मात्रा और कीमत जोड़ें।", "कुल जांचकर बिल डाउनलोड/शेयर करें।"], tip: "बोलकर भी इनवॉइस भरा जा सकता है।" },
    "whatsapp-order": { title: "WhatsApp ऑर्डर लिंक मेकर", what: "दुकान के लिए WhatsApp ऑर्डर लिंक बनाएं, ग्राहक एक टैप में ऑर्डर करे।", steps: ["WhatsApp ऑर्डर लिंक मेकर खोलें।", "दुकान का नाम, नंबर और प्रोडक्ट लिखें।", "लिंक कॉपी करके ग्राहकों को शेयर करें।"], tip: "लिंक को दुकान के स्टेटस और पेज पर लगाएं।" },
    logo: { title: "लोगो मेकर", what: "अपनी दुकान या ब्रांड के लिए लोगो बनाएं।", steps: ["लोगो मेकर खोलें और दुकान/ब्रांड का नाम लिखें।", "पसंदीदा स्टाइल और रंग चुनें।", "लोगो डाउनलोड करें।"], tip: "साफ और छोटा नाम लोगो में सबसे अच्छा लगता है।" },
    "business-card": { title: "बिज़नेस कार्ड मेकर", what: "नाम और नंबर के साथ बिज़नेस/विज़िटिंग कार्ड बनाएं।", steps: ["बिज़नेस कार्ड मेकर खोलें।", "नाम, काम और फ़ोन नंबर लिखें।", "कार्ड डाउनलोड करके शेयर/प्रिंट करें।"], tip: "नंबर दोबारा जांचकर डाउनलोड करें।" },
    passport: { title: "पासपोर्ट फोटो मेकर", what: "अपनी तस्वीर से पासपोर्ट-साइज़ फोटो बनाएं।", steps: ["पासपोर्ट फोटो मेकर खोलें और फोटो चुनें।", "जांचें कि पूरा चेहरा फ्रेम के अंदर है।", "पासपोर्ट फोटो डाउनलोड करें।"], tip: "साफ रोशनी वाली सीधी फोटो सबसे अच्छी बनती है।" },
    "background-remover": { title: "बैकग्राउंड रिमूवर", what: "फोटो का बैकग्राउंड हटाएं या नए सीन में मर्ज करें।", steps: ["बैकग्राउंड रिमूवर खोलें और फोटो चुनें।", "बैकग्राउंड हटने का इंतज़ार करें।", "डाउनलोड करें, या नए बैकग्राउंड में मर्ज करें।"], tip: "पूरा व्यक्ति साफ दिखे तो परिणाम बेहतर होता है।" },
    "qr-shop": { title: "QR शॉप मेकर", what: "दुकान के लिए QR कैटलॉग/मेनू बनाएं।", steps: ["QR शॉप मेकर खोलें।", "अपने प्रोडक्ट और कीमतें जोड़ें।", "QR डाउनलोड करके दुकान में लगाएं।"], tip: "QR प्रिंट करके काउंटर पर लगाएं, ग्राहक स्कैन करके देखेगा।" },
    "bol-kar-kaam": { title: "बोलकर काम करें", what: "बोलकर कहें, सही टूल भरा हुआ खुल जाएगा।", steps: ["बोलकर काम करें खोलें।", "माइक दबाकर बोलें, जैसे 'अहमद का इनवॉइस 500'।", "भरा हुआ टूल जांचकर पूरा करें।"], tip: "इनवॉइस, WhatsApp ऑर्डर, लोगो और CV बोलकर बन सकते हैं।" },
    "video-voice-cleaner": { title: "वीडियो वॉइस क्लीनर + कैप्शन", what: "वीडियो की आवाज़ साफ करें और कैप्शन लगाएं।", steps: ["वीडियो वॉइस क्लीनर खोलें और वीडियो चुनें।", "आवाज़ साफ करें और कैप्शन लगाएं।", "तैयार वीडियो डाउनलोड करें।"], tip: "पहले छोटा वीडियो आज़माएं, फिर बड़ा लगाएं।" },
    "video-background": { title: "वीडियो बैकग्राउंड चेंजर", what: "अपने वीडियो का बैकग्राउंड बदलें।", steps: ["वीडियो बैकग्राउंड चेंजर खोलें और वीडियो चुनें।", "नया बैकग्राउंड चुनें।", "तैयार वीडियो डाउनलोड करें।"], tip: "साफ दीवार के सामने वाले वीडियो का परिणाम बेहतर होता है।" },
    "auto-video": { title: "ऑटो वीडियो (कहानी वीडियो)", what: "स्क्रिप्ट लिखें और कहानी का वीडियो बनाएं।", steps: ["ऑटो वीडियो खोलें और कहानी/स्क्रिप्ट लिखें।", "स्टाइल चुनें और रेंडरिंग शुरू करें।", "वीडियो तैयार हो तो डाउनलोड करें।"], tip: "छोटी और साफ कहानी सबसे अच्छा वीडियो बनाती है।" },
    templates: { title: "टेम्पलेट स्टूडियो", what: "तैयार टेम्पलेट डिज़ाइन से शुरू करें।", steps: ["टेम्पलेट स्टूडियो खोलें।", "पसंदीदा टेम्पलेट चुनें।", "अपने शब्दों और रंगों से एडिट करें।"], tip: "टेम्पलेट से शुरू करना खाली पेज से आसान होता है।" },
    "website-maker": { title: "वेबसाइट मेकर", what: "कदम-दर-कदम दुकान या बिज़नेस की वेबसाइट बनाएं।", steps: ["वेबसाइट मेकर खोलें।", "दुकान/बिज़नेस की जानकारी लिखें।", "प्रीव्यू जांचकर पब्लिश करें।"], tip: "दुकान की असली फोटो और कीमत लिखें, वेबसाइट ज़्यादा भरोसेमंद लगेगी।" },
    security: { title: "सुरक्षा केंद्र", what: "सुरक्षा सेटिंग, ब्लॉक और रिपोर्ट के विकल्प।", steps: ["सुरक्षा केंद्र खोलें।", "अपनी सुरक्षा सेटिंग जांचें।", "परेशान करने वाले को ब्लॉक या रिपोर्ट करें।"], tip: "किसी अजनबी के लिंक या अटैचमेंट को कभी न खोलें।" },
    games: { title: "गेम्स", what: "NO QUIT AI के अंदर गेम खेलें।", steps: ["गेम्स पेज खोलें।", "गेम और लेवल चुनें।", "खेलें और अगला लेवल अनलॉक करें।"], tip: "लेवल पूरा करने से अगला लेवल खुलता है।" },
    leaderboard: { title: "लीडरबोर्ड (टॉप बिल्डर्स)", what: "टॉप बिल्डर्स की रैंकिंग देखें।", steps: ["लीडरबोर्ड पेज खोलें।", "देखें इस हफ्ते कौन सबसे ऊपर है।", "समुदाय में काम शेयर करके ऊपर जाएं।"], tip: "रोज़ काम शेयर करने से रैंकिंग ऊपर जाती है।" },
    login: { title: "लॉग इन / साइन अप", what: "लॉग इन करें या NO QUIT AI खाता बनाएं।", steps: ["लॉग इन पेज खोलें।", "Google या ईमेल से आगे बढ़ें।", "पासवर्ड भूल गए? वहीं forgot-password लिंक इस्तेमाल करें।"], tip: "वही खाता इस्तेमाल करें जिससे पहले काम बनाया था।" },
    "call-friends": { title: "दोस्तों से चैट और कॉल", what: "ऐप के अंदर दोस्तों को संदेश और कॉल करें।", steps: ["संदेश खोलें और दोस्त चुनें।", "चैट के लिए टैप करें, या कॉल बटन से कॉल करें।", "ब्लॉक किया उपयोगकर्ता आपको संदेश या कॉल नहीं कर सकता।"], tip: "अच्छी कॉल के लिए अच्छा इंटरनेट रखें।" },
    chat: { title: "क्विक चैट (AI असिस्टेंट)", what: "AI से कुछ भी पूछें — वेबसाइट, कोड, आइडिया और बहुत कुछ।", steps: ["चैट टैब खोलें और अपना सवाल या आइडिया लिखें।", "Enter दबाएं — AI जवाब देगा या काम शुरू करेगा।", "जवाब पसंद न आए तो दोबारा समझाकर भेजें।"], tip: "भाषा मेनू से अपनी भाषा चुनें — AI उसी भाषा में जवाब देगा।" },
    builds: { title: "मेरी बिल्ड्स (वेबसाइट बिल्डर)", what: "चैट से पूरी वेबसाइट बनाएं और पब्लिश करें।", steps: ["चैट में लिखें: 'मेरी वेबसाइट बनाओ...' और अपना आइडिया बताएं।", "बिल्ड्स टैब में अपनी वेबसाइट और लाइव प्रीव्यू देखें।", "पब्लिश करके मुफ्त सबडोमेन लिंक कॉपी/शेयर करें।"], tip: "जितनी ज़्यादा जानकारी देंगे (रंग, सेक्शन, कीमत), परिणाम उतना बेहतर होगा।" },
    cv: { title: "मेरी CVs (CV मेकर)", what: "मिनटों में प्रोफेशनल CV बनाएं और डाउनलोड करें।", steps: ["CV पेज खोलें और शिक्षा, अनुभव और कौशल भरें।", "प्रीव्यू जांचकर बदलाव करें।", "PDF डाउनलोड करें, ZIP लें, या Copy Link से नियोक्ता को भेजें।"], tip: "हर नए कौशल या प्रोजेक्ट के बाद CV अपडेट करें।" },
    domains: { title: "मेरे डोमेन (डोमेन सर्च)", what: "अपने आइडिया के लिए सही डोमेन नाम खोजें और जांचें।", steps: ["बिल्ड्स में अपनी वेबसाइट खोलें और डोमेन सेक्शन में जाएं।", "जो नाम चाहिए खोजें — उपलब्धता तुरंत दिखेगी।", "मुफ्त सबडोमेन से शुरू करें; अपना .com बाद में जोड़ सकते हैं।"], tip: "छोटा और याद रहने वाला नाम चुनें जो बोलने में आसान हो।" },
    "phone-tools": { title: "फ़ोन टूल्स", what: "WhatsApp सेंडर, कॉल डायलर, म्यूज़िक, फ्लैशलाइट, कैमरा, Instagram — सब एक जगह।", steps: ["चैट में टूल्स मेनू (साइड मेनू) खोलें।", "जो टूल चाहिए टैप करें — जैसे WhatsApp सेंडर या फ्लैशलाइट।", "टूल की स्क्रीन पर दिए निर्देशों का पालन करें।"], tip: "WhatsApp सेंडर में नंबर लिखें, संदेश WhatsApp में खुल जाएगा।" },
    jalsa: { title: "जलसा मोड (लोकल चैट)", what: "QR कोड से दो फ़ोन सीधे जोड़ें और निजी चैट करें।", steps: ["जलसा चैट पेज खोलें और अपना QR कोड दिखाएं।", "दूसरे फ़ोन से QR स्कैन करें — दोनों जुड़ जाएंगे।", "संदेश भेजें — कनेक्शन वापस आए तो ऑफ़लाइन कतार सिंक हो जाती है।"], tip: "जलसा चैट लोकल कनेक्शन पर चलती है — बिना इंटरनेट पास वाले फ़ोन से चैट कर सकते हैं।" },
    "scott-coach": { title: "Scott कोच और Scout रिसर्च", what: "Scott हौसला देता है; Scout रिसर्च आइडिया, प्लान और क्लाइंट खोजता है।", steps: ["Scott कोच पेज खोलें (All Tools मेनू या /scout)।", "Scott कोच टैब में लिखें, या Scout रिसर्च टैब चुनें।", "जवाब और पुरानी बातचीत वहीं सेव रहती है।"], tip: "हार मानने का मन करे तो तुरंत Scott को संदेश करें।" },
    "ai-tools": { title: "AI टूल्स (इमेज, वीडियो, रिसर्च)", what: "AI से तस्वीर बनाएं, कहानी वीडियो रेंडर करें, या किसी विषय पर रिसर्च करें।", steps: ["चैट को बताएं क्या चाहिए: 'तस्वीर बनाओ...' या 'इस विषय पर रिसर्च करो'।", "परिणाम चैट में ही आएगा — तस्वीर के साथ डाउनलोड बटन होगा।", "कहानी वीडियो के लिए /auto-video पेज पर स्क्रिप्ट लिखकर रेंडर करें।"], tip: "स्टाइल, रंग और मूड बताएं।" },
    memory: { title: "मेमोरी", what: "देखें AI आपके बारे में क्या याद रखता है — जो न चाहें डिलीट कर दें।", steps: ["मेमोरी टैब खोलें, सेव पसंद और तथ्य देखें।", "किसी आइटम पर टैप करके विवरण देखें।", "जो भुलाना है डिलीट कर दें — AI फिर इस्तेमाल नहीं करेगा।"], tip: "मेमोरी से AI आपकी पसंद याद रखता है — ब्रांड रंग, नाम, स्टाइल।" },
    studio: { title: "स्टूडियो (कोड एडिटर)", what: "अपनी बिल्ड्स का कोड देखें और एडिट करें।", steps: ["स्टूडियो टैब खोलें और बिल्ड चुनें, लाइव प्रीव्यू दिखेगा।", "कोड का हिस्सा चुनकर Ctrl+K दबाएं और बदलाव बताएं।", "Diff देखें — Apply या Undo, आपकी मर्ज़ी।"], tip: "छोटे बदलाव के लिए Ctrl+K इस्तेमाल करें।" },
    community: { title: "समुदाय / फ़ीड / टॉप बिल्डर्स", what: "अपने प्रोजेक्ट शेयर करें, दूसरे बिल्डर्स से फ़ीडबैक लें और लीडरबोर्ड पर ऊपर जाएं।", steps: ["समुदाय पेज खोलें और फ़ीड देखें।", "अपनी बिल्ड स्क्रीनशॉट या लिंक के साथ शेयर करें।", "दूसरों के प्रोजेक्ट पर फ़ीडबैक दें ताकि टॉप बिल्डर्स में ऊपर जाएं।"], tip: "जो बिल्डर्स रोज़ मददगार फ़ीडबैक देते हैं वे सबसे ऊपर रहते हैं।" },
    mining: { title: "NQAI Test Points", what: "रोज़ की गतिविधि से NQAI Test Points। ये सिर्फ़ टेस्ट पॉइंट हैं — पैसे का कोई वादा नहीं।", steps: ["Earn पेज खोलें और माइनिंग सत्र शुरू करें।", "पॉइंट जमा करें और प्रगति देखें — ये सिर्फ़ टेस्ट पॉइंट हैं।", "दोस्तों को आमंत्रित करें — हर आमंत्रण पर पॉइंट मिलते हैं।"], tip: "अपना रेफ़रल कोड शेयर करें। टेस्ट पॉइंट पैसा नहीं हैं, कोई वादा नहीं।" },
    messages: { title: "संदेश (दोस्तों की चैट)", what: "सिर्फ़ स्वीकृत दोस्तों से निजी संदेश — कोई अजनबी नहीं।", steps: ["संदेश पेज खोलें, दोस्तों की सूची दिखेगी।", "दोस्त चुनें और संदेश भेजें।", "नए दोस्त को पहले आमंत्रण स्वीकार करना होगा।"], tip: "जब तक आप आमंत्रण स्वीकार न करें, कोई अजनबी संदेश नहीं कर सकता।" },
    guide: { title: "उपयोग गाइड", what: "हर फ़ीचर की विस्तृत, खोजने योग्य गाइड।", steps: ["उपयोग गाइड पेज खोलें।", "ऊपर सर्च बॉक्स में फ़ीचर का नाम लिखें।", "कार्ड खोलें और कदम 1-2-3 का पालन करें।"], tip: "बाईं ओर की सूची से किसी भी सेक्शन पर जाएं।" },
  },
  ar: {
    invoice: { title: "منشئ الفواتير", what: "أنشئ فاتورة لمتجرك أو عميلك.", steps: ["افتح منشئ الفواتير واكتب اسم العميل.", "أضف العناصر والكمية والسعر.", "تحقق من المجموع ونزّل الفاتورة أو شاركها."], tip: "يمكنك أيضاً ملء الفاتورة بالصوت." },
    "whatsapp-order": { title: "منشئ رابط طلب WhatsApp", what: "أنشئ رابط طلب WhatsApp لمتجرك ليطلب العميل بنقرة واحدة.", steps: ["افتح منشئ رابط طلب WhatsApp.", "اكتب اسم المتجر والرقم والمنتجات.", "انسخ الرابط وشاركه مع العملاء."], tip: "ضع الرابط في حالة المتجر وصفحته." },
    logo: { title: "منشئ الشعار", what: "اصنع شعاراً لمتجرك أو علامتك.", steps: ["افتح منشئ الشعار واكتب اسم المتجر أو العلامة.", "اختر الأسلوب واللون الذي يعجبك.", "نزّل الشعار."], tip: "الاسم القصير والواضح يبدو أفضل في الشعار." },
    "business-card": { title: "منشئ بطاقة الأعمال", what: "اصنع بطاقة أعمال باسمك ورقمك.", steps: ["افتح منشئ بطاقة الأعمال.", "اكتب الاسم والعمل ورقم الهاتف.", "نزّل البطاقة وشاركها أو اطبعها."], tip: "تحقق من الرقم مرة أخرى قبل التنزيل." },
    passport: { title: "منشئ صورة جواز السفر", what: "اصنع صورة بحجم جواز السفر من صورتك.", steps: ["افتح منشئ صورة جواز السفر واختر صورتك.", "تحقق أن وجهك كاملاً داخل الإطار.", "نزّل صورة جواز السفر."], tip: "الصورة المستقيمة بإضاءة واضحة تعطي أفضل نتيجة." },
    "background-remover": { title: "مزيل الخلفية", what: "أزل خلفية الصورة أو ادمجها في مشهد جديد.", steps: ["افتح مزيل الخلفية واختر صورتك.", "انتظر إزالة الخلفية.", "نزّلها أو ادمجها في خلفية جديدة."], tip: "عندما يظهر الشخص كاملاً بوضوح تكون النتيجة أفضل." },
    "qr-shop": { title: "منشئ متجر QR", what: "اصنع كتالوج أو قائمة QR لمتجرك.", steps: ["افتح منشئ متجر QR.", "أضف منتجاتك وأسعارها.", "نزّل رمز QR وضعه في متجرك."], tip: "اطبع رمز QR وضعه عند الكاونتر ليمسحه العملاء." },
    "bol-kar-kaam": { title: "تحدث لإنجاز العمل", what: "تحدث وستفتح الأداة الصحيحة مملوءة جاهزة.", steps: ["افتح تحدث لإنجاز العمل.", "اضغط الميكروفون وتحدث، مثل 'فاتورة أحمد 500'.", "تحقق من الأداة المملوءة وأكملها."], tip: "يمكن إنشاء الفاتورة وطلب WhatsApp والشعار والسيرة الذاتية بالصوت." },
    "video-voice-cleaner": { title: "منظف صوت الفيديو + الترجمة", what: "نظّف صوت الفيديو وأضف ترجمة.", steps: ["افتح منظف صوت الفيديو واختر الفيديو.", "نظّف الصوت وأضف الترجمة.", "نزّل الفيديو الجاهز."], tip: "جرّب فيديو قصيراً أولاً ثم الطويل." },
    "video-background": { title: "مغيّر خلفية الفيديو", what: "غيّر خلفية الفيديو الخاص بك.", steps: ["افتح مغيّر خلفية الفيديو واختر الفيديو.", "اختر الخلفية الجديدة.", "نزّل الفيديو الجاهز."], tip: "الفيديو أمام جدار نظيف يعطي نتيجة أفضل." },
    "auto-video": { title: "فيديو تلقائي (فيديو قصة)", what: "اكتب نصاً واصنع فيديو قصة.", steps: ["افتح الفيديو التلقائي واكتب القصة أو النص.", "اختر الأسلوب وابدأ الإنتاج.", "نزّل الفيديو عندما يجهز."], tip: "القصة القصيرة والواضحة تصنع أفضل فيديو." },
    templates: { title: "استوديو القوالب", what: "ابدأ من تصميم قالب جاهز.", steps: ["افتح استوديو القوالب.", "اختر قالباً يعجبك.", "عدّله بكلماتك وألوانك."], tip: "البدء من قالب أسهل من صفحة فارغة." },
    "website-maker": { title: "منشئ المواقع", what: "اصنع موقعاً لمتجرك أو عملك خطوة بخطوة.", steps: ["افتح منشئ المواقع.", "اكتب تفاصيل متجرك أو عملك.", "تحقق من المعاينة وانشر."], tip: "اكتب صورة وأسعاراً حقيقية لمتجرك ليبدو الموقع أكثر ثقة." },
    security: { title: "مركز الأمان", what: "إعدادات الأمان وخيارات الحظر والإبلاغ.", steps: ["افتح مركز الأمان.", "تحقق من إعدادات الأمان.", "احظر أو أبلغ عن من يزعجك."], tip: "لا تفتح أبداً رابطاً أو مرفقاً من غريب." },
    games: { title: "الألعاب", what: "العب الألعاب داخل NO QUIT AI.", steps: ["افتح صفحة الألعاب.", "اختر لعبة ومستوى.", "العب وافتح المستوى التالي."], tip: "إكمال المستوى يفتح المستوى التالي." },
    leaderboard: { title: "لوحة الصدارة (أفضل المنشئين)", what: "شاهد ترتيب أفضل المنشئين.", steps: ["افتح صفحة لوحة الصدارة.", "شاهد من في الأعلى هذا الأسبوع.", "شارك عملك في المجتمع لتصعد."], tip: "مشاركة العمل يومياً ترفع ترتيبك." },
    login: { title: "تسجيل الدخول / إنشاء حساب", what: "سجّل الدخول أو أنشئ حساب NO QUIT AI.", steps: ["افتح صفحة تسجيل الدخول.", "تابع عبر Google أو بريدك.", "نسيت كلمة المرور؟ استخدم رابط نسيان كلمة المرور هناك."], tip: "استخدم نفس الحساب الذي أنشأت به عملك سابقاً." },
    "call-friends": { title: "الدردشة والاتصال بالأصدقاء", what: "راسل أصدقاءك واتصل بهم داخل التطبيق.", steps: ["افتح الرسائل واختر صديقاً.", "اضغط للدردشة أو زر الاتصال للاتصال.", "المستخدم المحظور لا يستطيع مراسلتك أو الاتصال بك."], tip: "حافظ على إنترنت جيد لمكالمة جيدة." },
    chat: { title: "دردشة سريعة (مساعد ذكاء اصطناعي)", what: "اسأل الذكاء الاصطناعي عن أي شيء — مواقع وكود وأفكار والمزيد.", steps: ["افتح تبويب الدردشة واكتب سؤالك أو فكرتك.", "اضغط Enter — سيرد الذكاء الاصطناعي أو يبدأ العمل.", "إذا لم يعجبك الرد اشرح مجدداً وأرسل."], tip: "اختر لغتك من قائمة اللغة — سيرد الذكاء الاصطناعي بتلك اللغة." },
    builds: { title: "مشاريعي (منشئ المواقع)", what: "ابنِ موقعاً كاملاً من الدردشة وانشره.", steps: ["اكتب في الدردشة: 'ابنِ لي موقعاً...' واشرح فكرتك.", "شاهد مواقعك ومعايناتها المباشرة في تبويب المشاريع.", "انشر ثم انسخ رابط النطاق الفرعي المجاني وشاركه."], tip: "كلما أعطيت تفاصيل أكثر (ألوان وأقسام وأسعار) كانت النتيجة أفضل." },
    cv: { title: "سيرتي الذاتية (منشئ السيرة)", what: "أنشئ سيرة ذاتية احترافية ونزّلها في دقائق.", steps: ["افتح صفحة السيرة الذاتية واملأ التعليم والخبرة والمهارات.", "تحقق من المعاينة وعدّل ما يلزم.", "نزّل PDF أو ZIP أو أرسلها لصاحب عمل عبر نسخ الرابط."], tip: "حدّث سيرتك بعد كل مهارة أو مشروع جديد." },
    domains: { title: "نطاقاتي (بحث النطاق)", what: "ابحث عن اسم النطاق المناسب لفكرتك وتحقق منه.", steps: ["افتح موقعك في المشاريع واذهب لقسم النطاق.", "ابحث عن الاسم الذي تريده — ستظهر الإتاحة فوراً.", "ابدأ بنطاق فرعي مجاني؛ يمكنك ربط نطاقك .com لاحقاً."], tip: "اختر اسماً قصيراً لا يُنسى وسهل النطق." },
    "phone-tools": { title: "أدوات الهاتف", what: "مرسل WhatsApp ولوحة الاتصال والموسيقى والمصباح والكاميرا وInstagram — كلها في مكان واحد.", steps: ["افتح قائمة الأدوات (القائمة الجانبية) في الدردشة.", "اضغط الأداة التي تحتاجها — مثل مرسل WhatsApp أو المصباح.", "اتبع التعليمات على شاشة الأداة."], tip: "أدخل رقماً في مرسل WhatsApp وستفتح الرسالة في WhatsApp." },
    jalsa: { title: "وضع الجلسة (دردشة محلية)", what: "صِل هاتفين مباشرة برمز QR ودردش بخصوصية.", steps: ["افتح صفحة دردشة الجلسة وأظهر رمز QR الخاص بك.", "امسح الرمز من الهاتف الآخر — سيتصلان.", "أرسل الرسائل — تتم مزامنة قائمة الانتظار عند عودة الاتصال."], tip: "دردشة الجلسة تعمل باتصال محلي — يمكنك الدردشة مع هاتف قريب حتى بدون إنترنت." },
    "scott-coach": { title: "مدرب Scott وبحث Scout", what: "Scott يبقيك متحفزاً؛ بحث Scout يجد الأفكار والخطط والعملاء.", steps: ["افتح صفحة مدرب Scott (قائمة كل الأدوات أو /scout).", "اكتب في تبويب مدرب Scott أو اختر تبويب بحث Scout.", "الردود والمحادثات السابقة محفوظة هناك."], tip: "تشعر بالرغبة في الاستسلام؟ راسل Scott فوراً." },
    "ai-tools": { title: "أدوات الذكاء الاصطناعي (صورة وفيديو وبحث)", what: "أنشئ صوراً أو فيديو قصة أو ابحث في أي موضوع بالذكاء الاصطناعي.", steps: ["أخبر الدردشة بما تحتاج: 'أنشئ صورة...' أو 'ابحث في هذا الموضوع'.", "تظهر النتائج في الدردشة — الصور مع زر تنزيل.", "لفيديو قصة اكتب نصاً في صفحة /auto-video وأنتجه."], tip: "اشرح الأسلوب والألوان والمزاج." },
    memory: { title: "الذاكرة", what: "شاهد ما يتذكره الذكاء الاصطناعي عنك — واحذف ما لا تريده.", steps: ["افتح تبويب الذاكرة وشاهد التفضيلات والحقائق المحفوظة.", "اضغط أي عنصر لرؤية التفاصيل.", "احذف ما تريد نسيانه — لن يستخدمه الذكاء الاصطناعي مجدداً."], tip: "الذاكرة تجعل الذكاء الاصطناعي يتذكر تفضيلاتك — ألوان العلامة والاسم والأسلوب." },
    studio: { title: "الاستوديو (محرر الكود)", what: "شاهد كود مشاريعك وعدّله.", steps: ["افتح تبويب الاستوديو واختر مشروعاً لرؤية معاينته المباشرة.", "حدد جزءاً من الكود واضغط Ctrl+K واشرح التغيير.", "راجع الفرق — طبّق أو تراجع، الخيار لك."], tip: "استخدم Ctrl+K للتغييرات الصغيرة المستهدفة." },
    community: { title: "المجتمع / الموجز / أفضل المنشئين", what: "شارك مشاريعك واحصل على ملاحظات من منشئين آخرين واصعد لوحة الصدارة.", steps: ["افتح صفحة المجتمع وتصفح الموجز.", "شارك مشروعك بلقطة شاشة أو رابط.", "قدّم ملاحظات على مشاريع الآخرين لتصعد في أفضل المنشئين."], tip: "المنشئون الذين يقدمون ملاحظات مفيدة بانتظام يتصدرون." },
    mining: { title: "NQAI Test Points", what: "نقاط NQAI التجريبية من النشاط اليومي. هذه نقاط تجريبية فقط — لا وعد بالمال.", steps: ["افتح صفحة الكسب وابدأ جلسة تعدين.", "اجمع النقاط وشاهد تقدمك — هذه نقاط تجريبية فقط.", "ادعُ الأصدقاء — تحصل على نقاط عن كل دعوة."], tip: "شارك رمز الإحالة. النقاط التجريبية ليست مالاً ولا وعد بها." },
    messages: { title: "الرسائل (دردشة الأصدقاء)", what: "مراسلة خاصة مع الأصدقاء المقبولين فقط — لا غرباء.", steps: ["افتح صفحة الرسائل لرؤية قائمة أصدقائك.", "اختر صديقاً وأرسل رسالة.", "يجب أن يقبل الأصدقاء الجدد الدعوة أولاً."], tip: "لا يستطيع غريب مراسلتك حتى تقبل دعوته." },
    guide: { title: "دليل الاستخدام", what: "دليل مفصل قابل للبحث لكل ميزة.", steps: ["افتح صفحة دليل الاستخدام.", "اكتب اسم الميزة في مربع البحث بالأعلى.", "افتح بطاقة واتبع الخطوات 1-2-3."], tip: "انتقل لأي قسم من جدول المحتويات على اليسار." },
  },
};
