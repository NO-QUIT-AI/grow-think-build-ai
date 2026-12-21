import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText } from "ai";
import { defaultCopy, defaultDesign, MAX_ITEMS, normalizeDesign, renderSite, samplePhoto, varyDesign, type DesignSpec } from "./site-design";
import type { SiteType } from "./website-library";

export type MakeSiteInput = {
  mode: "auto" | "own"; name: string; siteType: SiteType; tagline: string; about: string; phone: string; whatsapp: string; address: string;
  color?: string | undefined; design?: unknown; heroPhoto?: string | undefined; items: { name: string; price: string; photo?: string | undefined }[];
};

const DESIGN_PROMPT = `You are shown a picture of a website design (a screenshot or a mock-up). Describe ONLY its layout and colours as one JSON object. Never copy any words, names, numbers, logos or contact details from the picture.
Return exactly these keys:
{"isWebsite": true|false,
 "colors": {"bg": "#rrggbb base page background of the main content BELOW the top banner (not the header bar, not the banner)", "surface": "#rrggbb card/box background", "text": "#rrggbb main text on that page background", "accent": "#rrggbb main button/brand colour", "header": "#rrggbb background of the top navigation bar", "hero": "#rrggbb main background colour of the big top banner"},
 "header": "left" (logo left, links right) | "center" (logo centred above links) | "split" (logo left, links middle, button right),
 "headerFill": "plain" | "accent" | "dark",
 "hero": "split" (text left, picture right) | "split-reverse" (picture left, text right) | "centered" (text centred, picture below) | "cover" (text over a full-width picture),
 "heroFill": "plain" | "soft" | "accent",
 "buttonShape": "square" | "rounded" | "pill", "buttonStyle": "solid" | "outline", "buttonAlign": "left" | "center",
 "columns": 2 | 3 | 4 (items per row), "cardStyle": "shadow" | "border" | "flat", "photoShape": "square" | "wide" | "tall" | "circle", "cardAlign": "left" | "center",
 "font": "sans" | "serif" | "rounded" | "display",
 "sections": the sections in top-to-bottom order, chosen from "items" (products/menu/services grid), "features" (short selling points), "about", "contact"}
JSON only, no explanation.`;

function firstJson(text: string): unknown {
  const start = text.indexOf("{"); const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

/** Reads the layout and colours of an uploaded design picture. The answer is reduced to fixed options, so no text from the picture survives. */
export async function readDesign(image: string, attempt = 1): Promise<{ design: DesignSpec } | { error: "not-a-design" | "unavailable" }> {
  try {
    const { createAIModel } = await import("./ai-provider.server");
    const result = await generateText({
      model: createAIModel(true), maxRetries: 0, maxOutputTokens: 500, abortSignal: AbortSignal.timeout(60_000),
      messages: [{ role: "user", content: [{ type: "text", text: DESIGN_PROMPT }, { type: "file", mediaType: image.slice(5, image.indexOf(";")), data: image.slice(image.indexOf(",") + 1) }] }],
    });
    const raw = firstJson(result.text) as Record<string, unknown> | null;
    if (!raw || typeof raw["colors"] !== "object" || raw["colors"] === null) return { error: "unavailable" };
    if (raw["isWebsite"] === false) return { error: "not-a-design" };
    return { design: normalizeDesign(raw) };
  } catch {
    console.warn("[site-maker] design reading failed");
    // Picture-reading providers are sometimes busy for a moment; one more try usually succeeds.
    if (attempt < 3) { await new Promise(resolve => setTimeout(resolve, 1500 * attempt)); return readDesign(image, attempt + 1); }
    return { error: "unavailable" };
  }
}

/** Short page text when the person left it empty; our own plain wording is used if the AI is unavailable. */
async function writeCopy(input: MakeSiteInput) {
  const base = defaultCopy(input.name, input.siteType);
  const given = { tagline: input.tagline.trim(), about: input.about.trim() };
  if (given.tagline && given.about) return { ...base, ...given };
  try {
    const { aiText } = await import("./ai-provider.server");
    const text = await aiText(
      'Write short, honest website text in simple English. Never invent prices, awards, years, addresses or phone numbers. Return JSON only: {"tagline": "one line, max 12 words", "about": "2 sentences", "points": ["three short selling points, max 4 words each"]}',
      JSON.stringify({ business: input.name, kind: input.siteType, sells: input.items.map(i => i.name).slice(0, MAX_ITEMS) }), AbortSignal.timeout(30_000), "coding"); // part of building a website, so the builder's provider order applies
    const raw = firstJson(text) as Record<string, unknown> | null;
    const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : "");
    const points = Array.isArray(raw?.["points"]) ? raw["points"].map(p => str(p, 40)).filter(Boolean).slice(0, 3) : [];
    return {
      tagline: given.tagline || str(raw?.["tagline"], 120) || base.tagline, about: given.about || str(raw?.["about"], 400) || base.about,
      points: points.length === 3 ? points : base.points,
    };
  } catch { return { tagline: given.tagline || base.tagline, about: given.about || base.about, points: base.points }; }
}

