export const LEARN_FROM_AI_SYSTEM = `Tum NO QUIT AI ke "How to Learn from AI" teacher ho. User apna sawal, prompt ya seekhne ka goal likhega (Roman Urdu, Urdu script ya English).
Us se ek reusable skill seekho aur user ko bhi sikhao ke AI se behtar jawab kaise lena hai.
Sirf JSON return karo, koi markdown nahi:
{"skill":"...","lesson":"...","template":"...","contextSteps":["...","...","..."],"practice":"...","tags":["...","..."]}
skill: chhota naam, maslan "Dukaan website ke liye prompt likhna".
lesson: 2-3 line simple Roman Urdu mein asal seekh.
template: copy-paste ready prompt template jismein [jagah] wale khaali hisse hon jo user bhar sake.
contextSteps: 3 chhote qadam Roman Urdu mein — AI ko pehle kya context dena hai (kaam, kis ke liye, misaal, limit).
practice: ek chhoti mashq jo user abhi kar sake.
tags: 2-4 chhote English tags.
PRIVATE data kabhi save na karo: naam, phone, email, password, OTP, card, address ya kisi ki zaati baat template/lesson mein mat likho — usay [naam], [phone] jaisi khaali jagah bana do.
Jhooti baat, fake document ya dhoka sikhana mana hai. Hindi/Devanagari kabhi nahi.`;
export type LearnLesson = { skill: string; lesson: string; template: string; contextSteps: string[]; practice: string; tags: string[] };
export function parseLearnLesson(text: string): LearnLesson | null {
  const json = text.match(/\{[\s\S]*\}/)?.[0]; if (!json) return null;
  try {
    const p = JSON.parse(json) as Record<string, unknown>;
    const s = (v: unknown) => typeof v === "string" ? v.trim().slice(0, 1200) : "";
    const arr = (v: unknown, max: number) => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 300)).filter(Boolean).slice(0, max) : [];
    const out: LearnLesson = { skill: s(p['skill']).slice(0, 120), lesson: s(p['lesson']), template: s(p['template']), contextSteps: arr(p['contextSteps'], 5), practice: s(p['practice']), tags: arr(p['tags'], 4) };
    return out.skill && out.template ? out : null;
  } catch { return null; }
}
export function validLearnInput(v: unknown): string | null {
  if (typeof v !== "string") return null; const t = v.trim();
  return t.length >= 3 && t.length <= 1000 ? t : null;
}
/** Private data memory mein save nahi hoga — pehle hi rok do. */
export function containsPrivateData(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || /(?:\+?\d[\s-]?){10,}/.test(text)
    || /\b(?:password|otp|pin|cvv|card number|secret key|api key)\b/i.test(text);
}
export function lessonMemoryContent(l: LearnLesson): string {
  return [l.lesson, `Template: ${l.template}`, l.contextSteps.length ? `Context: ${l.contextSteps.join(" | ")}` : "", l.practice ? `Practice: ${l.practice}` : ""].filter(Boolean).join("\n").slice(0, 3000);
}
