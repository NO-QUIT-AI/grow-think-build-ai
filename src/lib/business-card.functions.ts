import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  CARD_DESIGNS,
  cardProblems,
  normalizeCard,
  renderDigitalCardHtml,
  type CardDesignId,
} from "./business-card";
import { ORDER_COUNTRIES, type OrderCountryCode } from "./whatsapp-order";

const designIds = CARD_DESIGNS.map((d) => d.id) as [string, ...string[]];
const countryCodes = ORDER_COUNTRIES.map((c) => c.code) as [string, ...string[]];

/**
 * Publishes a digital business card as a normal website build: rendered HTML
 * goes into memories (project_type "website") and publish_build gives it the
 * public /s/<slug> link, exactly like QR Menu / Invoice. No AI, no new
 * tables. Logo/photo must be the caller's own R2 uploads (Website Maker rule).
 */
export const publishCardFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        name: z.string().trim().min(2).max(80),
        title: z.string().max(80).optional(),
        country: z.enum(countryCodes),
        phone: z.string().max(24),
        email: z.string().max(120).optional(),
        address: z.string().max(200).optional(),
        website: z.string().max(200).optional(),
        instagram: z.string().max(120).optional(),
        tiktok: z.string().max(120).optional(),
        tagline: z.string().max(140).optional(),
        logoUrl: z.string().max(400).optional(),
        photoUrl: z.string().max(400).optional(),
        design: z.enum(designIds),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const { ownPhoto } = await import("./site-maker.server");
    const card = normalizeCard({
      ...data,
      country: data.country as OrderCountryCode,
      design: data.design as CardDesignId,
      logoUrl: ownPhoto(data.logoUrl, context.userId) ?? undefined,
      photoUrl: ownPhoto(data.photoUrl, context.userId) ?? undefined,
    });
    if (cardProblems(card).length > 0) return { saved: false as const };
    const html = renderDigitalCardHtml(card);
    const summary = `Digital business card — ${card.name}${card.title ? `, ${card.title}` : ""}`;
    const { data: memory, error } = await supabase
      .from("memories")
      .insert({
        user_id: context.userId,
        prompt: `${card.name}: Business Card`,
        project_type: "website",
        code: html,
        summary,
        blueprint: { name: card.name, summary, kind: "business-card", card },
      })
      .select("id")
      .single();
    if (error || !memory) return { saved: false as const };
    const { data: subdomain, error: publishError } = await supabase.rpc("publish_build", {
      _build_id: memory.id,
    });
    try {
      const { scheduleHeavyMirror } = await import("./heavy-mirror.server");
      scheduleHeavyMirror(getRequest(), supabase, context.userId, {
        table: "memories",
        operation: "upsert",
        ids: [memory.id],
      });
    } catch {
      /* mirror is best-effort, like qr-menu */
    }
    return {
      saved: true as const,
      memoryId: memory.id as string,
      subdomain: !publishError && typeof subdomain === "string" && subdomain ? subdomain : null,
      html,
    };
  });
