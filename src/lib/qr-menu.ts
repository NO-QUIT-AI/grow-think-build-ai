/** QR Shop Maker (ex QR Menu Maker): pure catalog data shaping + standalone
 * catalog page HTML for every shop type — restaurant menu, grocery, cloth,
 * furniture, cars, electronics, salon, general shop. No AI, no database
 * here — the publish server function stores the rendered HTML as a normal
 * website build so /s/<slug> and publish_build serve it. */

export const MENU_CURRENCIES = ["AED", "PKR", "INR", "USD", "SAR"] as const;
export type MenuCurrency = (typeof MENU_CURRENCIES)[number];

export const MENU_THEMES = [
  {
    id: "classic",
    name: "Classic",
    bg: "#fffaf2",
    surface: "#ffffff",
    text: "#2b2118",
    muted: "#7a6a58",
    accent: "#b45309",
    header: "#2b2118",
    headerText: "#fff7e8",
  },
  {
    id: "fresh",
    name: "Fresh Green",
    bg: "#f4fbf5",
    surface: "#ffffff",
    text: "#17301d",
    muted: "#5d7a64",
    accent: "#15803d",
    header: "#14532d",
    headerText: "#ecfdf3",
  },
  {
    id: "royal",
    name: "Royal",
    bg: "#f7f5ff",
    surface: "#ffffff",
    text: "#241b3a",
    muted: "#6f6391",
    accent: "#7c3aed",
    header: "#2e1065",
    headerText: "#f3efff",
  },
  {
    id: "night",
    name: "Night",
    bg: "#0b0f14",
    surface: "#141b24",
    text: "#f2f5f8",
    muted: "#9fb0c0",
    accent: "#f59e0b",
    header: "#05070a",
    headerText: "#ffffff",
  },
  {
    id: "rose",
    name: "Rose",
    bg: "#fff6f6",
    surface: "#ffffff",
    text: "#3a1d22",
    muted: "#8a5f66",
    accent: "#be123c",
    header: "#4c0519",
    headerText: "#fff1f2",
  },
] as const;
export type MenuThemeId = (typeof MENU_THEMES)[number]["id"];

export type MenuItem = {
  name: string;
  price: string;
  description?: string | undefined;
  /** User-uploaded item photo (own R2 upload, validated server-side). */
  photoUrl?: string | undefined;
};
export type MenuCategory = { name: string; items: MenuItem[] };

/** Every shop type the catalog maker serves. Restaurant keeps menu wording;
 * the rest get catalog/products wording. Examples are language-neutral
 * Roman/English shop words, shown as placeholders/default categories. */
