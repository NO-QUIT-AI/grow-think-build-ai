import { supabase } from "@/integrations/supabase/client";

export type TemplateKind = "website" | "cv";

export type TemplateInfo = {
  id: string;
  kind: TemplateKind;
  name: string;
  /** Shown on the design until the person types their own name. */
  defaultName: string;
  /** Shown on the design until the person types their own type of work. */
  defaultWork: string;
};

export const WEBSITE_TEMPLATES: TemplateInfo[] = [
  { id: "shop", kind: "website", name: "Shop", defaultName: "Your Shop Name", defaultWork: "General Store" },
  { id: "restaurant", kind: "website", name: "Restaurant", defaultName: "Your Restaurant", defaultWork: "Family Restaurant" },
  { id: "salon", kind: "website", name: "Salon", defaultName: "Your Salon", defaultWork: "Hair & Beauty Salon" },
  { id: "clinic", kind: "website", name: "Clinic", defaultName: "Your Clinic", defaultWork: "Family Clinic" },
  { id: "company", kind: "website", name: "Company", defaultName: "Your Company", defaultWork: "Business Services" },
  { id: "portfolio", kind: "website", name: "Portfolio", defaultName: "Your Name", defaultWork: "Designer" },
];

export const CV_TEMPLATES: TemplateInfo[] = [
  { id: "simple", kind: "cv", name: "Simple", defaultName: "Your Name", defaultWork: "Customer Service Assistant" },
  { id: "modern", kind: "cv", name: "Modern", defaultName: "Your Name", defaultWork: "Marketing Officer" },
  { id: "driver", kind: "cv", name: "Driver", defaultName: "Your Name", defaultWork: "Driver" },
  { id: "salesman", kind: "cv", name: "Salesman", defaultName: "Your Name", defaultWork: "Salesman" },
  { id: "office", kind: "cv", name: "Office", defaultName: "Your Name", defaultWork: "Office Administrator" },
  { id: "creative", kind: "cv", name: "Creative", defaultName: "Your Name", defaultWork: "Graphic Designer" },
];

export const COLOR_CHOICES = [
  { name: "Teal", value: "#0f766e" },
  { name: "Blue", value: "#1d4ed8" },
  { name: "Purple", value: "#7c3aed" },
  { name: "Pink", value: "#db2777" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Gold", value: "#ca8a04" },
  { name: "Green", value: "#15803d" },
  { name: "Charcoal", value: "#1f2937" },
] as const;

export const DEFAULT_COLOR: string = COLOR_CHOICES[0].value;

export const WORK_SUGGESTIONS = [
  "Grocery Store", "Clothing Shop", "Restaurant", "Beauty Salon", "Clinic", "Electrician",
  "Driver", "Salesman", "Teacher", "Accountant", "Graphic Designer", "Web Developer",
];

export type BrandForm = { name: string; work: string; color: string };
export type Brand = { name: string; work: string; color: string; onColor: string; initials: string };

/** Returns a safe #rrggbb colour, or the default when the input is not one. */
export function normalizeColor(input: string): string {
  const value = input.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(value) ? value : DEFAULT_COLOR;
}

/** Text colour that stays readable on top of the chosen colour. */
export function readableOn(color: string): string {
  const hex = normalizeColor(color);
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.45 ? "#111827" : "#ffffff";
}

export function initialsOf(name: string): string {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0] ?? "");
  return letters.join("").toUpperCase() || "•";
}

/** The person's own name, work and colour applied to one design, with that design's sample text as fallback. */
export function resolveBrand(form: BrandForm, template: TemplateInfo): Brand {
  const name = form.name.trim() || template.defaultName;
  const color = normalizeColor(form.color);
  return { name, work: form.work.trim() || template.defaultWork, color, onColor: readableOn(color), initials: initialsOf(name) };
}

export type SavedSelection = {
  kind: TemplateKind;
  template_id: string;
  display_name: string;
  work_type: string;
  color: string;
  updated_at: string;
};

export async function loadSelections(userId: string): Promise<SavedSelection[]> {
  const { data, error } = await supabase
    .from("template_selections")
    .select("kind, template_id, display_name, work_type, color, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, kind: row.kind === "cv" ? "cv" : "website" }));
}

export async function saveSelection(userId: string, template: TemplateInfo, form: BrandForm): Promise<void> {
  const { error } = await supabase.from("template_selections").upsert(
    {
      user_id: userId,
      kind: template.kind,
      template_id: template.id,
      display_name: form.name.trim().slice(0, 80),
      work_type: form.work.trim().slice(0, 80),
      color: normalizeColor(form.color),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,kind" },
  );
  if (error) throw error;
}
