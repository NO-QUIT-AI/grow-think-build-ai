// Real delete-mirroring check with a temporary test account. Touches only rows it creates.
// Phase "app": creates, mirrors, deletes like the app does, runs the retry code, and confirms both sides are empty.
// Phase "seed-account": creates and mirrors rows that are left in place so the later account removal can be checked.
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { supabaseAdmin } from "../../src/integrations/supabase/client.server";
import { retryHeavyMirrorOutbox, runPersistedHeavyMirror } from "../../src/lib/heavy-mirror.server";

const session = JSON.parse(readFileSync(`${process.env["HOME"]}/.cache/lovable-auth/session.json`, "utf8")) as { access_token: string; user_id: string; email: string };
if (!session.email.startsWith("agent-test+")) throw new Error("Refusing to run with a non-test account");
const userId = session.user_id;
const user = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: `Bearer ${session.access_token}` } },
});
const sql = postgres(process.env["EXT_SUPABASE_DB_URL"]!, { max: 1, prepare: false });

async function must<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error || data === null) throw new Error("Primary write failed: " + JSON.stringify(error));
  return data;
}
async function seed(label: string) {
  const conversation = await must(user.from("conversations").insert({ user_id: userId, title: `Delete mirror check ${label}` }).select("id").single());
  const messages = await must(user.from("messages").insert([
    { conversation_id: conversation.id, user_id: userId, role: "user", content: `Delete mirror check ${label} question` },
    { conversation_id: conversation.id, user_id: userId, role: "assistant", content: `Delete mirror check ${label} answer` },
  ]).select("id"));
  const parent = await must(user.from("memories").insert({ user_id: userId, prompt: `Delete mirror check ${label} parent` }).select("id").single());
  const child = await must(user.from("memories").insert({ user_id: userId, prompt: `Delete mirror check ${label} child`, parent_id: parent.id, version: 2 }).select("id").single());
  const ids = { conversations: [conversation.id], messages: messages.map(m => m.id), memories: [parent.id, child.id] };
  // Same dispatch the app's server function performs after a save.
  for (const table of ["conversations", "messages", "memories"] as const) await runPersistedHeavyMirror(user, userId, { table, operation: "upsert", ids: ids[table] });
  return ids;
}
async function counts(ids: Record<"conversations" | "messages" | "memories", string[]>) {
  const out: Record<string, { cloud: number; external: number }> = {};
  for (const table of ["conversations", "messages", "memories"] as const) {
    const cloud = await supabaseAdmin.from(table).select("id", { count: "exact", head: true }).in("id", ids[table]);
    if (cloud.error) throw cloud.error;
    const [external] = await sql.unsafe(`SELECT count(*)::int n FROM noquitai.${table} WHERE user_id=$1 AND id = ANY($2::uuid[])`, [userId, ids[table]]);
    out[table] = { cloud: cloud.count ?? -1, external: external!["n"] as number };
  }
  return out;
}
async function pending() {
  const { count, error } = await supabaseAdmin.from("external_mirror_outbox").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "pending");
  if (error) throw error;
  return count ?? -1;
}

const phase = process.argv[2];
try {
  if (phase === "app") {
    const ids = await seed("app");
    const created = await counts(ids);
    // Exactly what the app does when a chat and a memory are deleted.
    await user.from("messages").delete().eq("conversation_id", ids.conversations[0]!);
    const c = await user.from("conversations").delete().eq("id", ids.conversations[0]!);
    const m = await user.from("memories").delete().eq("id", ids.memories[0]!);
    if (c.error || m.error) throw new Error("Primary delete failed");
    await runPersistedHeavyMirror(user, userId, { table: "conversations", operation: "delete", ids: ids.conversations });
    await runPersistedHeavyMirror(user, userId, { table: "memories", operation: "delete", ids: [ids.memories[0]!] });
    const afterAppDispatch = await counts(ids);
    const pendingBeforeRetry = await pending();
    const retry = await retryHeavyMirrorOutbox(25); // same code as the hourly job
    console.log(JSON.stringify({ phase, created, afterAppDispatch, pendingBeforeRetry, retry, afterRetry: await counts(ids), pendingAfterRetry: await pending() }, null, 1));
  } else if (phase === "seed-account") {
    const ids = await seed("account");
    writeFileSync("external-supabase/reports/phase-a-account-delete-check.json", JSON.stringify({ userId, ids, seededAt: new Date().toISOString(), note: "Rows left in place; the temporary account is removed when the run ends and the hourly retry must remove the external copies." }, null, 2));
    console.log(JSON.stringify({ phase, seeded: await counts(ids), pending: await pending() }, null, 1));
  } else if (phase === "check-account") {
    const saved = JSON.parse(readFileSync("external-supabase/reports/phase-a-account-delete-check.json", "utf8")) as { userId: string; ids: Record<"conversations" | "messages" | "memories", string[]> };
    if (saved.userId !== userId && process.argv[3] !== "--saved-user") throw new Error("Different test account");
    console.log(JSON.stringify({ phase, counts: await counts(saved.ids), pending: await pending() }, null, 1));
  } else throw new Error("Unknown phase");
} finally { await sql.end(); }