export const SHOP_TYPES = [
  {
    id: "restaurant",
    emoji: "🍽️",
    theme: "classic",
    nameExample: "Bella Roma Restaurant",
    taglineExample: "Garam khana, tez service",
    itemExample: "Chicken Tikka Pizza",
    detailExample: "Spicy chicken, mozzarella",
    categories: ["Pizza", "Drinks"],
  },
  {
    id: "grocery",
    emoji: "🛒",
    theme: "fresh",
    nameExample: "Al Noor Grocery Store",
    taglineExample: "Roz ki cheezein, sahi rate par",
    itemExample: "Basmati Rice 5kg",
    detailExample: "Premium quality, home delivery",
    categories: ["Atta / Rice", "Daal / Oil", "Drinks"],
  },
  {
    id: "cloth",
    emoji: "👕",
    theme: "rose",
    nameExample: "City Cloth House",
    taglineExample: "Naye designs har haftay",
    itemExample: "Cotton Bedsheet Double",
    detailExample: "King size, 4 pillow covers",
    categories: ["Bedsheets", "Suits", "Shirts"],
  },
  {
    id: "furniture",
    emoji: "🛋️",
    theme: "royal",
    nameExample: "Royal Furniture",
    taglineExample: "Mazboot furniture, ghar tak delivery",
    itemExample: "5-Seater Sofa Set",
    detailExample: "Velvet fabric, 2 saal warranty",
    categories: ["Sofa", "Bed", "Table"],
  },
  {
    id: "cars",
    emoji: "🚗",
    theme: "night",
    nameExample: "Al Madina Motors",
    taglineExample: "Saaf gaariyan, asaan qistein",
    itemExample: "Toyota Corolla 2021",
    detailExample: "45,000 km, automatic, full option",
    categories: ["Cars", "SUV / 4x4"],
  },
  {
    id: "electronics",
    emoji: "📱",
    theme: "night",
    nameExample: "Star Electronics",
    taglineExample: "Original cheezein, warranty ke saath",
    itemExample: "Samsung Galaxy A55",
    detailExample: "256GB, 1 saal warranty",
    categories: ["Mobile", "TV", "Fridge / AC"],
  },
  {
    id: "salon",
    emoji: "💇",
    theme: "rose",
    nameExample: "Glow Salon & Spa",
    taglineExample: "Appointment ke liye WhatsApp karo",
    itemExample: "Haircut + Beard",
    detailExample: "30 minute, experienced barber",
    categories: ["Hair", "Facial / Skin"],
  },
  {
    id: "general",
    emoji: "🏪",
    theme: "classic",
    nameExample: "Imran General Store",
    taglineExample: "Har cheez ek hi dukaan par",
    itemExample: "Product ka naam",
    detailExample: "Chhoti si detail",
    categories: ["Products"],
  },
] as const;
export type ShopTypeId = (typeof SHOP_TYPES)[number]["id"];
export type ShopTypeConfig = (typeof SHOP_TYPES)[number];

export function shopTypeConfig(id: string | undefined): ShopTypeConfig {
  return SHOP_TYPES.find((t) => t.id === id) ?? SHOP_TYPES[0];
}
/** Restaurant pages say "Menu"; every other shop says "Catalog". */
export const isMenuShop = (id: string | undefined) => shopTypeConfig(id).id === "restaurant";

/** Starter categories for a shop type (blank items; first category gets two
 * rows so the owner sees how adding items works). */
export function shopDefaultCategories(id: string | undefined) {
  return shopTypeConfig(id).categories.map((name, i) => ({ name, itemCount: i === 0 ? 2 : 1 }));
}

export type QrMenu = {
  /** Old blueprints have no shopType; normalize defaults them to restaurant. */
  shopType: ShopTypeId;
  name: string;
  tagline?: string | undefined;
  logoUrl?: string | undefined;
  currency: MenuCurrency;
  theme: MenuThemeId;
  whatsapp?: string | undefined;
  email?: string | undefined;
  categories: MenuCategory[];
};

export const MAX_CATEGORIES = 12;
export const MAX_ITEMS_PER_CATEGORY = 40;

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";

/** Keep only real categories/items, trim everything, cap sizes. */
export type QrMenuInput = { [K in keyof QrMenu]?: QrMenu[K] | undefined };

export function normalizeMenu(input: QrMenuInput | null | undefined): QrMenu {
  const shopType = shopTypeConfig(input?.shopType).id;
  const currency = MENU_CURRENCIES.includes(input?.currency as MenuCurrency)
    ? (input!.currency as MenuCurrency)
    : "AED";
  const theme = MENU_THEMES.some((t) => t.id === input?.theme)
    ? (input!.theme as MenuThemeId)
    : "classic";
  const categories = (Array.isArray(input?.categories) ? input!.categories : [])
    .slice(0, MAX_CATEGORIES)
    .map((cat) => ({
      name: clean(cat?.name, 60) || (isMenuShop(shopType) ? "Menu" : "Products"),
      items: (Array.isArray(cat?.items) ? cat.items : [])
        .slice(0, MAX_ITEMS_PER_CATEGORY)
        .map((item) => ({
          name: clean(item?.name, 80),
          price: clean(item?.price, 30),
          ...(clean(item?.description, 160) ? { description: clean(item?.description, 160) } : {}),
          ...(clean(item?.photoUrl, 400) ? { photoUrl: clean(item?.photoUrl, 400) } : {}),
        }))
        .filter((item) => item.name),
    }))
    .filter((cat) => cat.items.length > 0);
  const whatsapp = clean(input?.whatsapp, 24);
  const emailRaw = clean(input?.email, 120).toLowerCase();
  const email = isValidEmail(emailRaw) ? emailRaw : "";
  const logoUrl = clean(input?.logoUrl, 400);
  return {
    shopType,
    name: clean(input?.name, 80),
    ...(clean(input?.tagline, 120) ? { tagline: clean(input?.tagline, 120) } : {}),
    ...(logoUrl ? { logoUrl } : {}),
    currency,
    theme,
    ...(whatsapp ? { whatsapp } : {}),
    ...(email ? { email } : {}),
    categories,
  };
}