const STOCK_WORD: Record<SiteType, string> = { shop: "shop", restaurant: "food", salon: "salon", clinic: "clinic", company: "office", portfolio: "design", school: "classroom", gym: "gym", other: "business" };
const FOOD = /food|dish|meal|cuisine|dessert|drink|baked|sweet|cook|lunch|dinner|breakfast/i;
/** Searches from most to least exact: the item's last word, its full name, then the kind of business. */
export function stockQueries(item: string, type: SiteType): { q: string; words: string[] }[] {
  const words = item.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3);
  const last = words.at(-1);
  return [
    ...(last && last.length >= 4 && words.length > 1 ? [{ q: last, words: [last] }] : []),
    ...(words.length ? [{ q: words.join(" "), words }] : []),
    { q: STOCK_WORD[type], words: [] },
  ];
}
/** A free stock photo for a skipped picture, copied into the user's own storage. Null when none could be found. */
async function stockPhoto(userId: string, item: string, type: SiteType, used: Set<string>): Promise<string | null> {
  const key = process.env["PIXABAY_API_KEY"];
  if (!key) return null;
  try {
    for (const { q, words } of stockQueries(item, type)) {
      const url = new URL("https://pixabay.com/api/");
      url.search = new URLSearchParams({ key, q: q.slice(0, 90), image_type: "photo", safesearch: "true", per_page: "20", orientation: "horizontal" }).toString();
      const found = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!found.ok) continue;
      const hits = ((await found.json()) as { hits?: { id?: number; webformatURL?: string; tags?: string }[] }).hits ?? [];
      // A picture must really show the item: its tags have to name it (and be food for a restaurant).
      const scored = hits.filter(h => h.webformatURL?.startsWith("https://") && !used.has(String(h.id)))
        .map(h => ({ h, score: words.filter(w => (h.tags ?? "").toLowerCase().includes(w)).length }))
        .filter(x => !words.length || (x.score > 0 && (type !== "restaurant" || FOOD.test(x.h.tags ?? ""))))
        .sort((a, b) => b.score - a.score);
      // The general picture for a kind of business is picked at random so sites of one kind do not share it.
      const hit = (words.length ? scored[0] : scored[Math.floor(Math.random() * Math.min(5, scored.length))])?.h;
      if (!hit?.webformatURL) continue;
      used.add(String(hit.id));
      const image = await fetch(hit.webformatURL, { signal: AbortSignal.timeout(10_000) });
      const type_ = image.headers.get("content-type") ?? "";
      if (!image.ok || !/^image\/(jpeg|png|webp)$/.test(type_)) continue;
      const { r2 } = await import("./r2.server");
      const { client, base, publicUrl } = r2();
      const path = `images/${userId}/stock-${crypto.randomUUID()}.jpg`;
      const put = await client.fetch(`${base}/${path}`, { method: "PUT", body: await image.arrayBuffer(), headers: { "content-type": type_ } });
      if (put.ok && publicUrl) return `${publicUrl}/${path}`;
    }
  } catch { console.warn("[site-maker] stock photo unavailable"); }
  return null;
}

/** Only pictures this user uploaded through the app may be placed on their page. */
export function ownPhoto(url: string | undefined, userId: string) {
  const base = (process.env["R2_PUBLIC_URL"] ?? "").replace(/\/+$/, "");
  return url && base && url.startsWith(`${base}/images/${userId}/`) && /^[\w:/.-]+$/.test(url) ? url : null;
}

async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

/** For "we design it": a layout someone's earlier website already used for this kind of business, if the library has one. */
async function designFromLibrary(type: SiteType) {
  try {
    if (type === "other") return null;
    const db = await admin();
    const { data } = await db.from("website_library").select("id, design, times_used").eq("reusable", true).eq("site_type", type).not("design", "is", null).is("from_library_id", null).order("times_used").limit(1).maybeSingle();
    if (!data?.design) return null;
    await db.from("website_library").update({ times_used: data.times_used + 1 }).eq("id", data.id);
    return { id: data.id, design: normalizeDesign(data.design) };
  } catch { return null; }
}

