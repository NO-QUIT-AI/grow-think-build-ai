import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isMenuShop,
  MAX_CATEGORIES,
  MAX_ITEMS_PER_CATEGORY,
  MENU_CURRENCIES,
  MENU_THEMES,
  menuProblems,
  normalizeMenu,
  renderMenuHtml,
  SHOP_TYPES,
  type MenuThemeId,
} from "./qr-menu";

const themeIds = MENU_THEMES.map((t) => t.id) as [string, ...string[]];

const shopTypeIds = SHOP_TYPES.map((t) => t.id) as [string, ...string[]];

/**
 * Publishes a QR shop catalog (restaurant menu or any shop's products) as a
 * normal website build: rendered HTML goes into
 * memories (project_type "website") and publish_build gives it the public
 * /s/<slug> link, exactly like chat/Studio builds. No AI, no new tables.
 * The logo and every item photo must be the caller's own R2 upload
 * (same ownPhoto rule as Website Maker) — user photos, zero AI cost.
 */
export const publishQrMenuFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        // Optional so older clients/blueprints keep working (restaurant).
        shopType: z.enum(shopTypeIds).optional(),
        name: z.string().trim().min(2).max(80),
        tagline: z.string().max(120).optional(),
        logoUrl: z.string().max(400).optional(),
        currency: z.enum(MENU_CURRENCIES),
        theme: z.enum(themeIds),
        whatsapp: z.string().max(24).optional(),
        email: z.string().max(120).optional(),
        categories: z
          .array(
            z.object({
              name: z.string().max(60),
              items: z
                .array(
                  z.object({
                    name: z.string().max(80),
                    price: z.string().max(30),
                    description: z.string().max(160).optional(),
                    photoUrl: z.string().max(400).optional(),
                  }),
                )
                .max(MAX_ITEMS_PER_CATEGORY),
            }),
          )
          .max(MAX_CATEGORIES),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const { ownPhoto } = await import("./site-maker.server");
    const menu = normalizeMenu({
      ...data,
      shopType: data.shopType as (typeof SHOP_TYPES)[number]["id"] | undefined,
      theme: data.theme as MenuThemeId,
      logoUrl: ownPhoto(data.logoUrl, context.userId) ?? undefined,
      categories: data.categories.map((cat) => ({
        name: cat.name,
        items: cat.items.map((item) => ({
          name: item.name,
          price: item.price,
          description: item.description,
          photoUrl: ownPhoto(item.photoUrl, context.userId) ?? undefined,
        })),
      })),
    });
    if (menuProblems(menu).length > 0) return { saved: false as const };
    const html = renderMenuHtml(menu);
    const kind = isMenuShop(menu.shopType) ? "QR menu" : "QR catalog";
    const summary = `${kind} — ${menu.categories.reduce((n, c) => n + c.items.length, 0)} items`;
    const { data: memory, error } = await supabase
      .from("memories")
      .insert({
        user_id: context.userId,
        prompt: `${menu.name}: ${kind}`,
        project_type: "website",
        code: html,
        summary,
        blueprint: { name: menu.name, summary, kind: "qr-menu", menu },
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
      /* mirror is best-effort, like site-maker */
    }
    return {
      saved: true as const,
      memoryId: memory.id as string,
      subdomain: !publishError && typeof subdomain === "string" && subdomain ? subdomain : null,
      html,
    };
  });
