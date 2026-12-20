/**
 * Help Assistant guide data.
 * Har entry ek app feature hai: keywords se user ki baat match hoti hai,
 * phir assistant us page par navigate kar ke step-by-step guide dikhata hai.
 * Copy Roman Urdu + English mix mein hai (app ki tone ke mutabiq).
 */

export type HelpEntry = {
  id: string;
  title: string;
  icon: string; // lucide icon name key, mapped in component
  /** Lowercase keywords (Roman Urdu + English) used for matching. */
  keywords: string[];
  /** Route to open, e.g. "/cv". Home tabs use "/" + tab. */
  route: string;
  /** Home tab to activate after navigating to "/" (chat, memory, builds, studio, mind). */
  tab?: string;
  what: string;
  steps: [string, string, string];
  tip: string;
};

export const HELP_ENTRIES: HelpEntry[] = [
  {
    id: "invoice", title: "Invoice / Bill Maker", icon: "receipt",
    keywords: ["invoice", "bill banana", "bill banao", "bill maker", "rasid", "receipt banana", "انوائس", "بل بنانا"],
    route: "/invoice-maker",
    what: "Make a bill/invoice for your shop or customer.",
    steps: ["Open Invoice Maker and write the customer name.", "Add items, quantity and price.", "Check the total and download/share the bill."],
    tip: "Bol Kar Kaam se bol kar bhi invoice bhar sakte ho.",
  },
  {
    id: "whatsapp-order", title: "WhatsApp Order Link Maker", icon: "message",
    keywords: ["whatsapp order", "order link", "whatsapp par order", "order lena", "whatsapp shop", "واٹس ایپ آرڈر"],
    route: "/whatsapp-order-maker",
    what: "Make a WhatsApp order link for your shop so customers order in one tap.",
    steps: ["Open WhatsApp Order Link Maker.", "Write your shop name, number and products.", "Copy the link and share it with customers."],
    tip: "Link ko apni dukaan ke status aur page par lagao.",
  },
  {
    id: "logo", title: "Logo Maker", icon: "palette",
    keywords: ["logo", "لوگو", "brand mark", "dukaan ka nishan"],
    route: "/logo-maker",
    what: "Make a logo for your shop or brand.",
    steps: ["Open Logo Maker and write your shop/brand name.", "Pick a style and color you like.", "Download the logo."],
    tip: "Saaf aur chhota naam logo mein sab se acha lagta hai.",
  },
  {
    id: "business-card", title: "Business Card Maker", icon: "card",
    keywords: ["business card", "visiting card", "card banana", "کارڈ بنانا"],
    route: "/business-card-maker",
    what: "Make a business/visiting card with your name and number.",
    steps: ["Open Business Card Maker.", "Write name, work and phone number.", "Download and share/print the card."],
    tip: "Number dobara check kar ke download karo.",
  },
  {
    id: "passport", title: "Passport Photo Maker", icon: "card",
    keywords: ["passport photo", "passport size", "id photo", "visa photo", "پاسپورٹ تصویر"],
    route: "/passport-photo",
    what: "Make a passport-size photo from your picture.",
    steps: ["Open Passport Photo Maker and pick your photo.", "Check your full face is inside the frame.", "Download the passport photo."],
    tip: "Saaf roshni wali seedhi photo sab se achi banti hai.",
  },
  {
    id: "background-remover", title: "Background Remover", icon: "eraser",
    keywords: ["background remover", "background hatao", "background remove", "photo ka background", "photo merge", "tasveer ka background", "تصویر کا بیک گراؤنڈ"],
    route: "/background-remover",
    what: "Remove a photo background or merge your photo into a new scene.",
    steps: ["Open Background Remover and pick your photo.", "Wait for the background to be removed.", "Download, or merge into a new background."],
    tip: "Poora banda saaf nazar aye to result behtar hota hai.",
  },
  {
    id: "qr-shop", title: "QR Shop Maker", icon: "qr",
    keywords: ["qr shop", "qr catalog", "qr menu", "qr code banana", "dukaan ka qr"],
    route: "/qr-shop-maker",
    what: "Make a QR catalog/menu for your shop.",
    steps: ["Open QR Shop Maker.", "Add your products and prices.", "Download the QR and put it in your shop."],
    tip: "QR print kar ke counter par lagao, customer scan kar ke dekhega.",
  },
  {
    id: "bol-kar-kaam", title: "Bol Kar Kaam Karo (Speak to Work)", icon: "mic",
    keywords: ["bol kar kaam", "bol kar", "voice se kaam", "speak to work", "awaz se banana", "بول کر کام"],
    route: "/bol-kar-kaam",
    what: "Speak in Roman Urdu and the right tool opens already filled.",
    steps: ["Open Bol Kar Kaam Karo.", "Tap the mic and say what you need, like 'Ahmed ka invoice 500'.", "Check the filled tool and finish."],
    tip: "Invoice, WhatsApp order, logo aur CV bol kar ban sakte hain.",
  },
  {
    id: "video-voice-cleaner", title: "Video Voice Cleaner + Captions", icon: "video",
    keywords: ["video voice cleaner", "video ki awaz", "awaz saaf", "captions lagana", "subtitle lagana", "video captions"],
    route: "/video-voice-cleaner",
    what: "Clean the voice in your video and add captions.",
    steps: ["Open Video Voice Cleaner and pick your video.", "Clean the voice and add captions.", "Download the finished video."],
    tip: "Chhoti video pehle try karo, phir bari video lagao.",
  },
  {
    id: "video-background", title: "Video Background Changer", icon: "video",
    keywords: ["video background", "video ka background badlo", "video background changer"],
    route: "/video-background-changer",
    what: "Change the background in your video.",
    steps: ["Open Video Background Changer and pick your video.", "Choose the new background.", "Download the finished video."],
    tip: "Saaf deewar ke samne wali video ka result behtar hota hai.",
  },
  {
    id: "auto-video", title: "Auto Video (Story Video)", icon: "video",
    keywords: ["story video", "auto video", "video banana hai", "kahani ki video"],
    route: "/auto-video",
    what: "Write a script and render a story video.",
    steps: ["Open Auto Video and write your story/script.", "Pick the style and start rendering.", "Download the video when it is ready."],
    tip: "Chhoti aur saaf kahani sab se achi video banati hai.",
  },
  {
    id: "templates", title: "Template Studio", icon: "palette",
    keywords: ["template", "templates", "design template", "ready design"],
    route: "/template-studio",
    what: "Start from a ready-made template design.",
    steps: ["Open Template Studio.", "Pick a template you like.", "Edit it with your own words and colors."],
    tip: "Template se shuru karna khali page se asaan hota hai.",
  },
  {
    id: "website-maker", title: "Website Maker", icon: "globe",
    keywords: ["website maker", "dukaan ki website", "shop website", "business website"],
    route: "/website-maker",
    what: "Make a website for your shop or business step by step.",
    steps: ["Open Website Maker.", "Write your shop/business details.", "Check the preview and publish."],
    tip: "Apni dukaan ki asal photo aur price likho, website zyada bharosay wali lagegi.",
  },
  {
    id: "security", title: "Security Center", icon: "shield",
    keywords: ["security", "hifazat", "block karna", "report karna", "scam", "dhoka", "safety", "حفاظت"],
    route: "/security-center",
    what: "Safety settings, block and report options.",
    steps: ["Open Security Center.", "Check your safety settings.", "Block or report anyone who troubles you."],
    tip: "Kisi ajnabi ke link ya attachment ko kabhi mat kholo.",
  },
  {
    id: "games", title: "Games", icon: "game",
    keywords: ["game", "khelna", "khel", "survival game", "گیم"],
    route: "/survival-game",
    what: "Play games inside NO QUIT AI.",
    steps: ["Open the Games page.", "Pick a game and level.", "Play and unlock the next level."],
    tip: "Level poora karne se agla level khulta hai.",
  },
  {
    id: "leaderboard", title: "Leaderboard (Top Builders)", icon: "trophy",
    keywords: ["leaderboard", "top builders", "ranking", "sab se upar"],
    route: "/leaderboard",
    what: "See the top builders ranking.",
    steps: ["Open the Leaderboard page.", "See who is on top this week.", "Share your work in Community to climb up."],
    tip: "Roz kaam share karne se ranking upar jati hai.",
  },
  {
    id: "login", title: "Login / Sign Up", icon: "user",
    keywords: ["login", "sign in", "sign up", "account banana", "password bhool", "forgot password", "لاگ ان"],
    route: "/auth",
    what: "Log in or make your NO QUIT AI account.",
    steps: ["Open the Login page.", "Continue with Google or your email.", "Forgot password? Use the forgot-password link there."],
    tip: "Wahi account use karo jis se pehle kaam banaya tha.",
  },
  {
    id: "call-friends", title: "Chat & Call with Friends", icon: "phone",
    keywords: ["dost ko call", "call karna hai", "video call", "audio call", "dost se baat", "کال کرنا"],
    route: "/messages",
    what: "Message and call your friends inside the app.",
    steps: ["Open Messages and pick your friend.", "Tap chat to message, or the call button to call.", "Blocked users cannot message or call you."],
    tip: "Achi call ke liye acha internet rakho.",
  },

  {
    id: "chat",
    title: "Quick Chat (AI Assistant)",
    icon: "message",
    keywords: ["ai chat", "ai se baat", "sawal poochna", "question poochna", "assistant se baat"],
    route: "/",
    tab: "chat",
    what: "Ask the AI anything — websites, code, ideas and more.",
    steps: [
      "Open the Chat tab and type your question or idea.",
      "Press Enter — the AI will answer or start working.",
      "If you don't like the answer, explain again and resend.",
    ],
    tip: "Pick your language from the language menu — the AI replies in that language.",
  },
  {
    id: "builds",
    title: "My Builds (Website Builder)",
    icon: "hammer",
    keywords: ["website banana", "website banani", "app banana", "app banani", "landing page", "build a website", "build an app", "ویب سائٹ بنانا", "ایپ بنانا"],
    route: "/",
    tab: "builds",
    what: "Build a full website from chat and publish it.",
    steps: [
      "In chat, type: 'Build me a website...' and describe your idea.",
      "See your websites and live previews in the Builds tab.",
      "Publish, then copy and share your free subdomain link.",
    ],
    tip: "The more detail you give (colors, sections, prices), the better the result.",
  },
  {
    id: "cv",
    title: "My CVs (CV Maker)",
    icon: "file",
    keywords: ["cv", "resume", "job", "naukri", "biodata"],
    route: "/cv",
    what: "Create and download a professional CV in minutes.",
    steps: [
      "Open the CV page and fill in your education, experience and skills.",
      "Check the preview and make any changes.",
      "Download a PDF, get a ZIP, or send it to an employer with Copy Link.",
    ],
    tip: "Update your CV after every new skill or project — editing saved CVs takes seconds.",
  },
  {
    id: "domains",
    title: "My Domains (Domain Search)",
    icon: "globe",
    keywords: ["domain", "subdomain", "domain name", "website ka naam", ".com chahiye"],
    route: "/",
    tab: "builds",
    what: "Find and check the right domain name for your idea.",
    steps: [
      "Open your website in Builds and go to the Domain section.",
      "Search for the name you want — you'll see availability instantly.",
      "Start with a free subdomain; you can connect your own .com later.",
    ],
    tip: "Pick a short, memorable name that's easy to say out loud.",
  },
  {
    id: "phone-tools",
    title: "Phone Tools",
    icon: "phone",
    keywords: ["whatsapp sender", "dialer", "music chalao", "flashlight", "torch", "camera kholo", "instagram kholo", "phone tools"],
    route: "/",
    tab: "chat",
    what: "WhatsApp Sender, Call Dialer, Music, Flashlight, Camera, Instagram — sab ek jagah.",
    steps: [
      "Open the Tools menu (side menu) in chat.",
      "Tap the tool you need — like WhatsApp Sender or Flashlight.",
      "Follow the instructions on the tool's screen.",
    ],
    tip: "Enter a number in WhatsApp Sender and the message opens in WhatsApp — no need to save the contact.",
  },
  {
    id: "jalsa",
    title: "Jalsa Mode (Local Chat)",
    icon: "radio",
    keywords: ["jalsa", "offline", "local chat", "qr", "bluetooth", "nearby", "paas"],
    route: "/jalsa-chat",
    what: "Connect two phones directly with a QR code and chat privately.",
    steps: [
      "Open the Jalsa Chat page and show your QR code.",
      "Scan the QR from the other phone — both will connect.",
      "Send messages — the offline queue syncs when the connection returns.",
    ],
    tip: "Jalsa chat runs on a local connection — you can chat with a nearby phone even without internet.",
  },
  {
    id: "scott-coach",
    title: "Scott Coach & Scout Research",
    icon: "sparkles",
    keywords: ["scott", "scot", "coach", "motivation", "quit", "scout", "research", "client", "idea"],
    route: "/scout",
    what: "Scott keeps you motivated; Scout Research finds ideas, plans and clients.",
    steps: [
      "Open the Scott Coach page (All Tools menu or /scout).",
      "Type in the Scott Coach tab, or choose the Scout Research tab.",
      "Replies and past conversations are saved there.",
    ],
    tip: "Feel like quitting? Message Scott right away.",
  },
  {
    id: "ai-tools",
    title: "AI Tools (Image, Video, Research)",
    icon: "sparkles",
    keywords: ["image generate", "tasveer banao", "photo banao", "picture banao", "image banana", "تصویر بنانا"],
    route: "/",
    tab: "chat",
    what: "Create images, render story videos, or research any topic with AI.",
    steps: [
      "Tell chat what you need: 'Create an image...' or 'Research this topic'.",
      "Results appear right in chat — images come with a download button.",
      "For a story video, write a script on the /auto-video page and render it.",
    ],
    tip: "Describe style, colors and mood. A prompt like 'Sunset over Lahore skyline, cinematic' works best.",
  },
  {
    id: "memory",
    title: "Memory",
    icon: "brain",
    keywords: ["memory", "yaad", "remember", "bhool", "forget", "saved"],
    route: "/",
    tab: "memory",
    what: "See what the AI remembers about you — and delete anything you don't want.",
    steps: [
      "Open the Memory tab to see saved preferences and facts.",
      "Tap any item to see details.",
      "Delete anything you want forgotten — the AI won't use it again.",
    ],
    tip: "Memory lets the AI remember your preferences across sessions — brand colors, name, style.",
  },
  {
    id: "studio",
    title: "Studio (Code Editor)",
    icon: "code",
    keywords: ["studio", "code", "editor", "edit", "coding", "html", "css"],
    route: "/",
    tab: "studio",
    what: "View your builds' code and edit it Cursor-style.",
    steps: [
      "Open the Studio tab and select a build to see its live preview.",
      "Select part of the code, press Ctrl+K and describe the change.",
      "Review the diff — Apply or Undo, your choice.",
    ],
    tip: "Use Ctrl+K for small targeted changes — better than rewriting the whole page.",
  },
  {
    id: "community",
    title: "Community / Feed / Top Builders",
    icon: "users",
    keywords: ["community", "feed dekho", "post karna", "doston se milna", "کمیونٹی"],
    route: "/community",
    what: "Share your projects, get feedback from other builders and climb the leaderboard.",
    steps: [
      "Open the Community page and browse the feed.",
      "Share your build with a screenshot or link.",
      "Give feedback on others' projects to rise on the Top Builders leaderboard.",
    ],
    tip: "Builders who give helpful feedback regularly rank highest.",
  },
  {
    id: "mining",
    title: "NQAI Test Points",
    icon: "coins",
    keywords: ["test points", "nqai points", "points kaise", "mining", "referral", "invite dost", "dost ko invite"],
    route: "/earn",
    what: "NQAI Test Points from daily activity. These are test points only — no promise of money.",
    steps: [
      "Open the Earn page and start a mining session.",
      "Points jama karo aur apni progress dekho — ye sirf test points hain.",
      "Invite friends — har invite par points milte hain.",
    ],
    tip: "Apna referral code share karo. Test points paisa nahi hain, koi wada nahi.",
  },
  {
    id: "messages",
    title: "Messages (Friends Chat)",
    icon: "mail",
    keywords: ["message", "inbox", "friend", "dost", "chat karna", "private"],
    route: "/messages",
    what: "Private messaging with accepted friends only — no strangers.",
    steps: [
      "Open the Messages page to see your friends list.",
      "Select a friend and send a message.",
      "New friends must accept an invite first — your privacy is protected.",
    ],
    tip: "No stranger can message you until you accept their invite — your privacy is in your hands.",
  },
  {
    id: "guide",
    title: "How to Use Guide",
    icon: "book",
    keywords: ["guide", "how to use", "sikhao", "tutorial", "features"],
    route: "/how-to-use",
    what: "A detailed, searchable guide to every feature.",
    steps: [
      "Open the How to Use page.",
      "Type a feature name in the search box at the top.",
      "Open a card and follow steps 1-2-3.",
    ],
    tip: "Jump to any section from the table of contents on the left.",
  },
];

/** Keyword scorer: word-boundary phrase match (Roman Urdu + English + Urdu),
 *  longer/more specific phrases win, so "whatsapp order" beats generic chat. */
export function matchHelpEntry(query: string): HelpEntry | null {
  const norm = (t: string) =>
    " " + t.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/\s+/g, " ").trim() + " ";
  const q = norm(query);
  let best: HelpEntry | null = null;
  let bestScore = 0;
  for (const entry of HELP_ENTRIES) {
    let score = 0;
    for (const kw of entry.keywords) {
      const k = norm(kw);
      if (k.trim() && q.includes(k)) score += k.trim().length + k.trim().split(" ").length * 4;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  return bestScore > 0 ? best : null;
}
