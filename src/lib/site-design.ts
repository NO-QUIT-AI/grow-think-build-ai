/**
 * Website Maker: a website is described by a small design (fixed layout options and colour codes only)
 * and drawn here from that design plus the owner's own details. Pure and browser-safe.
 * A design can never carry names, text, photos or contact details, so it is safe to reuse for another person.
 */
import { normalizeHex, type SiteType, SITE_TYPES } from "./website-library";

const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  (typeof value === "string" && (options as readonly string[]).includes(value.toLowerCase().trim()) ? value.toLowerCase().trim() as T : fallback);

export const HEADERS = ["left", "center", "split"] as const;
export const FILLS = ["plain", "accent", "dark"] as const;
export const HEROES = ["split", "split-reverse", "centered", "cover"] as const;
export const HERO_FILLS = ["plain", "soft", "accent"] as const;
export const SHAPES = ["square", "rounded", "pill"] as const;
export const BUTTON_STYLES = ["solid", "outline"] as const;
export const ALIGNS = ["left", "center"] as const;
export const CARD_STYLES = ["shadow", "border", "flat"] as const;
export const PHOTO_SHAPES = ["square", "wide", "tall", "circle"] as const;
export const FONTS = ["sans", "serif", "rounded", "display"] as const;
export const SECTIONS = ["items", "about", "features", "contact"] as const;
export type SectionName = (typeof SECTIONS)[number];

