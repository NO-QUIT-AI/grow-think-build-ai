import { AI_CAP_MESSAGE, capReached, utcDayStartIso, type AiCapKind } from "@/lib/ai-daily-cap";
export type AiSlot = { ok: true } | { ok: false; message: string };
type Client = {
  rpc: (fn: "is_owner", args: { _uid: string }) => PromiseLike<{ data: boolean | null; error?: { message: string } | null }>;
  from: (t: "usage") => {
    select: (c: string, o: { count: "exact"; head: true }) => { eq: (c: string, v: string) => { eq: (c: string, v: string) => { gte: (c: string, v: string) => PromiseLike<{ count: number | null; error: { message: string } | null }> } } };
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>;
  };
};
/** Daily cap in existing usage table (usd 0, no migration). Owner exempt.
 * DB error = fail-open: bookkeeping never breaks a feature. Count-then-insert
 * may allow a few extra under parallel requests — abuse brake, not ledger. */
export async function claimDailyAiSlot(userId: string, kind: AiCapKind, nowMs = Date.now(), client?: Client): Promise<AiSlot> {
  try {
    const db = client ?? ((await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as Client);
    const owner = await db.rpc("is_owner", { _uid: userId });
    if (owner.data === true) return { ok: true };
    const { count, error } = await db.from("usage").select("id", { count: "exact", head: true })
      .eq("user_id", userId).eq("tool", kind).gte("created_at", utcDayStartIso(nowMs));
    if (error) throw new Error(error.message);
    if (capReached(count ?? 0, kind)) return { ok: false, message: AI_CAP_MESSAGE };
    const ins = await db.from("usage").insert({ user_id: userId, tool: kind, usd: 0, cost_kind: "free", status: "completed" });
    if (ins.error) throw new Error(ins.error.message);
    return { ok: true };
  } catch (e) {
    console.error("[ai-daily-cap] claim failed, allowing", e);
    return { ok: true };
  }
}
