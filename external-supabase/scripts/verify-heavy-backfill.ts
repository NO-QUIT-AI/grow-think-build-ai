import { writeFileSync } from "node:fs";
import postgres from "postgres";
import { supabaseAdmin } from "../../src/integrations/supabase/client.server";

const tables = ["conversations", "messages", "memories", "artifacts", "knowledge"] as const;
type Table = (typeof tables)[number];
type Row = Record<string, unknown> & { id: string; user_id: string };
const liveConversationId = process.env["PHASE_A_LIVE_CONVERSATION_ID"];
const publishedAt = "2026-12-15T07:15:27.804253+00:00";

async function readAll(table: Table): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await supabaseAdmin.from(table).select("*").order("id").range(offset, offset + 499);
    if (page.error) throw new Error(`Primary verification read failed for ${table}: ${page.error.message}`);
    const batch = (page.data ?? []) as Row[];
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

async function insertSnapshot(sql: postgres.Sql, table: Table, rows: Row[]) {
  for (let offset = 0; offset < rows.length; offset += 250) {
    const batch = JSON.stringify(rows.slice(offset, offset + 250));
    await sql.unsafe(`INSERT INTO pg_temp.phase_restore_${table} SELECT * FROM jsonb_populate_recordset(NULL::noquitai.${table}, $1::text::jsonb)`, [batch]);
  }
}

async function main() {
  if (!process.env["EXT_SUPABASE_DB_URL"]) throw new Error("External server-only connection is missing");
  const records = Object.fromEntries(await Promise.all(tables.map(async (table) => [table, await readAll(table)]))) as Record<Table, Row[]>;
  const sql = postgres(process.env["EXT_SUPABASE_DB_URL"], { max: 1, prepare: false });
  try {
    const report = await sql.begin(async (tx) => {
      const comparisons: Record<string, unknown> = {};
      for (const table of tables) {
        await tx.unsafe(`CREATE TEMP TABLE phase_restore_${table} AS SELECT * FROM noquitai.${table} WITH NO DATA`);
        await insertSnapshot(tx, table, records[table]);
        const [comparison] = await tx.unsafe(`
          SELECT
            (SELECT count(*)::int FROM pg_temp.phase_restore_${table}) AS source_count,
            (SELECT count(*)::int FROM noquitai.${table}) AS external_count,
            (SELECT count(*)::int FROM pg_temp.phase_restore_${table} s LEFT JOIN noquitai.${table} e ON e.id=s.id WHERE e.id IS NULL) AS missing,
            (SELECT count(*)::int FROM noquitai.${table} e LEFT JOIN pg_temp.phase_restore_${table} s ON s.id=e.id WHERE s.id IS NULL) AS external_only,
            (SELECT count(*)::int FROM pg_temp.phase_restore_${table} s JOIN noquitai.${table} e ON e.id=s.id WHERE s.user_id IS DISTINCT FROM e.user_id) AS owner_mismatches,
            (SELECT count(*)::int FROM pg_temp.phase_restore_${table} s JOIN noquitai.${table} e ON e.id=s.id WHERE row_to_json(s)::text IS DISTINCT FROM row_to_json(e)::text) AS content_mismatches
        `);
        comparisons[table] = comparison;
      }
      const [relations] = await tx`
        SELECT
          (SELECT count(*)::int FROM pg_temp.phase_restore_messages m LEFT JOIN pg_temp.phase_restore_conversations c ON c.id=m.conversation_id AND c.user_id=m.user_id WHERE c.id IS NULL) AS source_message_orphans,
          (SELECT count(*)::int FROM noquitai.messages m LEFT JOIN noquitai.conversations c ON c.id=m.conversation_id AND c.user_id=m.user_id WHERE c.id IS NULL) AS external_message_orphans,
          (SELECT count(*)::int FROM pg_temp.phase_restore_memories m LEFT JOIN pg_temp.phase_restore_memories p ON p.id=m.parent_id AND p.user_id=m.user_id WHERE m.parent_id IS NOT NULL AND p.id IS NULL) AS source_memory_orphans,
          (SELECT count(*)::int FROM noquitai.memories m LEFT JOIN noquitai.memories p ON p.id=m.parent_id AND p.user_id=m.user_id WHERE m.parent_id IS NOT NULL AND p.id IS NULL) AS external_memory_orphans
      `;
      let production: unknown = { checked: false };
      if (liveConversationId) {
        const [conversation] = await tx`
          SELECT row_to_json(s)::text AS source_json, row_to_json(e)::text AS external_json
          FROM pg_temp.phase_restore_conversations s JOIN noquitai.conversations e ON e.id=s.id WHERE s.id=${liveConversationId}
        `;
        if (!conversation) throw new Error("Live verification conversation is not present in both databases");
        const [messages] = await tx`
          SELECT
            (SELECT count(*)::int FROM pg_temp.phase_restore_messages WHERE conversation_id=${liveConversationId}) AS source_messages,
            (SELECT count(*)::int FROM noquitai.messages WHERE conversation_id=${liveConversationId}) AS external_messages,
            (SELECT count(*)::int FROM pg_temp.phase_restore_messages s JOIN noquitai.messages e ON e.id=s.id
              WHERE s.conversation_id=${liveConversationId} AND row_to_json(s)::text IS DISTINCT FROM row_to_json(e)::text) AS content_mismatches
        `;
        const messageIds = records.messages.filter((row) => row.conversation_id === liveConversationId).map((row) => row.id);
        const { data: events, error } = await supabaseAdmin.from("external_mirror_outbox").select("status,record_id")
          .in("record_id", [liveConversationId, ...messageIds]).gte("created_at", publishedAt);
        if (error) throw new Error(`Live outbox verification failed: ${error.message}`);
        production = {
          checked: true,
          conversation_id: liveConversationId,
          conversation_byte_identical: conversation.source_json === conversation.external_json,
          ...messages,
          mirror_events_after_publish: events?.length ?? 0,
          mirror_events_done: events?.filter((event) => event.status === "done").length ?? 0,
          mirror_events_other_status: events?.filter((event) => event.status !== "done").length ?? 0,
        };
      }
      return { comparisons, relations, production };
    });
    const pending = await supabaseAdmin.from("external_mirror_outbox").select("id", { count: "exact", head: true }).eq("status", "pending");
    if (pending.error) throw new Error(`Pending outbox verification failed: ${pending.error.message}`);
    const finalReport = {
      verified_at: new Date().toISOString(),
      primary: "Lovable Cloud",
      reads_switched: false,
      deletes_performed: 0,
      ...report,
      pending_outbox: pending.count ?? 0,
    };
    writeFileSync("/tmp/phase-a-verification.json", JSON.stringify(finalReport, null, 2));
    console.log(JSON.stringify(finalReport, null, 2));
  } finally {
    await sql.end();
  }
}

await main();
