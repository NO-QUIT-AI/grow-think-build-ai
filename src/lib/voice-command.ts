// Bol Kar Kaam Karo: a spoken/typed Roman Urdu (or English/Urdu) command
// is parsed on-device into one of the free tools plus prefill fields.
// No AI call, no server, no account — guests can use it and nothing the
// user says leaves the phone. Parsing is deliberately conservative:
// fields are only filled when the words are clear, and the target tool
// always shows the result for the user to check before downloading.

export type VoiceTool = "invoice" | "whatsapp-order" | "logo" | "cv";

export type VoicePrefill = {
  tool: VoiceTool;
  businessName?: string;
  customerName?: string;
  personName?: string;
  role?: string;
  phone?: string;
  amount?: string;
  itemName?: string;
};

export type ParsedVoiceCommand = {
  tool: VoiceTool | null;
  prefill: VoicePrefill | null;
};

export const VOICE_TOOL_ROUTES: Record<VoiceTool, string> = {
  invoice: "/invoice-maker",
  "whatsapp-order": "/whatsapp-order-maker",
  logo: "/logo-maker",
  cv: "/cv",
};

const INTENT_WORDS: Record<VoiceTool, string[]> = {
  invoice: ["invoice", "bill", "rasid", "raseed", "receipt", "انوائس", "بل", "رسید"],
  "whatsapp-order": [
    "whatsapp",
    "order link",
    "order wala",
    "واٹس ایپ",
    "واٹساپ",
    "آرڈر لنک",
  ],
  logo: ["logo", "لوگو"],
  cv: ["cv", "resume", "سی وی", "ریزیومے", "ریزومے"],
};

// Words that must never be taken as a person's or shop's name.
const STOP_WORDS = new Set([
  "meri", "mera", "mere", "mujhe", "mujy", "ka", "ki", "ke", "ko", "liye",
  "banao", "bana", "banao", "banana", "chahiye", "dukan", "dukaan", "shop",
  "business", "naam", "name", "customer", "samaan", "saman", "cheez",
  "invoice", "bill", "logo", "cv", "resume", "whatsapp", "order", "link",
  "ek", "aik", "aur", "hai", "ho", "kar", "karo", "do", "de", "se", "par",
  "main", "mein", "hun", "hoon", "job", "kaam", "wala", "wali", "the", "a",
  "an", "for", "my", "make", "please", "rupee", "rupees", "dirham", "aed",
  "pkr", "rs",
]);

