import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAX_ITEMS } from "./site-design";
import { SITE_TYPES } from "./website-library";

const photo = z.string().max(400).optional();

/** Reads the layout and colours from a design picture the signed-in user uploaded. */
export const readDesignFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ image: z.string().max(2_000_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/) }).parse(input))
  .handler(async ({ data }) => {
    const { readDesign } = await import("./site-maker.server");
    return readDesign(data.image);
  });

/** Builds and saves a private website draft for the signed-in user from their details, items and chosen design. */
export const makeSiteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    mode: z.enum(["auto", "own"]), name: z.string().trim().min(2).max(80), siteType: z.enum(SITE_TYPES),
    tagline: z.string().max(120), about: z.string().max(400), phone: z.string().max(24), whatsapp: z.string().max(24), address: z.string().max(200),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), design: z.unknown().optional(), heroPhoto: photo,
    items: z.array(z.object({ name: z.string().max(60), price: z.string().max(30), photo })).max(MAX_ITEMS),
  }).refine(v => v.mode === "auto" || (typeof v.design === "object" && v.design !== null), "A design is required").parse(input))
  .handler(async ({ data, context }) => {
    const { makeSite } = await import("./site-maker.server");
    return makeSite(getRequest(), context.supabase as unknown as SupabaseClient, context.userId, data);
  });
