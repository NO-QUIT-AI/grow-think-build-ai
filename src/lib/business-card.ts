/** Business Card Maker: pure data shaping, link/vCard building + standalone
 * digital-card HTML. No AI, no database here — the publish server function
 * stores the rendered HTML as a normal website build so /s/<slug> serves it,
 * exactly like QR Menu / WhatsApp Order / Invoice. PNG rendering lives in
 * business-card-png.ts; the card preview HTML here mirrors those layouts. */
import { MENU_THEMES, escapeHtml, type MenuThemeId } from "./qr-menu";
import { ORDER_COUNTRIES, normalizePhone, type OrderCountryCode } from "./whatsapp-order";

export { MENU_THEMES };
export type CardThemeId = MenuThemeId;

export type CardLayout = "left" | "center" | "split" | "band" | "minimal" | "dark";
export type CardDesign = {
  id: string;
  name: string;
  layout: CardLayout;
  theme: CardThemeId;
};

/** Six ready designs: different layouts, colours from the shared palette. */
export const CARD_DESIGNS: CardDesign[] = [
  { id: "classic-left", name: "Classic", layout: "left", theme: "classic" },
  { id: "fresh-split", name: "Fresh Split", layout: "split", theme: "fresh" },
  { id: "royal-band", name: "Royal Band", layout: "band", theme: "royal" },
  { id: "night-dark", name: "Night", layout: "dark", theme: "night" },
  { id: "rose-center", name: "Rose Center", layout: "center", theme: "rose" },
  { id: "minimal", name: "Minimal", layout: "minimal", theme: "classic" },
];
export type CardDesignId = (typeof CARD_DESIGNS)[number]["id"];

