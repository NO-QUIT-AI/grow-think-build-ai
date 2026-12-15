import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { externalMirrorClient } from "./heavy-mirror.server";
import { resolveHeavyReadSource, type HeavyReadInput } from "./heavy-read";

async function isOwner(caller: SupabaseClient, userId: string) {
  const { data, error } = await caller.rpc("is_owner", { _uid: userId });
  return !error && data === true;
}

export async function heavyReadStatus(caller: SupabaseClient, userId: string) {
  const owner = await isOwner(caller, userId);
  if (!owner) return { owner: false, enabled: false, ...resolveHeavyReadSource({ owner, switchOn: false, mirrorOn: false, pendingSaves: 0 }) };
  const [toggle, control, pending] = await Promise.all([
    supabaseAdmin.from("external_read_switch").select("enabled").eq("user_id", userId).maybeSingle(),
    supabaseAdmin.from("external_mirror_control").select("enabled").eq("id", true).maybeSingle(),
    supabaseAdmin.from("external_mirror_outbox").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "pending"),
  ]);
  // Any failed check counts against Supabase reads, so the app stays on Lovable Cloud.
  const switchOn = !toggle.error && toggle.data?.enabled === true;
  const mirrorOn = process.env["EXT_SUPABASE_DUAL_WRITE"] === "true" && !control.error && control.data?.enabled === true;
  const pendingSaves = pending.error ? 1 : pending.count ?? 0;
  return { owner: true, enabled: switchOn, ...resolveHeavyReadSource({ owner, switchOn, mirrorOn, pendingSaves }) };
}

export async function setHeavyReadSwitch(caller: SupabaseClient, userId: string, enabled: boolean) {
  if (!(await isOwner(caller, userId))) throw new Error("Only the app owner can change this setting.");
  const { error } = await supabaseAdmin.from("external_read_switch")
    .upsert({ user_id: userId, enabled, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error("The setting could not be saved.");
  return heavyReadStatus(caller, userId);
}

export async function readHeavyFromExternal(caller: SupabaseClient, userId: string, input: HeavyReadInput) {
  const status = await heavyReadStatus(caller, userId);
  if (status.source !== "external") return { source: "cloud" as const, reason: status.reason, json: "" };
  try {
    const { data, error } = await externalMirrorClient(4_000).rpc("noquitai_owner_read", {
      p_kind: input.kind,
      p_user: userId,
      p_conversation: input.conversationId ?? null,
    });
    if (error || !Array.isArray(data)) throw error ?? new Error("Unexpected read result");
    return { source: "external" as const, reason: status.reason, json: JSON.stringify(data) };
  } catch {
    console.warn("[external-read] Supabase read unavailable; using Lovable Cloud");
    return { source: "cloud" as const, reason: status.reason, json: "" };
  }
}
