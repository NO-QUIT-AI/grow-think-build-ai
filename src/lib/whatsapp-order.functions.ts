import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MAX_PRODUCTS,
  MENU_CURRENCIES,
  MENU_THEMES,
  ORDER_COUNTRIES,
  normalizeOrder,
  orderProblems,
  renderOrderHtml,
  type OrderCountryCode,
  type OrderThemeId,
} from "./whatsapp-order";

const themeIds = MENU_THEMES.map((t) => t.id) as [string, ...string[]];
const countryCodes = ORDER_COUNTRIES.map((c) => c.code) as [string, ...string[]];

/**
 * Publishes a WhatsApp order page as a normal website build: rendered HTML
 * goes into memories (project_type "website") and publish_build gives it the
 * public /s/<slug> link, exactly like QR Menu Maker. No AI, no new tables.
 * The simple wa.me link needs no server at all — only the product page does.
 */
export const publishWhatsappOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        name: z.string().trim().min(2).max(80),
        country: z.enum(countryCodes),
        phone: z.string().max(24),
        message: z.string().max(300).optional(),
        currency: z.enum(MENU_CURRENCIES),
        theme: z.enum(themeIds),
        products: z
          .array(
            z.object({
              name: z.string().max(80),
              price: z.string().max(30),
              description: z.string().max(160).optional(),
            }),
          )
          .max(MAX_PRODUCTS),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const order = normalizeOrder({
      ...data,
      country: data.country as OrderCountryCode,
      theme: data.theme as OrderThemeId,
    });
    if (orderProblems(order).length > 0) return { saved: false as const };
    const html = renderOrderHtml(order);
    const summary = `WhatsApp order page — ${order.products.length} products`;
    const { data: memory, error } = await supabase
      .from("memories")
      .insert({
        user_id: context.userId,
        prompt: `${order.name}: WhatsApp Order`,
        project_type: "website",
        code: html,
        summary,
        blueprint: { name: order.name, summary, kind: "whatsapp-order", order },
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
