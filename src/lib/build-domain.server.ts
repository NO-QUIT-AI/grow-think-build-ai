import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { normalizeDomain, pointsToBuild, type DomainCheck } from "./build-domain";

async function follow(start: string, subdomain: string): Promise<DomainCheck> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    let res: Response;
    try { res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6000), headers: { "user-agent": "NoQuitAI-DomainCheck/1.0" } }); }
    catch { return "unreachable"; }
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      const to = new URL(next, url);
      if (to.protocol !== "http:" && to.protocol !== "https:") return "not_pointing";
      if (pointsToBuild(to.href, subdomain)) return "connected";
      url = to.href;
      continue;
    }
    // Masked forwarding serves a small frame page that names the target.
    const body = (await res.text().catch(() => "")).slice(0, 20000);
    return pointsToBuild(body, subdomain) ? "connected" : "not_pointing";
  }
  return "not_pointing";
}

/** Looks at the real, public behaviour of the user's saved domain; only the build's owner can ask. */
export async function checkBuildDomain(supabase: SupabaseClient<Database>, userId: string, buildId: string): Promise<{ status: DomainCheck; domain: string | null }> {
  const { data } = await supabase.from("memories").select("custom_domain, subdomain").eq("id", buildId).eq("user_id", userId).maybeSingle();
  const domain = normalizeDomain(data?.custom_domain ?? "");
  if (!data || !domain) return { status: "no_domain", domain: null };
  if (!data.subdomain) return { status: "not_published", domain };
  let worst: DomainCheck = "unreachable";
  for (const start of [`https://${domain}/`, `http://${domain}/`, `http://www.${domain}/`]) {
    const status = await follow(start, data.subdomain);
    if (status === "connected") return { status, domain };
    if (status === "not_pointing") worst = status;
  }
  return { status: worst, domain };
}
