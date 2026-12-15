import { writeFileSync } from "node:fs";
import postgres from "postgres";
import { supabaseAdmin } from "../../src/integrations/supabase/client.server";
import { decryptBackup, encryptBackup } from "../../src/lib/security-crypto";
import { r2 } from "../../src/lib/r2.server";

const tables = ["conversations", "messages", "memories", "artifacts", "knowledge"] as const;
type Table = (typeof tables)[number];
type Row = Record<string, unknown> & { id: string };
type Records = Record<Table, Row[]>;
const resultPath = "/tmp/phase-a-backfill-result.json";
const backupOwner = "phase-a-heavy-backfill-v1";

async function readAll(table: Table): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await supabaseAdmin.from(table).select("*").order("id").range(offset, offset + 499);
    if (page.error) throw new Error(`Primary backup read failed for ${table}: ${page.error.message}`);
    const batch = (page.data ?? []) as Row[];
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

function rootsFirst(rows: Row[]): Row[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ordered: Row[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  const visit = (row: Row) => {
    if (done.has(row.id)) return;
    if (visiting.has(row.id)) throw new Error(`Memory parent cycle at ${row.id}`);
    visiting.add(row.id);
    const parentId = typeof row.parent_id === "string" ? row.parent_id : null;
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent) visit(parent);
    visiting.delete(row.id);
    done.add(row.id);
    ordered.push(row);
  };
  rows.forEach(visit);
  return ordered;
}

async function restoreRows(sql: postgres.Sql, table: Table, rows: Row[], target: "backup" | "live") {
  for (let offset = 0; offset < rows.length; offset += 250) {
    const batch = sql.json(rows.slice(offset, offset + 250));
    if (target === "backup") {
      if (table === "conversations") await sql`INSERT INTO pg_temp.phase_restore_conversations SELECT * FROM jsonb_populate_recordset(NULL::noquitai.conversations, ${batch}::jsonb)`;
      if (table === "messages") await sql`INSERT INTO pg_temp.phase_restore_messages SELECT * FROM jsonb_populate_recordset(NULL::noquitai.messages, ${batch}::jsonb)`;
      if (table === "memories") await sql`INSERT INTO pg_temp.phase_restore_memories SELECT * FROM jsonb_populate_recordset(NULL::noquitai.memories, ${batch}::jsonb)`;
      if (table === "artifacts") await sql`INSERT INTO pg_temp.phase_restore_artifacts SELECT * FROM jsonb_populate_recordset(NULL::noquitai.artifacts, ${batch}::jsonb)`;
      if (table === "knowledge") await sql`INSERT INTO pg_temp.phase_restore_knowledge SELECT * FROM jsonb_populate_recordset(NULL::noquitai.knowledge, ${batch}::jsonb)`;
    } else if (table === "artifacts") {
      await sql`INSERT INTO noquitai.artifacts SELECT * FROM jsonb_populate_recordset(NULL::noquitai.artifacts, ${batch}::jsonb)
        ON CONFLICT (id) DO UPDATE SET user_id=excluded.user_id, kind=excluded.kind, title=excluded.title,
        content=excluded.content, created_at=excluded.created_at`;
    } else if (table === "knowledge") {
      await sql`INSERT INTO noquitai.knowledge SELECT * FROM jsonb_populate_recordset(NULL::noquitai.knowledge, ${batch}::jsonb)
        ON CONFLICT (id) DO UPDATE SET user_id=excluded.user_id, topic=excluded.topic, content=excluded.content,
        tags=excluded.tags, source=excluded.source, confidence=excluded.confidence,
        created_at=excluded.created_at, updated_at=excluded.updated_at`;
    }
  }
}

