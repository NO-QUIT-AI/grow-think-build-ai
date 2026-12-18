/** WhatsApp Order Link Maker: pure data shaping + standalone order page HTML.
 * No AI, no database here — the publish server function stores the rendered
 * HTML as a normal website build so /s/<slug> and publish_build serve it.
 * The /s/ CSP is `sandbox allow-scripts ...` (opaque origin), so the small
 * inline cart script runs; without JS the order button still opens wa.me
 * with the shop's default message. */
import {
  MENU_CURRENCIES,
  MENU_THEMES,
  escapeHtml,
  formatPrice,
  type MenuCurrency,
  type MenuThemeId,
} from "./qr-menu";

export { MENU_CURRENCIES, MENU_THEMES };
export type OrderCurrency = MenuCurrency;
export type OrderThemeId = MenuThemeId;

export const ORDER_COUNTRIES = [
  { code: "971", name: "UAE", flag: "🇦🇪" },
  { code: "92", name: "Pakistan", flag: "🇵🇰" },
  { code: "91", name: "India", flag: "🇮🇳" },
  { code: "966", name: "Saudi Arabia", flag: "🇸🇦" },
  { code: "44", name: "UK", flag: "🇬🇧" },
  { code: "1", name: "USA / Canada", flag: "🇺🇸" },
] as const;
export type OrderCountryCode = (typeof ORDER_COUNTRIES)[number]["code"];

export const DEFAULT_ORDER_MESSAGE = "Assalam o alaikum! Mujhe order karna hai:";
export const MAX_PRODUCTS = 60;

export type OrderProduct = { name: string; price: string; description?: string | undefined };
export type WhatsappOrder = {
  name: string;
  country: OrderCountryCode;
  phone: string; // normalized international digits, no "+"
  message: string;
  currency: OrderCurrency;
  theme: OrderThemeId;
  products: OrderProduct[];
};
export type WhatsappOrderInput = { [K in keyof WhatsappOrder]?: WhatsappOrder[K] | undefined };

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";

/**
 * Typed number -> international digits for wa.me, or null when it cannot be
 * one. Handles "+971 50…", "00971…", local "050…" (leading 0 stripped, chosen
 * country code added) and a bare local number.
 */
export function normalizePhone(country: string, raw: string | undefined): string | null {
  const code = ORDER_COUNTRIES.some((c) => c.code === country) ? country : "971";
  const trimmed = (raw ?? "").trim();
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const explicitInternational = trimmed.startsWith("+") || trimmed.startsWith("00");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (explicitInternational && !digits.startsWith(code)) {
    // e.g. Pakistan selected but a +971… number typed: do not mangle it by
    // prepending the selected code — ask for the matching country instead.
    return null;
  }
  if (digits.startsWith(code) && digits.length >= code.length + 6) {
    // Already international with the chosen country code.
  } else {
    digits = code + digits.replace(/^0+/, "");
  }
  const subscriberLength = digits.length - code.length;
  if (digits.length < 8 || digits.length > 15) return null;
  if (subscriberLength < 7 || subscriberLength > 12) return null;
  return digits;
}