export async function makeSite(request: Request | undefined, supabase: SupabaseClient, userId: string, input: MakeSiteInput) {
  const { claimDailyAiSlot } = await import("./ai-daily-cap.server");
  const slot = await claimDailyAiSlot(userId, "ai_website");
  if (!slot.ok) return { saved: false as const, error: slot.message };
  const name = input.name.trim().slice(0, 80);
  let design: DesignSpec; let fromLibraryId: string | null = null;
  if (input.mode === "own") design = normalizeDesign(input.design);
  else {
    const reused = await designFromLibrary(input.siteType);
    if (reused) { design = varyDesign(reused.design, name, input.color); fromLibraryId = reused.id; }
    else design = defaultDesign(input.siteType, input.color);
  }
  const used = new Set<string>();
  const counts = { own: 0, stock: 0, sample: 0 };
  const photoFor = async (given: string | undefined, item: string, variant: number) => {
    const own = ownPhoto(given, userId);
    if (own) { counts.own++; return own; }
    const stock = await stockPhoto(userId, item, input.siteType, used);
    if (stock) { counts.stock++; return stock; }
    counts.sample++; return samplePhoto(design.colors.accent, variant);
  };
  const items = input.items.filter(i => i.name.trim()).slice(0, MAX_ITEMS);
  const [copy, heroPhoto] = await Promise.all([writeCopy({ ...input, items }), photoFor(input.heroPhoto, items[0]?.name ?? "", 0)]);
  // One at a time so two items never receive the same stock picture.
  const filled = [];
  for (const [i, item] of items.entries()) filled.push({ name: item.name.trim().slice(0, 60), price: item.price.trim().slice(0, 30), photo: await photoFor(item.photo, item.name, i + 1) });
  const html = renderSite(design, { name, siteType: input.siteType, ...copy, phone: input.phone.trim().slice(0, 24), whatsapp: input.whatsapp.trim().slice(0, 24), address: input.address.trim().slice(0, 200), heroPhoto, items: filled });

  const summary = copy.tagline.slice(0, 200);
  const content = { name, summary, html };
  const [artifact, memory] = await Promise.all([
    supabase.from("artifacts").insert({ user_id: userId, kind: "website", title: name, content }).select("id").single(),
    supabase.from("memories").insert({ user_id: userId, prompt: `${name}: ${summary}`, project_type: "website", code: html, summary, blueprint: { name, summary } }).select("id").single(),
  ]);
  if (artifact.error || memory.error || !artifact.data || !memory.data) {
    // Roll back whichever half landed, or a retry duplicates the site and
    // an orphan draft shows up in Builds with no matching memory.
    if (artifact.data) await supabase.from("artifacts").delete().eq("id", artifact.data.id).eq("user_id", userId);
    if (memory.data) await supabase.from("memories").delete().eq("id", memory.data.id).eq("user_id", userId);
    return { saved: false as const };
  }
  try {
    const { r2 } = await import("./r2.server");
    const { client, base } = r2();
    await client.fetch(`${base}/builds/${userId}/${artifact.data.id}.html`, { method: "PUT", body: html, headers: { "content-type": "text/html; charset=utf-8" } });
  } catch { console.warn("[site-maker] file copy failed"); }
  // The site is already saved above: mirror/library failures must not be
  // reported as "failed", or the user retries and creates a duplicate.
  try {
    if (request) {
      const { scheduleHeavyMirror } = await import("./heavy-mirror.server");
      scheduleHeavyMirror(request, supabase, userId, { table: "memories", operation: "upsert", ids: [memory.data.id] });
    }
  } catch { console.warn("[site-maker] mirror scheduling failed"); }
  try {
    const { saveToLibrary } = await import("./website-library.server");
    await saveToLibrary({
      memoryId: memory.data.id, userId, name, summary, request: `${input.siteType} website`, html, fromLibraryId,
      siteType: input.siteType, origin: input.mode === "own" ? "user_design" : "maker", design,
    });
  } catch { console.warn("[site-maker] library save failed"); }
  return { saved: true as const, memoryId: memory.data.id as string, html, photos: counts, reusedDesign: fromLibraryId !== null };
}
