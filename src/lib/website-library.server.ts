import { classifySiteType, detectSections, fillSkeleton, personalTraces, pickMatch, SITE_TYPES, toSkeleton, type FillInput, type SiteType, type Slot } from "./website-library";

/** The library is locked to the server role; every caller here has already been authenticated by its route. */
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }
const asSlots = (value: unknown): Slot[] => (Array.isArray(value) ? value as Slot[] : []);

/** Stores the structure of a finished website. Never throws: a library problem must not break the user's build. */
export async function saveToLibrary(input: { memoryId: string; userId: string; name: string; summary: string; request: string; html: string; fromLibraryId: string | null; siteType?: SiteType; origin?: "ai" | "maker" | "user_design"; design?: unknown }) {
  try {
    const label = `${input.name} ${input.summary} ${input.request}`;
    const site_type = input.siteType ?? classifySiteType(label, input.html);
    const made = toSkeleton(input.html, input.name);
    const derived = input.fromLibraryId !== null;
    const reusable = made.reusable && !derived && site_type !== "other";
    const db = await admin();
    const { error } = await db.from("website_library").upsert({
      source_memory_id: input.memoryId, created_by: input.userId, site_type, sections: detectSections(input.html),
      skeleton: made.skeleton, slots: made.slots, reusable, from_library_id: input.fromLibraryId,
      skip_reason: reusable ? null : derived ? "made from library" : made.reason ?? "unknown website type",
      origin: input.origin ?? "ai", design: (input.design ?? null) as never,
    }, { onConflict: "source_memory_id" });
    if (error) console.warn("[library] save failed", error.message);
  } catch { console.warn("[library] save failed"); }
}

export async function findInLibrary(type: SiteType, sections: string[]) {
  try {
    if (type === "other") return null;
    const db = await admin();
    const { data } = await db.from("website_library").select("id, site_type, sections, times_used").eq("reusable", true).eq("site_type", type).order("created_at", { ascending: false }).limit(50);
    const pick = pickMatch(data ?? [], type, sections);
    if (!pick) return null;
    const { data: row } = await db.from("website_library").select("id, slots").eq("id", pick.id).maybeSingle();
    return row ? { id: row.id, slots: asSlots(row.slots) } : null;
  } catch { return null; }
}

export async function draftFromLibrary(id: string, input: FillInput): Promise<{ html: string } | { error: string; missing?: number[] }> {
  const db = await admin();
  const { data: row } = await db.from("website_library").select("id, skeleton, slots, times_used").eq("id", id).eq("reusable", true).maybeSingle();
  if (!row) return { error: "unavailable" };
  const slots = asSlots(row.slots);
  const texts = input.texts ?? {};
  const missing = slots.filter(s => !s.role.startsWith("price") && !(texts[String(s.id)] ?? texts[`T${s.id}`] ?? "").trim()).map(s => s.id);
  if (missing.length > slots.length * 0.2) return { error: "missing text", missing: missing.slice(0, 120) };
  const html = fillSkeleton(row.skeleton, slots, input);
  // Last line of defence: nothing phone- or email-shaped may remain except what this user typed.
  const own = [input.phone, input.whatsapp, input.email, input.address, input.tagline, ...Object.values(texts)].join(" ").replace(/[\s()-]/g, "");
  if (personalTraces(html).some(found => !own.includes(found.replace(/[\s()-]/g, "")))) return { error: "unavailable" };
  await db.from("website_library").update({ times_used: row.times_used + 1 }).eq("id", row.id);
  return { html };
}

export async function libraryOverview() {
  const db = await admin();
  const head = () => db.from("website_library").select("id", { count: "exact", head: true });
  const [total, reused, reusable, items, ...types] = await Promise.all([
    head(), head().not("from_library_id", "is", null), head().eq("reusable", true),
    db.from("website_library").select("id, site_type, sections, reusable, skip_reason, times_used, from_library_id, origin, created_at").order("created_at", { ascending: false }).limit(100),
    ...SITE_TYPES.map(type => head().eq("site_type", type)),
  ]);
  if (items.error) throw new Error("Library could not be loaded");
  return {
    total: total.count ?? 0, madeFromLibrary: reused.count ?? 0, reusable: reusable.count ?? 0,
    byType: SITE_TYPES.map((type, i) => ({ type, count: types[i]?.count ?? 0 })).filter(t => t.count > 0).sort((a, b) => b.count - a.count),
    items: (items.data ?? []).map(({ from_library_id, ...rest }) => ({ ...rest, fromLibrary: from_library_id !== null })),
  };
}

/** Structure-only preview with sample words; the original owner's content is never stored, so it cannot be shown. */
export async function libraryPreview(id: string) {
  const db = await admin();
  const { data: row } = await db.from("website_library").select("skeleton, slots").eq("id", id).maybeSingle();
  if (!row) return { html: null };
  return { html: fillSkeleton(row.skeleton, asSlots(row.slots), { name: "Sample Business", tagline: "Structure preview" }, true) };
}
