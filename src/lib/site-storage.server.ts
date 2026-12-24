import { createHash, randomBytes } from "node:crypto";
import {
  isEmptyState,
  shouldKeepExisting,
  isValidVisitorToken,
  parseCookie,
  visitorCookieName,
  type SiteStorageState,
} from "./site-storage";

/** Server-only helpers for permanent per-visitor generated-site storage. */

export function newVisitorToken(): string {
  return randomBytes(32).toString("hex");
}

export function visitorTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Existing valid visitor token from the request cookie, else a fresh one. */
export function visitorTokenFor(
  subdomain: string,
  cookieHeader: string | null,
  queryToken?: string | null,
): { token: string; isNew: boolean } {
  const existing = parseCookie(cookieHeader, visitorCookieName(subdomain));
  if (isValidVisitorToken(existing)) return { token: existing, isNew: false };
  // Cookie blocked/not stored (some phone in-app browsers): the shim puts
  // the token in the URL query, which refresh/back preserve, so identity
  // survives even without the cookie. A copied link already carries the
  // full data in its hash, so this exposes nothing new to its holder.
  if (isValidVisitorToken(queryToken)) return { token: queryToken, isNew: true };
  return { token: newVisitorToken(), isNew: true };
}

/**
 * One year, HttpOnly so generated scripts cannot read it. The save itself
 * has no expiry: it stays until the visitor deletes it. If the cookie is
 * cleared by the browser, the old row simply becomes unreachable.
 */
export function visitorCookieHeader(subdomain: string, token: string): string {
  return `${visitorCookieName(subdomain)}=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;
}

type AdminDb = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

async function adminDb(): Promise<AdminDb> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as AdminDb;
}

async function siteMemoryId(db: AdminDb, subdomain: string): Promise<string | null> {
  const { data, error } = await db
    .from("memories")
    .select("id")
    .eq("subdomain", subdomain)
    .maybeSingle();
  if (error || !data) return null;
  return data.id as string;
}

/** Saved state for this visitor, or null (also when migration is pending). */
export async function loadSiteStorage(
  subdomain: string,
  token: string,
): Promise<SiteStorageState | null> {
  try {
    const db = await adminDb();
    const memoryId = await siteMemoryId(db, subdomain);
    if (!memoryId) return null;
    const { data, error } = await db
      .from("site_storage")
      .select("state")
      .eq("memory_id", memoryId)
      .eq("visitor_hash", visitorTokenHash(token))
      .maybeSingle();
    if (error || !data) return null;
    const state = data.state as SiteStorageState;
    return isEmptyState(state) ? null : state;
  } catch {
    return null; // never break the visitor site
  }
}

export async function saveSiteStorage(
  subdomain: string,
  token: string,
  state: SiteStorageState,
): Promise<boolean> {
  try {
    const db = await adminDb();
    const memoryId = await siteMemoryId(db, subdomain);
    if (!memoryId) return false;
    // Never let an empty app default wipe a save that has entries.
    const { data: existing } = await db
      .from("site_storage")
      .select("state")
      .eq("memory_id", memoryId)
      .eq("visitor_hash", visitorTokenHash(token))
      .maybeSingle();
    if (shouldKeepExisting(existing?.state as SiteStorageState | undefined, state)) return true;
    const { error } = await db.from("site_storage").upsert(
      {
        memory_id: memoryId,
        subdomain,
        visitor_hash: visitorTokenHash(token),
        state,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "memory_id,visitor_hash" },
    );
    return !error;
  } catch {
    return false;
  }
}

/** Delete this visitor's saved state. The save stays until this is called. */
export async function deleteSiteStorage(subdomain: string, token: string): Promise<boolean> {
  try {
    const db = await adminDb();
    const memoryId = await siteMemoryId(db, subdomain);
    if (!memoryId) return false;
    const { error } = await db
      .from("site_storage")
      .delete()
      .eq("memory_id", memoryId)
      .eq("visitor_hash", visitorTokenHash(token));
    return !error;
  } catch {
    return false;
  }
}