function cleanName(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const words = raw
    .replace(/[.,!?;:()"']/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w));
  const name = words.slice(0, 4).join(" ").trim();
  return name.length >= 2 ? titleCase(name) : undefined;
}

function titleCase(value: string): string {
  return value.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function extractPhone(text: string): string | undefined {
  const match = text.match(/\+?\d[\d\s-]{6,}\d/);
  if (!match) return undefined;
  const digits = match[0].replace(/[^\d+]/g, "");
  const onlyDigits = digits.replace(/\D/g, "");
  // A phone has 7+ digits; a plain amount like 500 must not become one.
  return onlyDigits.length >= 7 ? digits : undefined;
}

function extractAmount(text: string, phone: string | undefined): string | undefined {
  const withoutPhone = phone ? text.replace(phone, " ") : text;
  const match = withoutPhone.match(
    /(\d[\d,]*)\s*(?:ka|ki|ke|rupee|rupees|dirham|aed|pkr|rs\b|\/-)/i,
  ) ?? withoutPhone.match(/(?:aed|pkr|rs\.?)\s*(\d[\d,]*)/i);
  if (!match) return undefined;
  const amount = match[1]!.replace(/,/g, "");
  return Number(amount) > 0 ? amount : undefined;
}

export function parseVoiceCommand(raw: string): ParsedVoiceCommand {
  const text = ` ${raw.trim().toLowerCase()} `;
  if (text.trim().length < 3) return { tool: null, prefill: null };

  let tool: VoiceTool | null = null;
  let bestIndex = Infinity;
  (Object.keys(INTENT_WORDS) as VoiceTool[]).forEach((candidate) => {
    for (const word of INTENT_WORDS[candidate]) {
      const index = text.indexOf(word);
      if (index >= 0 && index < bestIndex) {
        bestIndex = index;
        tool = candidate;
      }
    }
  });
  if (!tool) return { tool: null, prefill: null };

  const phone = extractPhone(raw);
  const amount = extractAmount(raw, phone);
  const prefill: VoicePrefill = { tool, ...(phone ? { phone } : {}), ...(amount ? { amount } : {}) };

  // "dukan ka naam Al Noor Mart" / "business name Al Noor"
  const namedBusiness = raw.match(
    /(?:dukan|dukaan|shop|business)\s+(?:ka\s+)?(?:naam|name)\s+(.+?)(?:\s+(?:ka|ki|ke)\s+(?:invoice|bill|logo|order)|\s+banao|\s+bana\b|$)/i,
  );
  // "Al Noor Mart ka logo" / "logo Al Noor Mart ke liye"
  const logoOf = raw.match(/(.+?)\s+(?:ka|ki|ke)\s+logo/i);
  const logoFor = raw.match(/logo\s+(.+?)\s+(?:ke|ki|ka)\s+liye/i);
  // "meri dukan Al Noor Mart ka invoice"
  const myShop = raw.match(/(?:meri|my)\s+(?:dukan|dukaan|shop)\s+(.+?)(?:\s+(?:ka|ki|ke)\s+|\s+banao|$)/i);
  const businessName =
    cleanName(namedBusiness?.[1]) ??
    (tool === "logo" ? cleanName(logoFor?.[1]) ?? cleanName(logoOf?.[1]) : undefined) ??
    cleanName(myShop?.[1]);
  if (businessName) prefill.businessName = businessName;

  // "Ahmed ko 500 ka samaan" / "customer Ahmed"
  const customerKo = raw.match(/([A-Za-z][A-Za-z ]{1,30}?)\s+ko\s+\d/i);
  const customerNamed = raw.match(/customer\s+(?:ka\s+naam\s+)?([A-Za-z][A-Za-z ]{1,30}?)(?:\s+\d|\s+ko\b|$)/i);
  if (tool === "invoice") {
    const customerName = cleanName(customerNamed?.[1]) ?? cleanName(customerKo?.[1]);
    if (customerName) prefill.customerName = customerName;
    if (/samaan|saman|cheez|items?/i.test(raw)) prefill.itemName = "Samaan";
  }

  // "mera naam Imran Jamil" / "main driver hun" / "driver ki job ke liye CV"
  if (tool === "cv") {
    const myName = raw.match(/(?:mera\s+naam|my\s+name\s+is)\s+([A-Za-z][A-Za-z ]{1,40}?)(?:\s+(?:hai|hun|hoon)\b|\s+main\b|,|$)/i);
    const personName = cleanName(myName?.[1]);
    if (personName) prefill.personName = personName;
    const roleHun = raw.match(/main\s+([A-Za-z][A-Za-z ]{1,30}?)\s+(?:hun|hoon)\b/i);
    const roleJob = raw.match(/([A-Za-z][A-Za-z ]{1,30}?)\s+(?:ki|ka|ke)\s+job/i);
    const role = cleanName(roleJob?.[1]) ?? cleanName(roleHun?.[1]);
    if (role) prefill.role = role;
  }

  // "chai 50, samosa 30 ka whatsapp order" — first priced item only.
  if (tool === "whatsapp-order" && amount) {
    const itemBefore = raw.match(new RegExp(`([A-Za-z][A-Za-z ]{1,25}?)\\s+${amount}\\b`));
    const itemName = cleanName(itemBefore?.[1]);
    if (itemName) prefill.itemName = itemName;
  }

  return { tool, prefill };
}

// --- One-time prefill handoff (this tab only, expires in 10 minutes) ---
const PREFILL_KEY = "nqai-voice-prefill";
const PREFILL_TTL_MS = 10 * 60 * 1000;

export function storeVoicePrefill(prefill: VoicePrefill): void {
  try {
    sessionStorage.setItem(PREFILL_KEY, JSON.stringify({ prefill, at: Date.now() }));
  } catch {
    /* storage unavailable: the tool still opens, just unfilled */
  }
}

export function takeVoicePrefill(tool: VoiceTool): VoicePrefill | null {
  try {
    const raw = sessionStorage.getItem(PREFILL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { prefill?: VoicePrefill; at?: number };
    if (!parsed.prefill || parsed.prefill.tool !== tool) return null;
    sessionStorage.removeItem(PREFILL_KEY);
    if (typeof parsed.at !== "number" || Date.now() - parsed.at > PREFILL_TTL_MS) return null;
    return parsed.prefill;
  } catch {
    return null;
  }
}