export type DesignSpec = {
  colors: { bg: string; surface: string; text: string; accent: string; header: string | null; hero: string | null };
  header: (typeof HEADERS)[number]; headerFill: (typeof FILLS)[number];
  hero: (typeof HEROES)[number]; heroFill: (typeof HERO_FILLS)[number];
  buttonShape: (typeof SHAPES)[number]; buttonStyle: (typeof BUTTON_STYLES)[number]; buttonAlign: (typeof ALIGNS)[number];
  columns: 2 | 3 | 4; cardStyle: (typeof CARD_STYLES)[number]; photoShape: (typeof PHOTO_SHAPES)[number]; cardAlign: (typeof ALIGNS)[number];
  font: (typeof FONTS)[number]; sections: SectionName[];
};

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const luminance = (hex: string) => { const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]; return (hi + 0.05) / (lo + 0.05); };
export const readableOn = (hex: string) => (luminance(hex) > 0.4 ? "#111111" : "#ffffff");
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + ((y[i] ?? v) - v) * t).toString(16).padStart(2, "0")).join("")}`; };

/** Accepts anything (a model's answer, a saved row, a browser request) and returns a complete, valid design. */
export function normalizeDesign(raw: unknown): DesignSpec {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const c = (r["colors"] && typeof r["colors"] === "object" ? r["colors"] : {}) as Record<string, unknown>;
  const hex = (v: unknown, fallback: string) => normalizeHex(typeof v === "string" ? v : undefined) ?? fallback;
  const bg = hex(c["bg"], "#ffffff");
  let text = hex(c["text"], readableOn(bg));
  if (contrast(text, bg) < 4.5) text = readableOn(bg); // a misread colour must never make the page unreadable
  let accent = hex(c["accent"], "#2563eb");
  if (contrast(accent, bg) < 1.3) accent = mix(accent, text, 0.45);
  let surface = hex(c["surface"], mix(bg, text, 0.05));
  if (contrast(text, surface) < 4.5) surface = mix(bg, text, 0.05);
  const columns = Number(r["columns"]);
  const seen = new Set<SectionName>();
  const sections = (Array.isArray(r["sections"]) ? r["sections"] : []).map(s => pick(s, SECTIONS, "items")).filter(s => !seen.has(s) && seen.add(s));
  if (!seen.has("items")) sections.unshift("items");
  if (!seen.has("contact")) sections.push("contact");
  return {
    colors: { bg, surface, text, accent, header: normalizeHex(typeof c["header"] === "string" ? c["header"] : undefined), hero: normalizeHex(typeof c["hero"] === "string" ? c["hero"] : undefined) },
    header: pick(r["header"], HEADERS, "left"), headerFill: pick(r["headerFill"], FILLS, "plain"),
    hero: pick(r["hero"], HEROES, "split"), heroFill: pick(r["heroFill"], HERO_FILLS, "soft"),
    buttonShape: pick(r["buttonShape"], SHAPES, "rounded"), buttonStyle: pick(r["buttonStyle"], BUTTON_STYLES, "solid"), buttonAlign: pick(r["buttonAlign"], ALIGNS, "left"),
    columns: columns === 2 || columns === 4 ? columns : 3, cardStyle: pick(r["cardStyle"], CARD_STYLES, "shadow"),
    photoShape: pick(r["photoShape"], PHOTO_SHAPES, "square"), cardAlign: pick(r["cardAlign"], ALIGNS, "left"),
    font: pick(r["font"], FONTS, "sans"), sections,
  };
}

const PRESETS: Record<SiteType, Partial<DesignSpec>> = {
  shop: { hero: "split", columns: 4, cardStyle: "shadow", photoShape: "square", sections: ["items", "features", "about", "contact"] },
  restaurant: { hero: "cover", font: "serif", columns: 3, photoShape: "wide", buttonShape: "pill", sections: ["items", "about", "contact"] },
  salon: { hero: "split-reverse", font: "serif", columns: 3, photoShape: "tall", buttonShape: "pill", cardAlign: "center", sections: ["items", "about", "features", "contact"] },
  clinic: { hero: "split", font: "rounded", columns: 3, cardStyle: "border", photoShape: "wide", sections: ["items", "features", "about", "contact"] },
  company: { hero: "centered", header: "split", columns: 3, cardStyle: "border", photoShape: "wide", buttonAlign: "center", sections: ["items", "about", "features", "contact"] },
  portfolio: { hero: "centered", font: "display", columns: 2, cardStyle: "flat", photoShape: "wide", buttonAlign: "center", sections: ["items", "about", "contact"] },
  school: { hero: "split", font: "rounded", columns: 3, photoShape: "wide", sections: ["items", "features", "about", "contact"] },
  gym: { hero: "cover", font: "display", columns: 3, cardStyle: "flat", photoShape: "wide", buttonShape: "square", sections: ["items", "features", "about", "contact"] },
  other: { hero: "split", columns: 3, sections: ["items", "about", "contact"] },
};
/** Our own starting design for a kind of business, in the colour the person picked. */
export function defaultDesign(type: SiteType, color?: string): DesignSpec {
  const dark = type === "gym" || type === "portfolio";
  return normalizeDesign({ ...PRESETS[type], colors: { bg: dark ? "#0f1115" : "#ffffff", accent: normalizeHex(color) ?? "#2563eb" } });
}

const seedOf = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
/** A reused design gets the new person's colour and a different button and card style, so two sites never look the same. */
export function varyDesign(design: DesignSpec, name: string, color?: string): DesignSpec {
  const seed = seedOf(name.toLowerCase());
  const next = <T,>(list: readonly T[], current: T, step: number) => list[(list.indexOf(current) + 1 + (step % (list.length - 1))) % list.length] ?? current;
  const accent = normalizeHex(color) ?? mix(design.colors.accent, ["#7c3aed", "#059669", "#ea580c", "#0891b2"][seed % 4] ?? "#7c3aed", 0.6);
  return normalizeDesign({
    ...design, colors: { ...design.colors, accent, header: null, hero: null },
    buttonShape: next(SHAPES, design.buttonShape, seed), cardStyle: next(CARD_STYLES, design.cardStyle, seed >>> 3),
  });
}

export const MAX_ITEMS = 12;
export type SiteItem = { name: string; price: string; photo: string };
export type SiteContent = {
  name: string; siteType: SiteType; tagline: string; about: string; phone: string; whatsapp: string; address: string;
  heroPhoto: string; items: SiteItem[]; points: string[];
};
export const ITEM_WORD: Record<SiteType, string> = {
  shop: "Products", restaurant: "Menu", salon: "Services", clinic: "Services", company: "Services",
  portfolio: "Work", school: "Courses", gym: "Packages", other: "Services",
};
const SECTION_ID: Record<string, string> = { Products: "products", Menu: "menu", Services: "services", Work: "gallery", Courses: "services", Packages: "prices" };
const POINTS: Record<SiteType, string[]> = {
  shop: ["Fair prices", "Quality you can trust", "Friendly service"],
  restaurant: ["Fresh every day", "Family friendly", "Dine in or take away"],
  salon: ["Skilled staff", "Clean and hygienic", "Walk in or book ahead"],
  clinic: ["Qualified staff", "Clean and safe", "Easy appointments"],
  company: ["Experienced team", "On-time delivery", "Clear pricing"],
  portfolio: ["Careful work", "On-time delivery", "Easy to work with"],
  school: ["Caring teachers", "Small classes", "Proven results"],
  gym: ["Modern equipment", "Helpful trainers", "Flexible timings"],
  other: ["Reliable service", "Fair prices", "Friendly support"],
};
/** Words used when the person wrote nothing and no AI text is available, so the page is never empty. */
export function defaultCopy(name: string, type: SiteType) {
  const kind = type === "other" ? "business" : type;
  return {
    tagline: `Welcome to ${name}`,
    about: `${name} is a ${kind} that puts its customers first. Get in touch with us and we will be happy to help.`,
    points: POINTS[type],
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const digits = (s: string) => s.replace(/\D/g, "").slice(0, 15);

/** A ready-made picture drawn in the site's own colour, used when no photo is available at all. */
export function samplePhoto(color: string, variant = 0): string {
  const a = normalizeHex(color) ?? "#2563eb"; const b = mix(a, "#ffffff", 0.55); const c = mix(a, "#000000", 0.25);
  const art = [
    `<circle cx="300" cy="225" r="110" fill="${b}" opacity=".55"/><rect x="230" y="165" width="140" height="120" rx="14" fill="#fff" opacity=".9"/><rect x="255" y="140" width="90" height="40" rx="20" fill="none" stroke="#fff" stroke-width="12" opacity=".9"/>`,
    `<circle cx="210" cy="250" r="90" fill="${b}" opacity=".5"/><circle cx="380" cy="190" r="120" fill="#fff" opacity=".22"/><path d="M150 330l110-130 80 90 50-55 70 95z" fill="#fff" opacity=".85"/>`,
    `<rect x="170" y="130" width="260" height="190" rx="18" fill="#fff" opacity=".88"/><circle cx="240" cy="195" r="26" fill="${a}"/><path d="M190 300l80-80 55 50 40-35 45 65z" fill="${c}" opacity=".7"/>`,
  ][variant % 3] ?? "";
  return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="600" height="450" fill="url(#g)"/>${art}</svg>`);
}