export type BusinessCard = {
  name: string;
  title?: string | undefined;
  country: OrderCountryCode;
  phone: string; // normalized international digits, no "+"
  email?: string | undefined;
  address?: string | undefined;
  website?: string | undefined; // full https URL
  instagram?: string | undefined; // handle, no "@"
  tiktok?: string | undefined; // handle, no "@"
  tagline?: string | undefined;
  logoUrl?: string | undefined;
  photoUrl?: string | undefined;
  design: CardDesignId;
};
export type BusinessCardInput = { [K in keyof BusinessCard]?: BusinessCard[K] | undefined };

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
const cleanMultiline = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** "@noquitai" / "instagram.com/noquitai" / "tiktok.com/@no_quit_ai" -> handle. */
export function normalizeHandle(raw: string | undefined): string {
  const value = clean(raw, 120)
    .replace(/^https?:\/\//i, "")
    .replace(/^(www\.)?(instagram|tiktok)\.com\//i, "")
    .replace(/^@+/, "")
    .split(/[/?#\s]/)[0]!
    .replace(/[^A-Za-z0-9._-]/g, "")
    .slice(0, 40);
  return value;
}

/** "alnoormart.com" -> "https://alnoormart.com"; junk -> "". */
export function normalizeWebsite(raw: string | undefined): string {
  const value = clean(raw, 200).replace(/\s/g, "");
  if (!value) return "";
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

export function normalizeEmail(raw: string | undefined): string {
  const value = clean(raw, 120).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? value : "";
}

export function normalizeCard(input: BusinessCardInput | null | undefined): BusinessCard {
  const country = ORDER_COUNTRIES.some((c) => c.code === input?.country)
    ? (input!.country as OrderCountryCode)
    : "971";
  const design = CARD_DESIGNS.some((d) => d.id === input?.design)
    ? (input!.design as CardDesignId)
    : "classic-left";
  const opt = (v: string) => (v ? v : undefined);
  return {
    name: clean(input?.name, 80),
    title: opt(clean(input?.title, 80)),
    country,
    phone: normalizePhone(country, input?.phone) ?? "",
    email: opt(normalizeEmail(input?.email)),
    address: opt(cleanMultiline(input?.address, 200)),
    website: opt(normalizeWebsite(input?.website)),
    instagram: opt(normalizeHandle(input?.instagram)),
    tiktok: opt(normalizeHandle(input?.tiktok)),
    tagline: opt(clean(input?.tagline, 140)),
    logoUrl: opt(clean(input?.logoUrl, 400)),
    photoUrl: opt(clean(input?.photoUrl, 400)),
    design,
  };
}

/** A card needs a name and a WhatsApp-able phone number. */
export function cardProblems(card: BusinessCard): ("name" | "phone")[] {
  const problems: ("name" | "phone")[] = [];
  if (card.name.length < 2) problems.push("name");
  if (!card.phone) problems.push("phone");
  return problems;
}

export function cardDesign(card: BusinessCard): CardDesign {
  return CARD_DESIGNS.find((d) => d.id === card.design) ?? CARD_DESIGNS[0]!;
}

export function cardTheme(card: BusinessCard) {
  const themeId = cardDesign(card).theme;
  return MENU_THEMES.find((t) => t.id === themeId) ?? MENU_THEMES[0];
}

/** "+971 50 123 4567" style display from normalized digits (best effort). */
export function displayPhone(card: BusinessCard): string {
  if (!card.phone) return "";
  const rest = card.phone.slice(card.country.length);
  const grouped = rest.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
  return `+${card.country} ${grouped}`;
}

/** wa.me chat link to the card owner, or null. */
export function cardWhatsappLink(card: BusinessCard): string | null {
  if (!card.phone) return null;
  const text = encodeURIComponent(
    `Assalam o alaikum${card.name ? ` ${card.name}` : ""}! Maine aapka business card dekha.`,
  );
  return `https://wa.me/${card.phone}?text=${text}`;
}

/** What the card's QR code opens: WhatsApp first, else the website. */
export function cardQrTarget(card: BusinessCard): string | null {
  return cardWhatsappLink(card) ?? card.website ?? null;
}

export const instagramUrl = (card: BusinessCard) =>
  card.instagram ? `https://instagram.com/${card.instagram}` : null;
export const tiktokUrl = (card: BusinessCard) =>
  card.tiktok ? `https://tiktok.com/@${card.tiktok}` : null;

/** Share-my-card WhatsApp link (opens WhatsApp's share picker). */
export function cardShareLink(card: BusinessCard, pageLink?: string | null): string {
  const lines = [
    `Assalam o alaikum! Main ${card.name || "—"}${card.title ? ` (${card.title})` : ""}.`,
    card.tagline ? card.tagline : "",
    card.phone ? `WhatsApp: ${displayPhone(card)}` : "",
    pageLink ? `Mera digital card: ${pageLink}` : "",
  ].filter(Boolean);
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

const vcardEscape = (v: string) =>
  v.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll(",", "\\,").replaceAll(";", "\\;");

/** vCard 3.0 text for "Save contact". */
export function buildVCard(card: BusinessCard): string {
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${vcardEscape(card.name || "Contact")}`];
  if (card.title) lines.push(`TITLE:${vcardEscape(card.title)}`);
  if (card.phone) lines.push(`TEL;TYPE=CELL:+${card.phone}`);
  if (card.email) lines.push(`EMAIL:${card.email}`);
  if (card.address) lines.push(`ADR:;;${vcardEscape(card.address.replaceAll("\n", ", "))};;;;`);
  if (card.website) lines.push(`URL:${card.website}`);
  const note = [
    card.tagline,
    card.instagram ? `Instagram: @${card.instagram}` : "",
    card.tiktok ? `TikTok: @${card.tiktok}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
  if (note) lines.push(`NOTE:${vcardEscape(note)}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** Data-URI download for the vCard (works as a plain link, no script). */
export function vcardDataUri(card: BusinessCard): string {
  return `data:text/vcard;charset=utf-8,${encodeURIComponent(buildVCard(card))}`;
}

const safeImg = (url: string | undefined, cls: string, alt: string) =>
  url && /^https:\/\/[\w.-]+(?::\d+)?\/[\w\-./%~]*$/.test(url)
    ? `<img class="${cls}" src="${escapeHtml(url)}" alt="${escapeHtml(alt)}">`
    : "";

/** Contact lines shown on the card front, in display order. */
export function cardContactLines(card: BusinessCard): string[] {
  return [
    card.phone ? displayPhone(card) : "",
    card.email ?? "",
    card.website ? card.website.replace(/^https?:\/\//, "") : "",
    card.instagram ? `Instagram @${card.instagram}` : "",
    card.tiktok ? `TikTok @${card.tiktok}` : "",
    card.address ? card.address.replaceAll("\n", ", ") : "",
  ].filter(Boolean);
}

/**
 * Front+back card preview HTML (iframe srcDoc in the tool). The QR image is
 * generated in the browser and passed in; without it the back shows a box.
 */
export function renderCardPreviewHtml(raw: BusinessCardInput, qrDataUrl?: string | null): string {
  const card = normalizeCard(raw);
  const theme = cardTheme(card);
  const layout = cardDesign(card).layout;
  const name = escapeHtml(card.name || "Aapka Naam");
  const title = card.title ? `<p class="title">${escapeHtml(card.title)}</p>` : "";
  const tagline = card.tagline ? `<p class="tag">${escapeHtml(card.tagline)}</p>` : "";
  const contacts = cardContactLines(card)
    .slice(0, 5)
    .map((line) => `<p class="line">${escapeHtml(line)}</p>`)
    .join("");
  const face = safeImg(card.photoUrl ?? card.logoUrl, "face", card.name);
  const logo = card.photoUrl ? safeImg(card.logoUrl, "logo", card.name) : "";
  const qr = qrDataUrl
    ? `<img class="qr" src="${qrDataUrl}" alt="QR code">`
    : `<div class="qr qrbox">QR</div>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  *{box-sizing:border-box} body{margin:0;background:${theme.bg};font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:14px}
  .card{position:relative;aspect-ratio:1.75;border-radius:14px;overflow:hidden;margin:0 auto 14px;max-width:560px;
    background:${theme.surface};color:${theme.text};box-shadow:0 6px 24px rgba(0,0,0,.16);display:flex}
  .pad{padding:6% 7%;flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
  h1{margin:0;font-size:clamp(19px,5.4vw,30px);line-height:1.12}
  .title{margin:3px 0 0;color:${theme.accent};font-weight:700;font-size:clamp(12px,3.4vw,16px)}
  .tag{margin:6px 0 0;color:${theme.muted};font-size:clamp(11px,3vw,14px)}
  .lines{margin-top:auto;padding-top:8px}
  .line{margin:2px 0;font-size:clamp(11px,3.2vw,15px);color:${theme.text};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .face{width:22%;aspect-ratio:1;object-fit:cover;border-radius:50%;border:3px solid ${theme.accent};background:#fff}
  .logo{width:15%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#fff}
  .side{width:7%;background:${theme.accent};flex-shrink:0}
  .split{width:34%;background:${theme.header};color:${theme.headerText};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:5%}
  .split .face{width:72%}
  .band{position:absolute;top:0;left:0;right:0;height:16%;background:${theme.header}}
  .bandcard .pad{padding-top:20%}
  .center{text-align:center;align-items:center}
  .center .face{width:19%;margin:0 auto 6px}
  .center .lines{text-align:center}
  .darkcard{background:${theme.header};color:${theme.headerText}}
  .darkcard .line{color:${theme.headerText}} .darkcard .tag{color:${theme.muted}}
  .rule{width:54px;height:4px;border-radius:2px;background:${theme.accent};margin:10px 0}
  .back{background:${theme.header};color:${theme.headerText};align-items:center}
  .back .pad{align-items:flex-start}
  .back h1{font-size:clamp(17px,4.8vw,26px)}
  .back p{margin:5px 0 0;opacity:.88;font-size:clamp(11px,3.2vw,15px)}
  .qr{width:34%;aspect-ratio:1;background:#fff;border-radius:12px;padding:8px;margin-right:7%;flex-shrink:0}
  .qrbox{display:flex;align-items:center;justify-content:center;color:${theme.muted};font-weight:800}
</style></head><body>
${
  layout === "left"
    ? `<div class="card"><div class="side"></div><div class="pad"><div style="display:flex;gap:12px;align-items:center">${face}<div><h1>${name}</h1>${title}</div></div>${tagline}<div class="lines">${contacts}</div></div></div>`
    : layout === "split"
      ? `<div class="card"><div class="pad"><h1>${name}</h1>${title}${tagline}<div class="lines">${contacts}</div></div><div class="split">${face || logo}</div></div>`
      : layout === "band"
        ? `<div class="card bandcard"><div class="band"></div><div class="pad"><div style="display:flex;gap:12px;align-items:center">${face}<div><h1>${name}</h1>${title}</div></div>${tagline}<div class="lines">${contacts}</div></div></div>`
        : layout === "center"
          ? `<div class="card"><div class="pad center">${face}<h1>${name}</h1>${title}${tagline}<div class="lines">${contacts}</div></div></div>`
          : layout === "dark"
            ? `<div class="card darkcard"><div class="pad"><div style="display:flex;gap:12px;align-items:center">${face}<div><h1>${name}</h1>${title}</div></div>${tagline}<div class="lines">${contacts}</div></div></div>`
            : `<div class="card"><div class="pad"><h1>${name}</h1>${title}<div class="rule"></div>${tagline}<div class="lines">${contacts}</div></div>${face ? `<div style="padding:6% 7% 0 0">${face}</div>` : ""}</div>`
}
<div class="card back"><div class="pad"><h1>${name}</h1>${title}<p>Scan karo, WhatsApp par baat karo</p>${
    card.phone ? `<p>${escapeHtml(displayPhone(card))}</p>` : ""
  }</div>${qr}</div>
</body></html>`;
}

/** Standalone, script-free digital card page (safe under the /s/ sandbox):
 * tap-to-call, WhatsApp, save-contact vCard download, social links. */
export function renderDigitalCardHtml(raw: BusinessCardInput): string {
  const card = normalizeCard(raw);
  const theme = cardTheme(card);
  const name = escapeHtml(card.name || "Business Card");
  const face = safeImg(card.photoUrl ?? card.logoUrl, "face", card.name);
  const whatsapp = cardWhatsappLink(card);
  const ig = instagramUrl(card);
  const tt = tiktokUrl(card);
  const button = (href: string, label: string, cls = "") =>
    `<a class="btn ${cls}" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
  const buttons = [
    card.phone ? button(`tel:+${card.phone}`, `Call Karo — ${displayPhone(card)}`) : "",
    whatsapp ? button(whatsapp, "WhatsApp par Message Karo", "wa") : "",
    `<a class="btn" href="${vcardDataUri(card)}" download="${escapeHtml(card.name || "contact")}.vcf">Number Save Karo (Contact)</a>`,
    card.email ? button(`mailto:${card.email}`, `Email — ${card.email}`) : "",
    card.website ? button(card.website, card.website.replace(/^https?:\/\//, "")) : "",
    ig ? button(ig, `Instagram @${card.instagram}`) : "",
    tt ? button(tt, `TikTok @${card.tiktok}`) : "",
  ]
    .filter(Boolean)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}${card.title ? ` — ${escapeHtml(card.title)}` : ""}</title>
<meta name="description" content="${name} ka digital business card — call, WhatsApp ya number save karo.">
<style>
  *{box-sizing:border-box} body{margin:0;background:${theme.bg};color:${theme.text};font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:18px 14px 30px}
  .sheet{max-width:480px;margin:0 auto;background:${theme.surface};border-radius:22px;overflow:hidden;box-shadow:0 6px 28px rgba(0,0,0,.12)}
  header{background:${theme.header};color:${theme.headerText};text-align:center;padding:32px 20px 26px}
  .face{width:104px;height:104px;object-fit:cover;border-radius:50%;border:4px solid ${theme.accent};background:#fff}
  h1{margin:12px 0 2px;font-size:28px;line-height:1.15}
  .title{margin:0;color:${theme.accent};font-weight:700;font-size:16px}
  .tag{margin:8px 0 0;opacity:.88;font-size:14.5px;line-height:1.5}
  main{padding:20px 18px 8px;display:flex;flex-direction:column;gap:11px}
  .btn{display:block;text-align:center;text-decoration:none;font-weight:700;font-size:16px;padding:14px 12px;border-radius:999px;
    border:2px solid ${theme.accent};color:${theme.accent};background:transparent;word-break:break-word}
  .btn.wa{background:#25d366;border-color:#25d366;color:#06351a}
  .addr{text-align:center;color:${theme.muted};font-size:14px;line-height:1.55;margin:6px 8px 0;white-space:pre-line}
  footer{text-align:center;color:${theme.muted};font-size:12.5px;padding:18px 16px 22px}
  footer a{color:${theme.accent};text-decoration:none;font-weight:600}
</style>
</head>
<body>
<div class="sheet">
<header>${face}<h1>${name}</h1>${
    card.title ? `<p class="title">${escapeHtml(card.title)}</p>` : ""
  }${card.tagline ? `<p class="tag">${escapeHtml(card.tagline)}</p>` : ""}</header>
<main>${buttons}${card.address ? `<p class="addr">${escapeHtml(card.address)}</p>` : ""}</main>
<footer>Digital card banaya gaya <a href="https://noquitai.com" target="_blank" rel="noopener">NO QUIT AI</a> se</footer>
</div>
</body>
</html>`;
}
