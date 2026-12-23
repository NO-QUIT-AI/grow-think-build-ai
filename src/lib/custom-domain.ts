/**
 * True custom domains (Cloudflare for SaaS) — pure helpers, no network.
 *
 * A user buys a domain anywhere, then points www at our fallback origin.
 * The domain only ever serves their build after BOTH Cloudflare hostname
 * ownership and SSL are active; a typed-but-unverified domain serves nothing.
 * Feature is OFF unless CUSTOM_DOMAINS_ENABLED=true server-side (and the
 * VITE_ twin in the UI) — see custom-domain.server.ts.
 */

/** Fallback origin / CNAME target every user domain points at. */
export const CUSTOM_DOMAIN_CNAME_TARGET = "sites.noquitai.com";

/** Cloudflare for SaaS free tier: first 100 custom hostnames, then $0.10/mo each. */
export const CUSTOM_DOMAIN_FREE_LIMIT = 100;

export type CustomDomainStatus = "pending" | "active" | "failed" | "disabled";

export type DnsRecord = {
  type: "CNAME" | "TXT";
  name: string;
  value: string;
  purpose: "point" | "ownership" | "ssl";
};

const HOSTNAME_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

/**
 * Normalise what the user typed into the hostname we register with Cloudflare.
 * Bare apex (myshop.com) becomes www.myshop.com: apex CNAME is not allowed at
 * most registrars, so v1 is www-first and the apex forwards to www.
 * Returns null for junk, IPs, our own domains, and punycode look-alikes.
 */
export function normalizeCustomHostname(input: string): string | null {
  const d = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  if (!HOSTNAME_RE.test(d) || d.length > 253) return null;
  if (/(^|\.)(noquitai\.com|lovable\.app|lovable\.dev)$/.test(d)) return null;
  if (d.split(".").some((label) => label.startsWith("xn--"))) return null;
  const labels = d.split(".");
  // Apex (myshop.com / myshop.co.uk-style 2 labels we can be sure of) -> www.
  // Anything with 3+ labels is already a subdomain the user chose; keep it.
  return labels.length === 2 ? `www.${d}` : d;
}

/** True for a Host header we may serve a user build on (never our own hosts). */
export function isServableCustomHost(host: string): boolean {
  const h = host.trim().toLowerCase().split(":")[0] ?? "";
  if (!HOSTNAME_RE.test(h)) return false;
  if (h === "noquitai.com" || h.endsWith(".noquitai.com")) return false;
  if (h.endsWith(".lovable.app") || h.endsWith(".lovable.dev")) return false;
  return true;
}

/**
 * DNS records the user adds where they bought the domain.
 * ownership/ssl values come from Cloudflare after the hostname is created;
 * before that only the CNAME point record is known.
 */
export function dnsRecordsFor(
  hostname: string,
  extra?: {
    ownershipName?: string | undefined;
    ownershipValue?: string | undefined;
    sslName?: string | undefined;
    sslValue?: string | undefined;
  },
): DnsRecord[] {
  const records: DnsRecord[] = [
    { type: "CNAME", name: hostname, value: CUSTOM_DOMAIN_CNAME_TARGET, purpose: "point" },
  ];
  if (extra?.ownershipName && extra?.ownershipValue) {
    records.push({ type: "TXT", name: extra.ownershipName, value: extra.ownershipValue, purpose: "ownership" });
  }
  if (extra?.sslName && extra?.sslValue) {
    records.push({ type: "TXT", name: extra.sslName, value: extra.sslValue, purpose: "ssl" });
  }
  return records;
}

export type CloudflareHostname = {
  id: string;
  hostname: string;
  status: string; // pending | active | moved | deleted | ...
  sslStatus: string; // initializing | pending_validation | pending_issuance | active | ...
  ownershipName?: string | undefined;
  ownershipValue?: string | undefined;
  sslName?: string | undefined;
  sslValue?: string | undefined;
};

/** Defensive parse of a Cloudflare custom-hostname API result object. */
export function parseCloudflareHostname(result: unknown): CloudflareHostname | null {
  if (!result || typeof result !== "object") return null;
  const r = result as Record<string, unknown>;
  if (typeof r["id"] !== "string" || typeof r["hostname"] !== "string") return null;
  const ssl = (r["ssl"] ?? {}) as Record<string, unknown>;
  const ownership = (r["ownership_verification"] ?? {}) as Record<string, unknown>;
  const validation = Array.isArray(ssl["validation_records"])
    ? ((ssl["validation_records"][0] ?? {}) as Record<string, unknown>)
    : {};
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return {
    id: r["id"],
    hostname: r["hostname"].toLowerCase(),
    status: str(r["status"]) ?? "pending",
    sslStatus: str(ssl["status"]) ?? "initializing",
    ownershipName: str(ownership["name"]),
    ownershipValue: str(ownership["value"]),
    sslName: str(validation["txt_name"]),
    sslValue: str(validation["txt_value"]),
  };
}

/**
 * Our status from Cloudflare's. Active ONLY when hostname ownership is
 * verified (status active) AND the certificate is issued (ssl active) —
 * anything less stays pending so an unverified domain never serves a build.
 */
export function mapCloudflareStatus(cf: Pick<CloudflareHostname, "status" | "sslStatus">): CustomDomainStatus {
  if (cf.status === "active" && cf.sslStatus === "active") return "active";
  if (["deleted", "moved", "blocked"].includes(cf.status)) return "failed";
  if (["validation_timed_out", "expired", "deleted"].includes(cf.sslStatus)) return "failed";
  return "pending";
}

/** Charge guard: refuse new hostnames past the free tier unless explicitly allowed. */
export function withinFreeLimit(currentCount: number, allowPaid: boolean): boolean {
  return allowPaid || currentCount < CUSTOM_DOMAIN_FREE_LIMIT;
}
