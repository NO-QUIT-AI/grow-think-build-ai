/**
 * Website Library: turns a finished website into a structure-only skeleton (no names, phones,
 * addresses, photos, prices or free text) and rebuilds a fresh draft from it for another user.
 * Pure and browser-safe; storage and access checks live in website-library.server.ts.
 */
export const SITE_TYPES = ["shop", "restaurant", "salon", "clinic", "company", "portfolio", "school", "gym", "other"] as const;
export type SiteType = (typeof SITE_TYPES)[number];
export const SECTION_TAGS = ["menu", "prices", "booking", "gallery", "about", "services", "contact", "testimonials", "team", "products", "faq", "blog"] as const;
export type SectionTag = (typeof SECTION_TAGS)[number];
export type Slot = { id: number; role: string; words: number };
export type Skeleton = { skeleton: string; slots: Slot[]; reusable: boolean; reason: string | null };
export type FillInput = {
  name: string; tagline?: string | undefined; phone?: string | undefined; whatsapp?: string | undefined;
  email?: string | undefined; address?: string | undefined; color?: string | undefined; texts?: Record<string, string> | undefined;
};

const TYPE_WORDS: Record<Exclude<SiteType, "other">, RegExp> = {
  shop: /\b(shop|store|dukaa?n|e-?commerce|mart|boutique|traders?|hardware|grocery|kiryana|garments?|mobile shop)\b/gi,
  restaurant: /\b(restaurant|caf[eé]|coffee|biryani|pizza|burger|bakery|dhaba|food|bbq|grill|kitchen|eatery|tea house|chai)\b/gi,
  salon: /\b(salon|saloon|barber|beauty|parlou?r|spa|hair ?(cut|dresser|style)|makeup)\b/gi,
  clinic: /\b(clinic|doctor|dental|dentist|hospital|medical|physio|pharmacy|health ?care)\b/gi,
  company: /\b(company|agency|corporate|consult\w*|firm|solutions|startup|software house|enterprise|construction|logistics)\b/gi,
  portfolio: /\b(portfolio|resume|freelanc\w*|photographer|my work|personal (site|website|brand))\b/gi,
  school: /\b(school|academy|tuition|college|coaching|institute|madrasa)\b/gi,
  gym: /\b(gym|fitness|yoga|crossfit|personal trainer)\b/gi,
};
const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;
const visibleText = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<[^>]+>/g, " ");

/** Title/summary/request words count three times as much as words found in the page body. */
export function classifySiteType(label: string, html = ""): SiteType {
  if (/\b(game|calculator|quiz|todo|to-do|dashboard|tracker|converter|puzzle)\b/i.test(label)) return "other";
  const body = visibleText(html).slice(0, 20000);
  let best: SiteType = "other"; let top = 0;
  for (const [type, re] of Object.entries(TYPE_WORDS) as [SiteType, RegExp][]) {
    const score = count(label, re) * 3 + Math.min(3, count(body, re));
    if (score > top) { top = score; best = type; }
  }
  return top >= 2 ? best : "other";
}

const SECTION_WORDS: Record<SectionTag, RegExp> = {
  menu: /\bmenu\b/i, prices: /\b(pric\w*|rates?|packages?|plans?)\b/i, booking: /\b(book\w*|appointments?|reserv\w*)\b/i,
  gallery: /\b(gallery|photos)\b/i, about: /\babout\b/i, services: /\bservices?\b/i, contact: /\bcontact\b/i,
  testimonials: /\b(testimonials?|reviews?)\b/i, team: /\b(team|staff|doctors|barbers|stylists)\b/i,
  products: /\b(products?|catalog\w*|cart|collection)\b/i, faq: /\b(faqs?|questions)\b/i, blog: /\b(blog|articles|news)\b/i,
};
/** Sections come from ids, classes and headings only, so body copy cannot invent a section. */
export function detectSections(html: string): SectionTag[] {
  const bare = html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const marks = [...bare.matchAll(/\b(?:id|class)\s*=\s*["']([^"']*)["']/gi)].map(m => m[1] ?? "");
  const heads = [...bare.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/gi)].map(m => (m[1] ?? "").replace(/<[^>]+>/g, " "));
  const text = [...marks, ...heads].join(" ").replace(/[-_]/g, " ")
    .replace(/\b(nav|mobile|hamburger|side|drop ?down)\s?menu\b|\bmenu\s?(toggle|btn|button|icon|open|close|links?|bar)\b/gi, " ");
  return SECTION_TAGS.filter(tag => SECTION_WORDS[tag].test(text));
}

