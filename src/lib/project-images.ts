/** Images-first project flow: collect Pollinations images, then write code. */
export const MAX_PROJECT_IMAGES = 6;
export const projectImagePlaceholder = (index: number) => `PROJECT_IMG_${index + 1}`;

export type ProjectImageSlot = { label: string; prompt: string; wide?: boolean | undefined };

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

/** Restore collected image URLs from a previous request's tool output (resume/continue). */
export function collectedImagesFromParts(parts: readonly unknown[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of parts) {
    const t = part as { type?: string; output?: { collected?: Array<{ placeholder?: string; url?: string }> } };
    if (t.type !== "tool-collect_project_images") continue;
    for (const c of t.output?.collected ?? []) {
      if (c.placeholder && c.url && /^https:\/\//.test(c.url)) map.set(c.placeholder, c.url);
    }
  }
  return map;
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// Models love using a big emoji (🍔🍕☕) as the card/hero "image" even after
// real images were collected. An element whose whole content is emoji is a
// visual placeholder, not copy — swap it for a real <img> in place, so the
// photo lands where the user looks instead of a gallery at the page bottom.
// Small inline spans (📞 in a button) stay unless they look like a visual slot.
const EMOJI_ONLY = /^[\p{Extended_Pictographic}\uFE0F\u200D\s]+$/u;
const VISUAL_HINT = /icon|image|img|photo|thumb|hero|media|visual|emoji|avatar|banner|product|dish|food|gallery|picture/i;
const LARGE_FONT = /font-size\s*:\s*(?:[2-9]\d|\d{3,})px|font-size\s*:\s*(?:[1-9]\d*(?:\.\d+)?rem|[2-9](?:\.\d+)?em)/i;

function replaceEmojiVisuals(html: string, nextUrl: () => string | null) {
  return html.replace(/<(div|span|figure|p|section|article|li)\b([^>]*)>([^<]{1,40})<\/\1>/gi, (whole, tag: string, attrs: string, inner: string) => {
    const text = inner.trim();
    if (!text || [...text].length > 12 || !EMOJI_ONLY.test(text) || !/\p{Extended_Pictographic}/u.test(text)) return whole;
    // Ratings/hearts/checks are copy, not image placeholders.
    if (/^[⭐★☆❤️♥✔✓✖🔥\uFE0F\s]+$/u.test(text) || /rating|stars?|review|heart|like|badge/i.test(attrs)) return whole;
    const block = /^(div|figure|p|section|article)$/i.test(tag);
    if (!block && !VISUAL_HINT.test(attrs) && !LARGE_FONT.test(attrs)) return whole;
    const url = nextUrl();
    if (!url) return whole;
    const cls = attrs.match(/\bclass\s*=\s*"([^"]*)"/i)?.[1] ?? attrs.match(/\bclass\s*=\s*'([^']*)'/i)?.[1];
    const label = attrs.match(/\b(?:aria-label|title)\s*=\s*"([^"]*)"/i)?.[1] ?? "";
    return `<img src="${esc(url)}" alt="${esc(label)}" loading="lazy"${cls ? ` class="${esc(cls)}"` : ""} style="width:100%;height:100%;min-height:180px;object-fit:cover;display:block;border-radius:inherit">`;
  });
}

/**
 * Swap collected placeholders for real images and GUARANTEE they appear:
 * models/templates often omit placeholders or invent stock URLs, so any
 * collected image not placed gets swapped into an existing non-logo <img>,
 * and leftovers are injected as a gallery before </main>/</body>.
 * Failed slots get a gradient, never a broken img.
 */
const PROTECTED_RE = /(<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>)/gi;
/** Apply an HTML transform only outside <script>/<style>: rewriting emoji
 * blocks or <img> tags inside JS strings injects unescaped quotes and
 * kills the whole page script (blank published body, Aura Bistro). */
function outsideProtected(html: string, fn: (part: string) => string) {
  return html.split(PROTECTED_RE).map((part, i) => (i % 2 ? part : fn(part))).join("");
}

export function applyProjectImages(html: string, images: ReadonlyMap<string, string>) {
  let result = html;
  const placed = new Set<string>();
  for (const [placeholder, url] of images) {
    const re = new RegExp(`\\{\\{?\\s*${placeholder}\\s*\\}?\\}|${placeholder}`, "gi");
    if (re.test(result)) { result = result.replace(re, url); placed.add(placeholder); }
  }
  result = result.replace(/PROJECT_IMG_\d+/gi, FALLBACK);
  const missing = [...images].filter(([ph]) => !placed.has(ph)).map(([, url]) => url);
  // Emoji-as-image blocks get first claim on unplaced collected images;
  // leftovers reuse collected images (CSS crop) rather than staying emoji.
  const all = [...images.values()];
  let cycle = 0;
  const nextUrl = () => missing.shift() ?? (all.length ? all[cycle++ % all.length] : null);
  // JS-rendered cards often carry emoji:"🍔" in data and inject it via
  // innerHTML; swap that field for a real img tag too.
  if (/innerHTML/.test(result)) {
    result = result.replace(/\b(emoji|icon)\s*:\s*(["'`])([\p{Extended_Pictographic}\uFE0F\u200D\s]{1,12})\2/gu, (whole, key: string) => {
      const url = nextUrl();
      return url ? `${key}: "<img src=\\"${esc(url)}\\" alt=\\"\\" loading=\\"lazy\\" style=\\"width:100%;height:100%;min-height:180px;object-fit:cover;display:block;border-radius:inherit\\">"` : whole;
    });
  }
  result = outsideProtected(result, (part) => replaceEmojiVisuals(part, () => nextUrl() ?? null));
  if (!missing.length) return result;
  // Swap into existing imgs that are not the logo (stock/placeholder/gradient art).
  result = outsideProtected(result, (part) => part.replace(/<img\b[^>]*>/gi, (tag) => {
    if (!missing.length || /logo|PROJECT_LOGO/i.test(tag)) return tag;
    const url = missing.shift()!;
    return /\bsrc\s*=/i.test(tag)
      ? tag.replace(/\bsrc\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, `src="${esc(url)}"`)
      : tag.replace(/<img/i, `<img src="${esc(url)}"`);
  }));
  if (!missing.length) return result;
  const gallery = `<section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;padding:24px;max-width:1200px;margin:auto">${missing.map(url => `<img src="${esc(url)}" alt="" loading="lazy" style="width:100%;height:260px;object-fit:cover;border-radius:16px">`).join("")}</section>`;
  let injected = false;
  result = outsideProtected(result, (part) => {
    if (injected) return part;
    if (/<\/main>/i.test(part)) { injected = true; return part.replace(/<\/main>/i, `${gallery}</main>`); }
    if (/<\/body>/i.test(part)) { injected = true; return part.replace(/<\/body>/i, `${gallery}</body>`); }
    return part;
  });
  return injected ? result : result + gallery;
}