/** A menu is publishable with a name and at least one priced/named item. */
export function menuProblems(menu: QrMenu): ("name" | "items")[] {
  const problems: ("name" | "items")[] = [];
  if (menu.name.length < 2) problems.push("name");
  if (!menu.categories.some((c) => c.items.length > 0)) problems.push("items");
  return problems;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** "25" -> "AED 25"; a price that already carries words/currency stays as typed. */
export function formatPrice(price: string, currency: MenuCurrency): string {
  const p = price.trim();
  if (!p) return "";
  return /^[\d][\d.,\s]*$/.test(p) ? `${currency} ${p}` : p;
}

/** Light email check: one @, a dot in the domain, no spaces. */
export function isValidEmail(value: string | undefined): boolean {
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test((value ?? "").trim());
}

/** Only plain https image URLs get embedded (logo + item photos). */
export function safeImageUrl(url: string | undefined): string | null {
  return url && /^https:\/\/[\w.-]+(?::\d+)?\/[\w\-./%~]*$/.test(url) ? url : null;
}

/** wa.me link from a typed number, or null when it cannot be one. */
export function whatsappLink(number: string | undefined, shop: string): string | null {
  let digits = (number ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // A leading 0 means a local number with no country code — wa.me would
  // silently point at the wrong (or no) person, so reject it.
  if (digits.startsWith("0") || digits.length < 8 || digits.length > 15) return null;
  const text = encodeURIComponent(`Assalam o alaikum! Main ${shop} se order karna chahta hun.`);
  return `https://wa.me/${digits}?text=${text}`;
}

/** Standalone, script-free catalog page (safe under the /s/ CSP sandbox).
 * Restaurant shops say "Menu", every other shop says "Catalog". */
export function renderMenuHtml(raw: QrMenuInput): string {
  const menu = normalizeMenu(raw);
  const theme = MENU_THEMES.find((t) => t.id === menu.theme) ?? MENU_THEMES[0];
  const kind = isMenuShop(menu.shopType) ? "Menu" : "Catalog";
  const name = escapeHtml(menu.name || kind);
  const order = whatsappLink(menu.whatsapp, menu.name || "shop");
  const logoUrl = safeImageUrl(menu.logoUrl);
  const logo = logoUrl ? `<img class="logo" src="${escapeHtml(logoUrl)}" alt="${name} logo">` : "";
  const phoneDigits = (menu.whatsapp ?? "").replace(/\D/g, "");
  const contact = [
    phoneDigits.length >= 7
      ? `<a class="contact-link" href="tel:+${phoneDigits}">📞 ${escapeHtml(menu.whatsapp ?? "")}</a>`
      : "",
    menu.email
      ? `<a class="contact-link" href="mailto:${escapeHtml(menu.email)}">✉️ ${escapeHtml(menu.email)}</a>`
      : "",
  ]
    .filter(Boolean)
    .join("");
  const sections = menu.categories
    .map(
      (cat) => `
    <section>
      <h2>${escapeHtml(cat.name)}</h2>
      <ul>
        ${cat.items
          .map((item) => {
            const photo = safeImageUrl(item.photoUrl);
            const body = `<div class="row"><span class="item">${escapeHtml(item.name)}</span><span class="dots"></span><span class="price">${escapeHtml(formatPrice(item.price, menu.currency))}</span></div>
          ${item.description ? `<p class="desc">${escapeHtml(item.description)}</p>` : ""}`;
            return photo
              ? `<li class="with-photo"><img class="dish" src="${escapeHtml(photo)}" alt="${escapeHtml(item.name)}" loading="lazy"><div class="dish-body">${body}</div></li>`
              : `<li>${body}</li>`;
          })
          .join("")}
      </ul>
    </section>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} — ${kind}</title>
<meta name="description" content="${name} ${kind.toLowerCase()} — scan, dekho, order karo.">
<style>
  *{box-sizing:border-box} body{margin:0;background:${theme.bg};color:${theme.text};font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  header{background:${theme.header};color:${theme.headerText};text-align:center;padding:34px 20px 26px}
  .logo{width:84px;height:84px;object-fit:cover;border-radius:50%;border:3px solid ${theme.accent};background:#fff}
  h1{margin:10px 0 4px;font-size:30px;line-height:1.15} .tag{margin:0;opacity:.85;font-size:15px}
  .kind{display:inline-block;margin:10px 0 0;padding:4px 14px;border:1.5px solid ${theme.accent};
    border-radius:999px;font-size:12.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
  main{max-width:560px;margin:0 auto;padding:8px 16px 110px}
  section{background:${theme.surface};border-radius:18px;padding:18px 18px 8px;margin-top:16px;box-shadow:0 2px 14px rgba(0,0,0,.07)}
  h2{margin:0 0 6px;font-size:19px;color:${theme.accent};letter-spacing:.02em}
  ul{list-style:none;margin:0;padding:0} li{padding:10px 0;border-top:1px dashed ${theme.muted}55}
  li:first-child{border-top:none}
  .row{display:flex;align-items:baseline;gap:8px} .item{font-weight:600;font-size:16px}
  .dots{flex:1;border-bottom:2px dotted ${theme.muted}88;transform:translateY(-3px)}
  .price{font-weight:700;color:${theme.accent};white-space:nowrap}
  .with-photo{display:flex;gap:12px;align-items:center}
  .dish{width:64px;height:64px;flex:0 0 64px;object-fit:cover;border-radius:14px;background:${theme.bg}}
  .dish-body{flex:1;min-width:0}
  .contact{margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
  .contact-link{color:${theme.headerText};text-decoration:none;font-size:14px;font-weight:600;
    border:1.5px solid ${theme.accent};border-radius:999px;padding:7px 14px;word-break:break-all}
  .desc{margin:3px 0 0;color:${theme.muted};font-size:13.5px;line-height:1.45}
  .order{position:fixed;left:16px;right:16px;bottom:16px;max-width:528px;margin:0 auto;display:block;text-align:center;
    background:#25d366;color:#06351a;font-weight:800;font-size:17px;text-decoration:none;padding:15px;border-radius:999px;
    box-shadow:0 8px 24px rgba(0,0,0,.25)}
  footer{text-align:center;color:${theme.muted};font-size:12.5px;padding:22px 16px 6px}
  footer a{color:${theme.accent};text-decoration:none;font-weight:600}
</style>
</head>
<body>
<header>
  ${logo}
  <h1>${name}</h1>
  ${menu.tagline ? `<p class="tag">${escapeHtml(menu.tagline)}</p>` : ""}
  <p class="kind">${shopTypeConfig(menu.shopType).emoji} ${kind}</p>
  ${contact ? `<div class="contact">${contact}</div>` : ""}
</header>
<main>${sections || `<section><p class="desc">${kind} jald aa raha hai.</p></section>`}</main>
${order ? `<a class="order" href="${order}" target="_blank" rel="noopener">WhatsApp par Order Karo</a>` : ""}
<footer>${kind} banaya gaya <a href="https://noquitai.com" target="_blank" rel="noopener">NO QUIT AI</a> se</footer>
</body>
</html>`;
}