export const PLACEHOLDER_IMG = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a94a6"/><stop offset="1" stop-color="#c9d0dc"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="140" cy="110" r="34" fill="#fff" opacity=".55"/><path d="M0 300 130 170l80 70 70-50 120 110z" fill="#fff" opacity=".4"/></svg>');
const TOKEN = /<!--[\s\S]*?-->|<![^>]*>|<script\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/script\s*>|<style\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/style\s*>|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g;
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const LABEL_TAGS = new Set(["a", "button", "label", "th", "option", "summary", "legend"]);
const PHONE = /\+?\d(?:[\s-]?\d){8,14}/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PRICE = /(Rs\.?|PKR|₨|\$|€|£|₹|AED|SAR)\s?\d[\d,.]*/gi;
/** Anything a copied script could use to send data out, read the session or load other code. */
const UNSAFE_CODE = /fetch|XMLHttp|WebSocket|EventSource|sendBeacon|import\s*\(|eval|Function\s*\(|cookie|localStorage|sessionStorage|indexedDB|postMessage|parent\b|opener|window\.top|location|\.src\b|\.href\s*=|\.action\b|open\s*\(|atob|fromCharCode|\\x[0-9a-f]|\\u[0-9a-f{]|https?:|wa\.me|www\.|serviceWorker|navigator\.|document\.write|setAttribute|createElement\s*\(\s*["'`](script|iframe|img|link|form|object|embed)/i;
const FONT_HOST = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)\//i;

function escapeRegExp(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function brandPattern(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (!words.length || name.trim().length < 3) return null;
  return new RegExp(words.join("[\\s_-]*"), "gi");
}
const cleanCss = (css: string) => css
  .replace(/@import[^;]+;/gi, m => (/fonts\.googleapis\.com/i.test(m) ? m : ""))
  .replace(/url\(\s*(["']?)([^)"']*)\1\s*\)/gi, (m, _q, u: string) => (/\.(woff2?|ttf|otf|eot)(\?|#|$)/i.test(u) || /^https:\/\/fonts\.gstatic\.com\//i.test(u) ? m : "none"))
  .replace(/content\s*:\s*(["'])((?:\\.|(?!\1).)*)\1/gi, (m, q: string, v: string) => (/[A-Za-z]{4,}|\d{6,}|@/.test(v) ? `content:${q}${q}` : m));
const cleanCode = (code: string, brand: RegExp | null) => {
  let out = code.replace(EMAIL, "{{EMAIL}}").replace(PHONE, "{{PHONE_DIGITS}}").replace(PRICE, "$1 0").replace(/(price\w*["']?\s*[:=]\s*)\d[\d.]*/gi, "$10");
  if (brand) out = out.replace(brand, "brand");
  return out;
};
const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * Removes every personal detail and all free text, leaving layout, sections, buttons and colours.
 * `reusable` is false when the page carries code or content that cannot be proven safe to hand to another user.
 */
export function toSkeleton(html: string, name: string): Skeleton {
  const brand = brandPattern(name);
  const slots: Slot[] = [];
  const stack: { tag: string; id: string }[] = [];
  let reason: string | null = null;
  const fail = (why: string) => { reason ??= why; };
  const attrs = (tag: string) => tag.replace(/\s([a-zA-Z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g, (whole, key: string, _v, a?: string, b?: string) => {
    const k = key.toLowerCase(); const v = a ?? b ?? ""; const put = (value: string) => ` ${key}="${value.replace(/"/g, "&quot;")}"`;
    if (k.startsWith("on")) { if (UNSAFE_CODE.test(v)) fail("unsafe script"); return put(cleanCode(v, brand)); }
    if (k === "href") {
      if (/^\s*#/.test(v)) return whole;
      if (/^\s*tel:/i.test(v)) return put("tel:{{PHONE}}");
      if (/^\s*mailto:/i.test(v)) return put("mailto:{{EMAIL}}");
      if (/wa\.me|whatsapp/i.test(v)) return put("https://wa.me/{{WHATSAPP}}");
      if (/^\s*javascript:/i.test(v)) fail("unsafe script");
      return put("#");
    }
    if (k === "src" || k === "poster" || k === "data" || k === "srcset" || k === "action" || k === "formaction" || k === "srcdoc" || k === "ping") return "";
    if (k === "style") return put(cleanCss(v));
    if (k === "alt" || k === "value" || k === "content") return put("");
    if (["class", "id", "d", "points", "viewbox", "transform", "type", "name", "for", "rel", "target", "role", "lang", "charset", "width", "height"].includes(k) || k.startsWith("stroke") || k.startsWith("fill") || ["x", "y", "cx", "cy", "r", "rx", "ry", "x1", "x2", "y1", "y2", "offset", "stop-color", "opacity"].includes(k)) return whole;
    const text = brand ? v.replace(brand, "{{NAME}}") : v;
    return put(wordsOf(text) > 4 || /\d{4,}|@/.test(text) ? "" : text);
  });
  const out: string[] = [];
  for (const m of html.matchAll(TOKEN)) {
    const tok = m[0];
    if (tok.startsWith("<!--")) continue;
    if (tok.startsWith("<!")) { if (/^<!doctype/i.test(tok)) out.push("<!doctype html>"); continue; }
    if (/^<script\b/i.test(tok)) {
      const open = tok.slice(0, tok.indexOf(">") + 1);
      if (/\bsrc\s*=/i.test(open)) { fail("external script"); continue; }
      if (/type\s*=\s*["']?application\/(ld\+)?json/i.test(open)) continue;
      const body = tok.slice(open.length).replace(/<\/script\s*>$/i, "");
      if (UNSAFE_CODE.test(body)) fail("unsafe script");
      for (const lit of body.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
        const plain = (lit[2] ?? "").replace(/<[^>]+>|\$\{[^}]*\}/g, " ");
        if (wordsOf(plain) >= 4 && /[A-Za-z]{3,}/.test(plain)) { fail("text inside script"); break; }
      }
      out.push(`<script>${cleanCode(body, brand)}</script>`);
      continue;
    }
    if (/^<style\b/i.test(tok)) {
      const body = tok.slice(tok.indexOf(">") + 1).replace(/<\/style\s*>$/i, "");
      out.push(`<style>${brand ? cleanCss(body).replace(brand, "brand") : cleanCss(body)}</style>`);
      continue;
    }
    if (tok.startsWith("</")) {
      const tag = tok.slice(2).replace(/[\s>].*$/s, "").toLowerCase();
      const at = stack.findLastIndex(s => s.tag === tag);
      if (at >= 0) stack.length = at;
      out.push(`</${tag}>`);
      continue;
    }
    if (tok.length > 1 && tok.startsWith("<")) {
      const tag = tok.slice(1).replace(/[\s/>].*$/s, "").toLowerCase();
      if (tag === "base" || tag === "object" || tag === "embed" || tag === "noscript") { if (tag !== "base") fail("embedded content"); continue; }
      if (tag === "meta") { if (/charset|name\s*=\s*["']viewport/i.test(tok)) out.push(tok); continue; }
      if (tag === "link") {
        const href = /href\s*=\s*["']([^"']*)["']/i.exec(tok)?.[1] ?? "";
        if (/rel\s*=\s*["']?(stylesheet|preconnect)/i.test(tok) && FONT_HOST.test(href)) out.push(tok);
        continue;
      }
      let clean = attrs(tok);
      if (tag === "img") clean = clean.replace(/^<img/i, `<img src="${PLACEHOLDER_IMG}"`);
      if (tag === "iframe") { clean = clean.replace(/^<iframe/i, '<iframe src="about:blank" sandbox=""'); }
      if (tag === "video" || tag === "audio" || tag === "source") fail("media file");
      out.push(clean);
      if (!VOID.has(tag) && !/\/>$/.test(tok)) stack.push({ tag, id: /\sid\s*=\s*["']([^"']*)["']/i.exec(tok)?.[1] ?? "" });
      continue;
    }
    // Text node
    const text = tok;
    const core = text.trim();
    if (!core) { out.push(text); continue; }
    const lead = text.slice(0, text.length - text.trimStart().length);
    const tail = text.slice(text.trimEnd().length);
    const here = stack.at(-1)?.tag ?? "body";
    if (here === "title") { out.push("{{TITLE}}"); continue; }
    if (here === "textarea") continue;
    if (!/[\p{L}\d]/u.test(core.replace(/&[a-z#0-9]+;/gi, ""))) { out.push(text); continue; } // icons, arrows, stars
    const label = stack.some(s => LABEL_TAGS.has(s.tag));
    if (label && wordsOf(core) <= 3 && !/\d|@/.test(core)) { out.push(lead + (brand ? core.replace(brand, "{{NAME}}") : core) + tail); continue; }
    const section = stack.findLast(s => s.id)?.id.replace(/[^\w-]/g, "").slice(0, 24);
    const price = PRICE.test(core) || /^\s*[\d,.]+\s*\/?-?\s*$/.test(core) && stack.some(s => s.tag !== "body");
    PRICE.lastIndex = 0;
    const id = slots.length + 1;
    slots.push({ id, role: `${price && wordsOf(core) <= 3 ? "price" : here}${section ? ` in #${section}` : ""}`, words: Math.min(80, wordsOf(core)) });
    out.push(`${lead}{{T${id}}}${tail}`);
  }
  const skeleton = out.join("");
  if (slots.length > 400) fail("too many text blocks");
  if (slots.length < 3) fail("not a content page");
  if (personalTraces(skeleton).length) fail("personal detail left");
  return { skeleton, slots, reusable: reason === null, reason };
}

/** Phone numbers and emails still present in page text or links (styles and vector shapes ignored). */
export function personalTraces(html: string): string[] {
  const bare = html.replace(/<style\b[\s\S]*?<\/style\s*>/gi, " ").replace(/data:image\/[^"')\s]+/gi, " ")
    .replace(/\s(d|points|viewBox|transform|style|class|id)\s*=\s*("[^"]*"|'[^']*')/gi, " ");
  return [...(bare.match(EMAIL) ?? []), ...(bare.match(PHONE) ?? [])];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function toHex(h: number, s: number, l: number) {
  const f = (n: number) => { const k = (n + h / 30) % 12; const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
function parseHex(hex: string): [number, number, number] | null {
  const h = hex.replace("#", "");
  const full = h.length === 3 || h.length === 4 ? [...h.slice(0, 3)].map(c => c + c).join("") : h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}
const mod360 = (n: number) => ((n % 360) + 360) % 360;
/** Rotates every coloured (non-grey) value inside CSS declarations by the same hue angle. */
export function shiftColors(css: string, delta: number) {
  const turn = (r: number, g: number, b: number) => { const [h, s, l] = toHsl(r, g, b); return s < 0.12 ? null : toHex(mod360(h + delta), s, l); };
  return css.replace(/:\s*([^;{}]+)(?=[;}]|$)/g, value => value
    .replace(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi, (m, h: string) => { const rgb = parseHex(h); const next = rgb && turn(...rgb); return next ? next + (h.length === 8 ? h.slice(6) : "") : m; })
    .replace(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/gi, (m, r: string, g: string, b: string) => { const next = turn(+r, +g, +b); const rgb = next && parseHex(next); return rgb ? `${m.startsWith("rgba") ? "rgba" : "rgb"}(${rgb[0]}, ${rgb[1]}, ${rgb[2]}` : m; })
    .replace(/hsla?\(\s*(-?[\d.]+)(deg)?(?=[\s,]+[\d.]+%)/gi, (m, h: string) => m.replace(h, String(Math.round(mod360(+h + delta))))));
}
/** The most used saturated colour of a page, as a hue angle. */
function mainHue(html: string) {
  const tally = new Map<number, number>();
  for (const m of html.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const rgb = parseHex(m[1] ?? ""); if (!rgb) continue;
    const [h, s, l] = toHsl(...rgb); if (s < 0.3 || l < 0.15 || l > 0.9) continue;
    const bucket = Math.round(h / 15) * 15; tally.set(bucket, (tally.get(bucket) ?? 0) + 1);
  }
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
export function normalizeHex(color: string | undefined) {
  const c = color?.trim() ?? "";
  return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : /^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map(x => x + x).join("")}`.toLowerCase() : null;
}
const digits = (s: string | undefined) => (s ?? "").replace(/\D/g, "").slice(0, 15);

/** Text for a slot nobody wrote: the business name for the main heading, otherwise empty (or sample words in the owner preview). */
function fallbackText(slot: Slot, name: string, sample: boolean) {
  if (slot.role.startsWith("h1")) return name;
  if (!sample) return "";
  if (slot.role.startsWith("price")) return "—";
  return slot.words <= 3 ? "Sample text" : `Sample text ${"lorem ipsum ".repeat(Math.min(10, Math.ceil(slot.words / 2))).trim()}.`;
}

/** Builds a new page from a skeleton: new owner's details, a shifted colour scheme and a restyled button shape. */
export function fillSkeleton(skeleton: string, slots: Slot[], input: FillInput, sample = false): string {
  const name = input.name.trim().slice(0, 80) || "My Business";
  const seed = hash(name.toLowerCase());
  const userHex = normalizeHex(input.color);
  const base = mainHue(skeleton);
  let delta = [28, 45, 62, -28, -45, -62][seed % 6] ?? 45;
  if (userHex && base !== null) { const rgb = parseHex(userHex); if (rgb) delta = toHsl(...rgb)[0] - base; }
  if (sample) delta = 0;
  const texts = input.texts ?? {};
  const byId = new Map(slots.map(s => [s.id, s]));
  const phone = (input.phone ?? "").replace(/[^\d+\s()-]/g, "").trim().slice(0, 24);
  let html = skeleton.replace(/<style>([\s\S]*?)<\/style>/g, (_m, css: string) => `<style>${shiftColors(css, delta)}</style>`)
    .replace(/\sstyle="([^"]*)"/g, (_m, css: string) => ` style="${shiftColors(css, delta)}"`);
  html = html.replace(/\{\{T(\d+)\}\}/g, (_m, n: string) => {
    const slot = byId.get(Number(n)); const given = (texts[n] ?? texts[`T${n}`] ?? "").trim();
    return esc((given || (slot ? fallbackText(slot, name, sample) : "")).slice(0, 700));
  });
  html = html.replaceAll("{{NAME}}", esc(name)).replaceAll("{{TITLE}}", esc(input.tagline ? `${name} — ${input.tagline.slice(0, 90)}` : name))
    .replaceAll("{{PHONE_DIGITS}}", digits(input.phone) || "0").replaceAll("{{PHONE}}", esc(phone))
    .replaceAll("{{WHATSAPP}}", digits(input.whatsapp || input.phone)).replaceAll("{{EMAIL}}", esc((input.email ?? "").trim().slice(0, 120)));
  const radius = ["8px", "14px", "999px", "4px"][(seed >> 3) % 4];
  const lift = seed % 2 ? "transform:translateY(-2px);" : "filter:brightness(1.08);";
  const polish = `<style>button,.btn,[class*="btn"],[class*="button"],input[type="submit"]{border-radius:${radius}!important;transition:transform .18s ease,filter .18s ease,box-shadow .18s ease}button:hover,.btn:hover,[class*="btn"]:hover,[class*="button"]:hover{${lift}}</style>`;
  const meta = `<meta name="description" content="${esc((input.tagline ?? name).slice(0, 160))}">`;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${meta}${polish}</head>`) : meta + polish + html;
}

export type LibraryCandidate = { id: string; site_type: string; sections: string[]; times_used: number };
/** Same website type is required; then the structure covering the most requested sections, least reused first. */
export function pickMatch<T extends LibraryCandidate>(rows: T[], type: SiteType, wanted: string[]): T | null {
  if (type === "other") return null;
  const scored = rows.filter(r => r.site_type === type).map(r => {
    const hit = wanted.filter(w => r.sections.includes(w)).length;
    return { r, hit, miss: wanted.length - hit };
  }).filter(x => x.hit >= x.miss);
  scored.sort((a, b) => b.hit - a.hit || a.miss - b.miss || a.r.times_used - b.r.times_used);
  return scored[0]?.r ?? null;
}