const FONT_STACK: Record<DesignSpec["font"], string> = {
  sans: 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif', serif: 'Georgia,"Times New Roman",serif',
  rounded: '"Trebuchet MS","Segoe UI",Verdana,sans-serif', display: 'Impact,"Arial Black","Segoe UI",sans-serif',
};

/** Draws the complete single-file website. No scripts, so the page is always safe to keep in the library. */
export function renderSite(designInput: DesignSpec, content: SiteContent): string {
  const d = normalizeDesign(designInput);
  const { bg, surface, text, accent } = d.colors;
  const onAccent = readableOn(accent); const muted = mix(text, bg, 0.38); const line = mix(bg, text, 0.14);
  const dark = mix(text, "#000000", luminance(text) > 0.4 ? 0.85 : 0.2);
  const name = esc(content.name.trim().slice(0, 80) || "My Business");
  const word = ITEM_WORD[content.siteType]; const itemsId = SECTION_ID[word] ?? "services";
  const wa = digits(content.whatsapp || content.phone); const tel = content.phone.replace(/[^\d+]/g, "").slice(0, 16);
  const radius = { square: "4px", rounded: "12px", pill: "999px" }[d.buttonShape];
  const ratio = { square: "1/1", wide: "4/3", tall: "3/4", circle: "1/1" }[d.photoShape];
  const headBg = d.colors.header ?? (d.headerFill === "accent" ? accent : d.headerFill === "dark" ? dark : bg);
  const headFg = readableOn(headBg) === readableOn(bg) && !d.colors.header && d.headerFill === "plain" ? text : readableOn(headBg);
  const heroBg = d.hero === "cover" ? (d.colors.hero && luminance(d.colors.hero) < 0.2 ? d.colors.hero : dark) : d.colors.hero ?? (d.heroFill === "accent" ? accent : d.heroFill === "soft" ? surface : bg);
  const heroFg = d.hero === "cover" ? "#ffffff" : readableOn(heroBg) === readableOn(bg) ? text : readableOn(heroBg);
  const heroBtnBg = contrast(accent, heroBg) < 1.6 ? readableOn(heroBg) : accent;
  const cta = wa ? `https://wa.me/${wa}` : tel ? `tel:${tel}` : "#contact";
  const ctaLabel = wa ? "Message us" : tel ? "Call now" : "Contact us";
  const center = d.buttonAlign === "center" || d.hero === "centered";
  const shown = d.sections.filter(s => s !== "items" || content.items.length > 0);
  const nav = shown.map(s => `<a href="#${s === "items" ? itemsId : s}">${s === "items" ? word : s === "features" ? "Why us" : s === "about" ? "About" : "Contact"}</a>`).join("");
  const css = `*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}body{font-family:${FONT_STACK[d.font === "display" ? "sans" : d.font]};background:${bg};color:${text};line-height:1.6}
img{display:block;max-width:100%;height:auto}a{color:inherit;text-decoration:none}h1,h2,h3{font-family:${FONT_STACK[d.font]};line-height:1.15;${d.font === "display" ? "letter-spacing:.02em;text-transform:uppercase;font-weight:400" : ""}}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
.btn{display:inline-block;padding:13px 26px;border-radius:${radius};font-weight:700;border:2px solid ${accent};background:${d.buttonStyle === "solid" ? accent : "transparent"};color:${d.buttonStyle === "solid" ? onAccent : accent};transition:transform .15s ease,filter .15s ease}
.btn:hover{transform:translateY(-2px);filter:brightness(1.07)}
.top{background:${headBg};color:${headFg};border-bottom:1px solid ${headBg === bg ? line : "transparent"};position:sticky;top:0;z-index:5}
.top .wrap{display:flex;align-items:center;gap:16px;padding-top:14px;padding-bottom:14px;flex-wrap:wrap;${d.header === "center" ? "flex-direction:column;gap:8px" : "justify-content:space-between"}}
.brand{font-family:${FONT_STACK[d.font]};font-size:1.35rem;font-weight:800}.top nav{display:flex;gap:18px;flex-wrap:wrap;font-size:.95rem;${d.header === "split" ? "margin:0 auto" : ""}}.top nav a{opacity:.85}.top nav a:hover{opacity:1}
.top .btn{padding:8px 18px;${headBg === bg ? "" : `background:${headFg};color:${headBg};border-color:${headFg}`}}
.hero{background:${heroBg};color:${heroFg};position:relative;overflow:hidden}
.hero .wrap{display:grid;gap:36px;align-items:center;padding-top:64px;padding-bottom:64px;position:relative;${d.hero === "split" || d.hero === "split-reverse" ? "grid-template-columns:1fr 1fr" : ""}${center ? ";text-align:center;justify-items:center" : ""}}
.hero h1{font-size:clamp(2rem,5vw,3.4rem)}.hero p{margin:16px 0 26px;font-size:1.1rem;opacity:.85;max-width:560px}
.hero .btn{background:${d.buttonStyle === "solid" || d.hero === "cover" ? heroBtnBg : "transparent"};color:${d.buttonStyle === "solid" || d.hero === "cover" ? readableOn(heroBtnBg) : heroBtnBg};border-color:${heroBtnBg}}
.hero-photo{width:100%;aspect-ratio:${d.hero === "centered" ? "21/9" : "4/3"};object-fit:cover;border-radius:${d.buttonShape === "square" ? "6px" : "20px"}}
${d.hero === "split-reverse" ? ".hero-text{order:2}" : ""}${d.hero === "cover" ? ".hero-photo{position:absolute;inset:0;height:100%;aspect-ratio:auto;border-radius:0;opacity:.42}.hero .wrap{padding-top:110px;padding-bottom:110px}" : ""}
section{padding:64px 0}section h2{font-size:clamp(1.5rem,3.4vw,2.2rem);margin-bottom:28px;${d.cardAlign === "center" ? "text-align:center" : ""}}
.grid{display:flex;flex-wrap:wrap;gap:22px;justify-content:${d.cardAlign === "center" ? "center" : "flex-start"}}.grid .card{flex:0 0 calc((100% - ${22 * (d.columns - 1)}px) / ${d.columns})}
.card{background:${d.cardStyle === "flat" ? "transparent" : surface};border-radius:${d.buttonShape === "square" ? "6px" : "16px"};overflow:hidden;text-align:${d.cardAlign};${d.cardStyle === "shadow" ? "box-shadow:0 8px 24px rgba(0,0,0,.10)" : d.cardStyle === "border" ? `border:1px solid ${line}` : ""}}
.card img{width:100%;aspect-ratio:${ratio};object-fit:cover;${d.photoShape === "circle" ? "border-radius:50%;width:70%;margin:18px auto 0" : d.cardStyle === "flat" ? "border-radius:14px" : ""}}
.card-body{padding:${d.cardStyle === "flat" ? "12px 2px" : "14px 16px 18px"}}.card h3{font-size:1.05rem}.price{display:inline-block;margin-top:6px;color:${accent};font-weight:800}
.alt{background:${surface}}.about p{max-width:760px;font-size:1.08rem;color:${muted};${d.cardAlign === "center" ? "margin:0 auto;text-align:center" : ""}}
.points{display:grid;gap:18px;grid-template-columns:repeat(3,minmax(0,1fr))}.point{padding:22px;border-radius:14px;border:1px solid ${line};background:${bg};font-weight:700;text-align:${d.cardAlign}}
.point::before{content:"";display:block;width:34px;height:6px;border-radius:6px;background:${accent};margin:${d.cardAlign === "center" ? "0 auto 14px" : "0 0 14px"}}
.contact{background:${dark};color:#fff;text-align:center}.contact p{opacity:.85;margin:6px 0}.contact .btn{margin-top:18px;background:${accent};color:${onAccent}}
footer{padding:22px 0;text-align:center;font-size:.85rem;color:${muted}}
@media(max-width:820px){.hero .wrap{grid-template-columns:1fr}.hero-text{order:0}.grid .card{flex-basis:calc((100% - 22px) / 2)}.points{grid-template-columns:1fr}.top nav{gap:12px;font-size:.88rem}section{padding:44px 0}}
@media(max-width:420px){.grid{gap:12px}.grid .card{flex-basis:${d.columns === 2 ? "100%" : "calc((100% - 12px) / 2)"}}}`;
  const cards = content.items.slice(0, MAX_ITEMS).map(item => `<article class="card"><img src="${esc(item.photo)}" alt="${esc(item.name)}" loading="lazy" width="600" height="450"><div class="card-body"><h3>${esc(item.name)}</h3>${item.price.trim() ? `<span class="price">${esc(item.price.trim())}</span>` : ""}</div></article>`).join("");
  const blocks: Record<SectionName, string> = {
    items: `<section id="${itemsId}"><div class="wrap"><h2>Our ${word}</h2><div class="grid">${cards}</div></div></section>`,
    about: `<section id="about" class="about alt"><div class="wrap"><h2>About us</h2><p>${esc(content.about)}</p></div></section>`,
    features: `<section id="features"><div class="wrap"><h2>Why choose us</h2><div class="points">${content.points.slice(0, 3).map(p => `<div class="point">${esc(p)}</div>`).join("")}</div></div></section>`,
    contact: `<section id="contact" class="contact"><div class="wrap"><h2>Contact us</h2>${content.address.trim() ? `<p>${esc(content.address.trim())}</p>` : ""}${tel ? `<p><a href="tel:${tel}">${esc(content.phone.trim())}</a></p>` : ""}<a class="btn" href="${cta}">${ctaLabel}</a></div></section>`,
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title><meta name="description" content="${esc(content.tagline.slice(0, 160))}"><style>${css}</style></head><body>
<header class="top"><div class="wrap"><a class="brand" href="#home">${name}</a><nav>${nav}</nav>${d.header === "center" ? "" : `<a class="btn" href="${cta}">${ctaLabel}</a>`}</div></header>
<section id="home" class="hero" style="padding:0"><div class="wrap">${d.hero === "cover" ? `<img class="hero-photo" src="${esc(content.heroPhoto)}" alt="" style="left:0;top:0">` : ""}<div class="hero-text"><h1>${name}</h1><p>${esc(content.tagline)}</p><a class="btn" href="${cta}">${ctaLabel}</a></div>${d.hero === "cover" ? "" : `<img class="hero-photo" src="${esc(content.heroPhoto)}" alt="${name}" width="800" height="600">`}</div></section>
${shown.map(s => blocks[s]).join("\n")}
<footer><div class="wrap">© ${name}</div></footer></body></html>`;
}

export const isSiteType = (v: unknown): v is SiteType => typeof v === "string" && (SITE_TYPES as readonly string[]).includes(v);
