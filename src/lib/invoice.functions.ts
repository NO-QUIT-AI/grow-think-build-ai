import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MAX_INVOICE_ITEMS,
  MENU_CURRENCIES,
  MENU_THEMES,
  formatMoney,
  invoiceProblems,
  invoiceTotals,
  normalizeInvoice,
  renderInvoiceHtml,
  type InvoiceThemeId,
} from "./invoice";
import { ORDER_COUNTRIES, type OrderCountryCode } from "./whatsapp-order";

const themeIds = MENU_THEMES.map((t) => t.id) as [string, ...string[]];
const countryCodes = ORDER_COUNTRIES.map((c) => c.code) as [string, ...string[]];

/**
 * Publishes an invoice page as a normal website build: rendered HTML goes
 * into memories (project_type "website") and publish_build gives it the
 * public /s/<slug> link, exactly like QR Menu / WhatsApp Order. No AI, no
 * new tables. The logo must be the caller's own R2 upload (Website Maker rule).
 */
export const publishInvoiceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        businessName: z.string().trim().min(2).max(80),
        logoUrl: z.string().max(400).optional(),
        businessPhone: z.string().max(24).optional(),
        address: z.string().max(200).optional(),
        customerName: z.string().max(80).optional(),
        customerPhone: z.string().max(24).optional(),
        country: z.enum(countryCodes),
        number: z.string().max(30),
        date: z.string().max(10),
        dueDate: z.string().max(10).optional(),
        items: z
          .array(
            z.object({
              description: z.string().max(120),
              qty: z.string().max(12),
              rate: z.string().max(20),
            }),
          )
          .max(MAX_INVOICE_ITEMS),
        discountType: z.enum(["amount", "percent"]),
        discountValue: z.string().max(20),
        vatPercent: z.string().max(8),
        delivery: z.string().max(20),
        paid: z.string().max(20),
        notes: z.string().max(500).optional(),
        currency: z.enum(MENU_CURRENCIES),
        theme: z.enum(themeIds),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const { ownPhoto } = await import("./site-maker.server");
    const invoice = normalizeInvoice({
      ...data,
      country: data.country as OrderCountryCode,
      theme: data.theme as InvoiceThemeId,
      logoUrl: ownPhoto(data.logoUrl, context.userId) ?? undefined,
    });
    if (invoiceProblems(invoice).length > 0) return { saved: false as const };
    const html = renderInvoiceHtml(invoice);
    const total = formatMoney(invoiceTotals(invoice).total, invoice.currency);
    const summary = `Invoice ${invoice.number} — ${total}`;
    const { data: memory, error } = await supabase
      .from("memories")
      .insert({
        user_id: context.userId,
        prompt: `${invoice.businessName}: Invoice ${invoice.number}`,
        project_type: "website",
        code: html,
        summary,
        blueprint: { name: invoice.businessName, summary, kind: "invoice", invoice },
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
