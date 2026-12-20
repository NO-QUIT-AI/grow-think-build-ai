/** Images-first project flow: collect Pollinations images, then write code. */
export const MAX_PROJECT_IMAGES = 6;
export const projectImagePlaceholder = (index: number) => `PROJECT_IMG_${index + 1}`;

export type ProjectImageSlot = { label: string; prompt: string; wide?: boolean };

/** Visual new builds collect images first; games/edits/no-image asks skip it. */
export function needsProjectImages(request: string) {
  const text = request.trim();
  if (!text || /^continue$/i.test(text)) return false;
  if (/\b(game|fix|bug|error|edit|change|update|no images?|without images?|text only)\b|tasveer nahi|image nahi/i.test(text)) return false;
  const build = /\b(build|create|make|design|develop)\b|bana|bna|بناؤ|بنا دو/i.test(text);
  const visual = /\b(web ?site|webpage|landing page|web ?app|app|shop|store|restaurant|hotel|cafe|portfolio|business|clinic|salon|gym|bakery|menu|e-?commerce|real estate|travel|fashion|food)\b|dukaan|ویب ?سائٹ|ایپ|دکان/i.test(text);
  return build && visual;
}

export function cleanImageSlots(slots: readonly ProjectImageSlot[]): ProjectImageSlot[] {
  const seen = new Set<string>();
  const out: ProjectImageSlot[] = [];
  for (const slot of slots) {
    const prompt = slot.prompt.trim().slice(0, 500);
    const label = slot.label.trim().slice(0, 60) || `Image ${out.length + 1}`;
    if (!prompt || seen.has(prompt.toLowerCase())) continue;
    seen.add(prompt.toLowerCase());
    out.push({ label, prompt, wide: Boolean(slot.wide) });
    if (out.length >= MAX_PROJECT_IMAGES) break;
  }
  return out;
}

const FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1024' height='768'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%2300b8c9'/%3E%3Cstop offset='1' stop-color='%2300333d'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='1024' height='768' fill='url(%23g)'/%3E%3C/svg%3E";

/** Swap collected placeholders for real images; failed slots get a gradient, never a broken img. */
export function applyProjectImages(html: string, images: ReadonlyMap<string, string>) {
  let result = html;
  for (const [placeholder, url] of images) result = result.replaceAll(placeholder, url);
  return result.replace(/PROJECT_IMG_\d+/g, FALLBACK);
}
