import type { Lang } from "./translations";

const ur = {
  title: "WhatsApp Order Link Maker",
  subtitle: "Dukaan ka order link aur QR code — bina coding",
  detailsTitle: "Dukaan ki details",
  nameLabel: "Dukaan / business ka naam",
  namePlaceholder: "e.g. Al Noor Mart",
  countryLabel: "Country",
  phoneLabel: "WhatsApp number",
  phonePlaceholder: "e.g. 050 123 4567",
  phoneHint: "Apna number likho, country code hum khud laga denge.",
  messageLabel: "Customer ka pehla message",
  currencyLabel: "Currency",
  themeLabel: "Order page ka rang / theme",
  linkTitle: "Tumhara WhatsApp order link",
  linkHint:
    "Ye link Instagram bio, status ya dukaan ke board par lagao. Customer tap karega, seedha tumhare WhatsApp par order wala message aa jayega.",
  copyLink: "Link copy karo",
  copied: "Link copy ho gaya",
  downloadQr: "QR code download karo (PNG)",
  phoneNeeded: "Sahi WhatsApp number likho, phir link banega.",
  productsTitle: "Products (optional)",
  productsHint:
    "Products likho to ek order page bhi banega: customer cheezein chune, total dekhe, aur poora order WhatsApp par bhej de.",
  productName: "Product ka naam",
  productPrice: "Price",
  productDesc: "Chhoti si detail (optional)",
  addProduct: "Ek aur product",
  removeProduct: "Product hatayein",
  previewTitle: "Order page preview — customer ko aisa dikhega",
  publish: "Order page publish karo",
  publishing: "Publish ho raha hai…",
  nameNeeded: "Pehle dukaan ka naam likho.",
  productsNeeded: "Order page ke liye kam az kam ek product likho.",
  failed: "Order page publish nahi hua. Dobara try karo.",
  readyTitle: "Tumhara order page tayyar hai!",
  readyText:
    "Ye link aur QR code customers ko bhejo. Woh cheezein chun kar poora order tumhare WhatsApp par bhej denge.",
  yourLink: "Order page ka link",
  openPage: "Order page kholo",
  again: "Naya order page banao",
  savedNote: "Order page My Builds mein bhi save hai, wahan se link badal sakte ho.",
};

type Texts = typeof ur;

const en: Texts = {
  title: "WhatsApp Order Link Maker",
  subtitle: "Your shop's order link and QR code — no coding",
  detailsTitle: "Shop details",
  nameLabel: "Shop / business name",
  namePlaceholder: "e.g. Al Noor Mart",
  countryLabel: "Country",
  phoneLabel: "WhatsApp number",
  phonePlaceholder: "e.g. 050 123 4567",
  phoneHint: "Type your number, we add the country code for you.",
  messageLabel: "Customer's first message",
  currencyLabel: "Currency",
  themeLabel: "Order page colour / theme",
  linkTitle: "Your WhatsApp order link",
  linkHint:
    "Put this link in your Instagram bio, status or shop board. Customers tap it and an order message opens in your WhatsApp.",
  copyLink: "Copy link",
  copied: "Link copied",
  downloadQr: "Download QR code (PNG)",
  phoneNeeded: "Type a correct WhatsApp number and the link will appear.",
  productsTitle: "Products (optional)",
  productsHint:
    "Add products to also get an order page: customers pick items, see the total, and send the full order to your WhatsApp.",
  productName: "Product name",
  productPrice: "Price",
  productDesc: "Short detail (optional)",
  addProduct: "Add another product",
  removeProduct: "Remove product",
  previewTitle: "Order page preview — this is what customers see",
  publish: "Publish my order page",
  publishing: "Publishing…",
  nameNeeded: "Write your shop name first.",
  productsNeeded: "Write at least one product for the order page.",
  failed: "The order page could not be published. Try again.",
  readyTitle: "Your order page is ready!",
  readyText:
    "Send this link and QR code to customers. They pick items and send the full order to your WhatsApp.",
  yourLink: "Order page link",
  openPage: "Open order page",
  again: "Make a new order page",
  savedNote: "The order page is also saved in My Builds, where you can change its link.",
};

// Roman Urdu for ur (the app's chat/tools voice), English elsewhere for now —
// labels stay short and familiar either way.
const all: Record<Lang, Texts> = { en, ur, hi: en, ar: en };

export const whatsappOrderTexts = (lang: Lang): Texts => all[lang];