/** Simple wa.me link with the shop's prefilled message, or null. */
export function orderLink(
  country: string,
  rawPhone: string | undefined,
  message: string | undefined,
): string | null {
  const phone = normalizePhone(country, rawPhone);
  if (!phone) return null;
  const text = (message ?? "").trim() || DEFAULT_ORDER_MESSAGE;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** "25" / "25.50" -> number for totals; anything else -> null. */
export function parsePrice(price: string): number | null {
  const p = price.trim().replace(/,/g, "");
  return /^\d+(\.\d{1,2})?$/.test(p) ? Number(p) : null;
}

export function normalizeOrder(input: WhatsappOrderInput | null | undefined): WhatsappOrder {
  const country = ORDER_COUNTRIES.some((c) => c.code === input?.country)
    ? (input!.country as OrderCountryCode)
    : "971";
  const currency = MENU_CURRENCIES.includes(input?.currency as OrderCurrency)
    ? (input!.currency as OrderCurrency)
    : "AED";
  const theme = MENU_THEMES.some((t) => t.id === input?.theme)
    ? (input!.theme as OrderThemeId)
    : "fresh";
  const products = (Array.isArray(input?.products) ? input!.products : [])
    .slice(0, MAX_PRODUCTS)
    .map((p) => ({
      name: clean(p?.name, 80),
      price: clean(p?.price, 30),
      ...(clean(p?.description, 160) ? { description: clean(p?.description, 160) } : {}),
    }))
    .filter((p) => p.name);
  return {
    name: clean(input?.name, 80),
    country,
    phone: normalizePhone(country, input?.phone) ?? "",
    message: clean(input?.message, 300) || DEFAULT_ORDER_MESSAGE,
    currency,
    theme,
    products,
  };
}

/** Publishable order page needs a shop name, a valid number, one product. */
export function orderProblems(order: WhatsappOrder): ("name" | "phone" | "products")[] {
  const problems: ("name" | "phone" | "products")[] = [];
  if (order.name.length < 2) problems.push("name");
  if (!order.phone) problems.push("phone");
  if (order.products.length === 0) problems.push("products");
  return problems;
}

/** Standalone order page: tap +/-, see total, send order on WhatsApp. */
export function renderOrderHtml(raw: WhatsappOrderInput): string {
  const order = normalizeOrder(raw);
  const theme = MENU_THEMES.find((t) => t.id === order.theme) ?? MENU_THEMES[0];
  const name = escapeHtml(order.name || "Shop");
  const fallback = orderLink(order.country, order.phone, order.message) ?? "#";
  const items = order.products
    .map((p, i) => {
      const price = formatPrice(p.price, order.currency);
      return `<li>
        <div class="info"><span class="item">${escapeHtml(p.name)}</span>
        ${p.description ? `<p class="desc">${escapeHtml(p.description)}</p>` : ""}
        ${price ? `<span class="price">${escapeHtml(price)}</span>` : ""}</div>
        <div class="qty"><button type="button" data-dec="${i}" aria-label="Kam karo">−</button><span id="q${i}">0</span><button type="button" data-inc="${i}" aria-label="Zyada karo">+</button></div>
      </li>`;
    })
    .join("");
  // JSON for the cart script; "<" escaped so product text can never break out.
  const data = JSON.stringify({
    phone: order.phone,
    message: order.message,
    shop: order.name,
    currency: order.currency,
    products: order.products.map((p) => ({ name: p.name, price: parsePrice(p.price) })),
  }).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} — WhatsApp Order</title>
<meta name="description" content="${name} se WhatsApp par order karo.">
<style>
  *{box-sizing:border-box} body{margin:0;background:${theme.bg};color:${theme.text};font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  header{background:${theme.header};color:${theme.headerText};text-align:center;padding:32px 20px 24px}
  h1{margin:0 0 4px;font-size:29px;line-height:1.15} .tag{margin:0;opacity:.85;font-size:15px}
  main{max-width:560px;margin:0 auto;padding:8px 16px 130px}
  section{background:${theme.surface};border-radius:18px;padding:10px 18px;margin-top:16px;box-shadow:0 2px 14px rgba(0,0,0,.07)}
  ul{list-style:none;margin:0;padding:0}
  li{display:flex;align-items:center;gap:12px;padding:13px 0;border-top:1px dashed ${theme.muted}55}
  li:first-child{border-top:none}
  .info{flex:1;min-width:0} .item{font-weight:600;font-size:16px;display:block}
  .desc{margin:2px 0;color:${theme.muted};font-size:13.5px;line-height:1.45}
  .price{font-weight:700;color:${theme.accent};font-size:15px}
  .qty{display:flex;align-items:center;gap:10px}
  .qty button{width:38px;height:38px;border-radius:50%;border:2px solid ${theme.accent};background:transparent;color:${theme.accent};font-size:20px;font-weight:800;cursor:pointer;line-height:1}
  .qty span{min-width:22px;text-align:center;font-weight:800;font-size:17px}
  .bar{position:fixed;left:16px;right:16px;bottom:16px;max-width:528px;margin:0 auto}
  .total{text-align:center;font-weight:800;font-size:17px;margin:0 0 8px}
  .order{display:block;text-align:center;background:#25d366;color:#06351a;font-weight:800;font-size:17px;text-decoration:none;padding:15px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
  footer{text-align:center;color:${theme.muted};font-size:12.5px;padding:22px 16px 6px}
  footer a{color:${theme.accent};text-decoration:none;font-weight:600}
</style>
</head>
<body>
<header><h1>${name}</h1><p class="tag">Cheezein chuno, WhatsApp par order bhejo</p></header>
<main><section><ul>${items || `<li><div class="info"><span class="item">Products jald aa rahe hain.</span></div></li>`}</ul></section></main>
<div class="bar"><p class="total" id="total"></p><a class="order" id="send" href="${fallback}" target="_blank" rel="noopener">WhatsApp par Order Bhejo</a></div>
<footer>Order page banaya gaya <a href="https://noquitai.com" target="_blank" rel="noopener">NO QUIT AI</a> se</footer>
<script>
var D=${data},Q=D.products.map(function(){return 0});
function money(n){return D.currency+" "+(Math.round(n*100)/100)}
function update(){
  var lines=[],total=0,any=false;
  D.products.forEach(function(p,i){
    document.getElementById("q"+i).textContent=Q[i];
    if(Q[i]>0){any=true;var line="• "+p.name+" x "+Q[i];
      if(p.price!=null){line+=" = "+money(p.price*Q[i]);total+=p.price*Q[i]}
      lines.push(line)}
  });
  document.getElementById("total").textContent=any&&total>0?"Total: "+money(total):"";
  var text=any?D.message+"\\n"+lines.join("\\n")+(total>0?"\\nTotal: "+money(total):""):D.message;
  document.getElementById("send").href="https://wa.me/"+D.phone+"?text="+encodeURIComponent(text);
}
document.querySelectorAll("[data-inc]").forEach(function(b){b.onclick=function(){Q[+b.dataset.inc]++;update()}});
document.querySelectorAll("[data-dec]").forEach(function(b){b.onclick=function(){var i=+b.dataset.dec;if(Q[i]>0)Q[i]--;update()}});
update();
</script>
</body>
</html>`;
}