async function verifyRestore(sql: postgres.Sql, records: Records) {
  await sql.begin(async (tx) => {
    await tx`CREATE TEMP TABLE phase_restore_conversations AS SELECT * FROM noquitai.conversations WITH NO DATA`;
    await tx`CREATE TEMP TABLE phase_restore_messages AS SELECT * FROM noquitai.messages WITH NO DATA`;
    await tx`CREATE TEMP TABLE phase_restore_memories AS SELECT * FROM noquitai.memories WITH NO DATA`;
    await tx`CREATE TEMP TABLE phase_restore_artifacts AS SELECT * FROM noquitai.artifacts WITH NO DATA`;
    await tx`CREATE TEMP TABLE phase_restore_knowledge AS SELECT * FROM noquitai.knowledge WITH NO DATA`;
    for (const table of tables) {
      await restoreRows(tx, table, records[table], "backup");
      const restored = await tx.unsafe(`SELECT id FROM pg_temp.phase_restore_${table} ORDER BY id`) as { id: string }[];
      const expectedIds = records[table].map((row) => row.id).sort();
      const restoredIds = restored.map((row) => row.id).sort();
      if (JSON.stringify(expectedIds) !== JSON.stringify(restoredIds)) throw new Error(`Backup restore verification failed for ${table}`);
    }
  });
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function main() {
  const backupSecret = process.env["SECURITY_BACKUP_KEY"];
  const externalUrl = process.env["EXT_SUPABASE_DB_URL"];
  if (!backupSecret || !externalUrl) throw new Error("Required server-only backup/external credentials are missing");
  const startedAt = new Date().toISOString();
  const records = Object.fromEntries(await Promise.all(tables.map(async (table) => [table, await readAll(table)]))) as Records;
  const plaintext = JSON.stringify({ version: 1, createdAt: startedAt, scope: "Phase A five heavy tables; full primary snapshot", records });
  const envelope = await encryptBackup(plaintext, backupSecret, backupOwner);
  const objectId = crypto.randomUUID();
  const key = `phase-a/backups/${startedAt.replaceAll(":", "-")}/${objectId}.enc`;
  const { client, base } = r2();
  const upload = await client.fetch(`${base}/${key}`, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: envelope });
  if (!upload.ok) throw new Error(`Encrypted backup upload failed (${upload.status})`);
  const download = await client.fetch(`${base}/${key}`);
  if (!download.ok) throw new Error(`Encrypted backup verification download failed (${download.status})`);
  const downloadedEnvelope = await download.text();
  if (downloadedEnvelope !== envelope) throw new Error("Encrypted backup download differed from the uploaded envelope");
  const decrypted = await decryptBackup(downloadedEnvelope, backupSecret, backupOwner);
  if (decrypted !== plaintext) throw new Error("Encrypted backup did not decrypt byte-for-byte");
  const parsed = JSON.parse(decrypted) as { records: Records };
  const sql = postgres(externalUrl, { max: 1, prepare: false });
  try {
    await verifyRestore(sql, parsed.records);
    const backup = {
      created_at: startedAt,
      r2_key: key,
      encryption: "HKDF-SHA256 + AES-256-GCM",
      envelope_sha256: await sha256(envelope),
      byte_identical_decrypt: true,
      restore_test: "passed: all five typed temporary tables restored with exact IDs and counts",
      rows: Object.fromEntries(tables.map((table) => [table, records[table].length])),
    };
    writeFileSync(resultPath, JSON.stringify({ backup, copy: { status: "backup_verified" } }, null, 2));
    console.log("Encrypted backup and typed restore verification passed; starting idempotent reconciliation.");

    // Existing sequence-protected rows win over this historical sequence-zero reconciliation.
    for (const table of ["conversations", "memories", "messages"] as const) {
      const rows = table === "memories" ? rootsFirst(records.memories) : records[table];
      for (const row of rows) await sql`SELECT public.noquitai_mirror_upsert(${table}, ${sql.json(row)}::jsonb, 0)`;
      console.log(`Reconciled ${table}: ${rows.length} current primary rows evaluated.`);
    }
    for (const table of ["artifacts", "knowledge"] as const) {
      await restoreRows(sql, table, records[table], "live");
      console.log(`Reconciled ${table}: ${records[table].length} current primary rows evaluated.`);
    }
    writeFileSync(resultPath, JSON.stringify({
      backup,
      copy: {
        status: "complete",
        completed_at: new Date().toISOString(),
        idempotent: true,
        source_rows_evaluated: Object.fromEntries(tables.map((table) => [table, records[table].length])),
        deletes: 0,
        stale_overwrite_protection: "sequence-zero mirror writes skip newer mirrored rows",
      },
    }, null, 2));
    console.log(`Backfill complete; verification metadata saved to ${resultPath}`);
  } finally {
    await sql.end();
  }
}

await main();
