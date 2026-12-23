import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dnsRecordsFor, normalizeCustomHostname, type DnsRecord } from "./custom-domain";

/**
 * Owner actions for true custom domains. Every handler returns
 * { status: "not_enabled" } without touching DB or Cloudflare until
 * CUSTOM_DOMAINS_ENABLED=true + Cloudflare secrets are set AND the
 * build_custom_domains migration has been applied (separate owner approvals).
 * Writes go through service_role so a client can never mark its own domain
 * active; activation is decided only from Cloudflare's verified status.
 */

export type CustomDomainState =
  | { status: "not_enabled" }
  | { status: "invalid_domain" }
  | { status: "not_published" }
  | { status: "domain_taken" }
  | { status: "free_limit_reached" }
  | { status: "none" }
  | {
      status: "pending" | "active" | "failed" | "disabled";
      hostname: string;
      records: DnsRecord[];
    };

type Row = {
  id: string;
  build_id: string;
  owner_id: string;
  hostname: string;
  status: string;
  cf_hostname_id: string | null;
  dns_records: DnsRecord[] | null;
};

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // build_custom_domains is not in generated types until its migration is applied.
  return supabaseAdmin as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

function stateFromRow(row: Row): CustomDomainState {
  const status = (["pending", "active", "failed", "disabled"].includes(row.status)
    ? row.status
    : "pending") as "pending" | "active" | "failed" | "disabled";
  return { status, hostname: row.hostname, records: row.dns_records ?? dnsRecordsFor(row.hostname) };
}

export const startCustomDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ buildId: z.string().uuid(), domain: z.string().max(253) }).parse(input))
  .handler(async ({ context, data }): Promise<CustomDomainState> => {
    const { customDomainConfig, createCloudflareHostname, withinFreeLimit } = await import("./custom-domain.server");
    const config = customDomainConfig();
    if (!config.enabled) return { status: "not_enabled" };
    const hostname = normalizeCustomHostname(data.domain);
    if (!hostname) return { status: "invalid_domain" };

    const db = await adminDb();
    const { data: build } = await db
      .from("memories")
      .select("id,user_id,subdomain")
      .eq("id", data.buildId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!build?.subdomain) return { status: "not_published" };

    const { data: existing } = await db
      .from("build_custom_domains")
      .select("*")
      .eq("hostname", hostname)
      .maybeSingle();
    if (existing) {
      // Same owner + same build re-asking is idempotent; anyone else is taken.
      return existing.owner_id === context.userId && existing.build_id === data.buildId
        ? stateFromRow(existing as Row)
        : { status: "domain_taken" };
    }

    // Charge guard: never create hostname #101 (first paid one) silently.
    const { count } = await db
      .from("build_custom_domains")
      .select("id", { count: "exact", head: true })
      .neq("status", "disabled");
    if (!withinFreeLimit(count ?? 0, config.allowPaid)) return { status: "free_limit_reached" };

    // Pending row first: the unique hostname constraint is the anti-hijack lock,
    // so two users racing for one domain cannot both reach Cloudflare.
    const { data: row, error: insertError } = await db
      .from("build_custom_domains")
      .insert({
        build_id: data.buildId,
        owner_id: context.userId,
        hostname,
        status: "pending",
        dns_records: dnsRecordsFor(hostname),
      })
      .select("*")
      .single();
    if (insertError || !row) return { status: "domain_taken" };

    try {
      const cfHost = await createCloudflareHostname(config, hostname);
      const records = dnsRecordsFor(hostname, cfHost);
      const { data: updated } = await db
        .from("build_custom_domains")
        .update({ cf_hostname_id: cfHost.id, dns_records: records, updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .select("*")
        .single();
      return stateFromRow((updated ?? { ...row, dns_records: records }) as Row);
    } catch {
      await db.from("build_custom_domains").update({ status: "failed" }).eq("id", row.id);
      return { status: "failed", hostname, records: dnsRecordsFor(hostname) };
    }
  });

export const checkCustomDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ buildId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }): Promise<CustomDomainState> => {
    const { customDomainConfig, getCloudflareHostname, mapCloudflareStatus } = await import("./custom-domain.server");
    const config = customDomainConfig();
    if (!config.enabled) return { status: "not_enabled" };

    const db = await adminDb();
    const { data: row } = await db
      .from("build_custom_domains")
      .select("*")
      .eq("build_id", data.buildId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!row) return { status: "none" };
    if (!row.cf_hostname_id || row.status === "disabled") return stateFromRow(row as Row);

    const cfHost = await getCloudflareHostname(config, row.cf_hostname_id);
    const status = mapCloudflareStatus(cfHost);
    const records = dnsRecordsFor(row.hostname, cfHost);
    const { data: updated } = await db
      .from("build_custom_domains")
      .update({
        status,
        dns_records: records,
        hostname_status: cfHost.status,
        ssl_status: cfHost.sslStatus,
        verified_at: status === "active" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .select("*")
      .single();
    return stateFromRow((updated ?? { ...row, status, dns_records: records }) as Row);
  });

export const removeCustomDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ buildId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }): Promise<CustomDomainState> => {
    const { customDomainConfig, deleteCloudflareHostname } = await import("./custom-domain.server");
    const config = customDomainConfig();
    if (!config.enabled) return { status: "not_enabled" };

    const db = await adminDb();
    const { data: row } = await db
      .from("build_custom_domains")
      .select("*")
      .eq("build_id", data.buildId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!row) return { status: "none" };
    // Delete at Cloudflare first so it stops counting toward the free 100,
    // then drop our row so the hostname can be claimed again cleanly.
    if (row.cf_hostname_id) await deleteCloudflareHostname(config, row.cf_hostname_id);
    await db.from("build_custom_domains").delete().eq("id", row.id);
    return { status: "none" };
  });
