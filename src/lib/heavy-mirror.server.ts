import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { HeavyMirrorInput, HeavyMirrorTable } from "./heavy-mirror";

export type HeavyMirrorRow = Record<string, unknown>;

export interface HeavyMirrorDeps {
  enabled: boolean;
  read: (table: HeavyMirrorTable, id: string, userId: string) => Promise<HeavyMirrorRow | null>;
  upsert: (table: HeavyMirrorTable, row: HeavyMirrorRow) => Promise<void>;
  remove: (table: HeavyMirrorTable, id: string, userId: string) => Promise<void>;
  queue: (input: HeavyMirrorInput, id: string, userId: string, error: unknown, outboxId?: string) => Promise<void>;
  resolve: (table: HeavyMirrorTable, id: string, userId: string, outboxId?: string) => Promise<void>;
}

function errorText(error: unknown) {
  if (error instanceof Error) return error.message.slice(0, 300);
  if (error && typeof error === "object") {
    const detail = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const text = [detail.message, detail.details, detail.hint, detail.code]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" · ");
    if (text) return text.slice(0, 300);
  }
  return String(error).slice(0, 300);
}

export function externalMirrorClient(timeoutMs = 1_500) {
  if (process.env["NODE_ENV"] !== "production" && process.env["EXT_SUPABASE_MIRROR_OUTAGE_TEST"] === "true") {
    throw new Error("Simulated external outage");
  }
  const url = process.env["EXT_SUPABASE_URL"];
  const key = process.env["EXT_SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("External mirror is not configured.");
  return createClient(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        if (init?.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const abort = () => controller.abort();
        if (init?.signal?.aborted) controller.abort();
        else init?.signal?.addEventListener("abort", abort, { once: true });
        return fetch(input, { ...init, headers, signal: controller.signal }).finally(() => {
          clearTimeout(timer);
          init?.signal?.removeEventListener("abort", abort);
        });
      },
    },
  });
}

export function heavyMirrorRetryDelaySeconds(attempts: number) {
  const safeAttempts = Number.isFinite(attempts) ? Math.max(0, Math.floor(attempts)) : 0;
  return Math.min(86_400, 3_600 * 2 ** Math.min(safeAttempts, 6));
}

async function queueFailure(input: HeavyMirrorInput, id: string, userId: string, error: unknown, outboxId?: string) {
  try {
    if (outboxId) {
      const { data: existing, error: readError } = await supabaseAdmin
        .from("external_mirror_outbox")
        .select("attempts")
        .eq("id", outboxId)
        .eq("user_id", userId)
        .maybeSingle();
      if (readError) throw readError;
      const { error: updateError } = await supabaseAdmin.rpc("finish_external_mirror_retry", {
        p_id: outboxId,
        p_user: userId,
        p_error: errorText(error),
        p_delay_seconds: heavyMirrorRetryDelaySeconds(existing?.attempts ?? 0),
      });
      if (updateError) throw updateError;
    } else {
      const { error: insertError } = await supabaseAdmin.from("external_mirror_outbox").insert({
        user_id: userId,
        table_name: input.table,
        record_id: id,
        operation: input.operation,
        status: "pending",
        last_error: errorText(error),
        updated_at: new Date().toISOString(),
      });
      if (insertError) throw insertError;
    }
  } catch (queueError) {
    console.warn("[external-mirror] Could not record retry", errorText(queueError));
  }
}

async function resolveFailure(table: HeavyMirrorTable, id: string, userId: string, outboxId?: string) {
  try {
    if (outboxId) {
      const { error } = await supabaseAdmin.rpc("finish_external_mirror_retry", {
        p_id: outboxId,
        p_user: userId,
        p_error: "",
        p_delay_seconds: heavyMirrorRetryDelaySeconds(0),
      });
      if (error) throw error;
      return;
    }
    const { error } = await supabaseAdmin
      .from("external_mirror_outbox")
      .update({ status: "done", last_error: null, lease_expires_at: null, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("table_name", table)
      .eq("record_id", id)
      .eq("status", "pending");
    if (error) throw error;
  } catch (error) {
    console.warn("[external-mirror] Could not close retry", errorText(error));
  }
}

/** Supabase answers in 0.3–2.2 s; live saves run in the background, and the hourly retry has nobody waiting. */
export const LIVE_MIRROR_TIMEOUT_MS = 4_000;
export const RETRY_MIRROR_TIMEOUT_MS = 10_000;

/** A delete whose answer was lost still counts once the record is confirmed gone; any doubt keeps the failure. */
export async function removeOrConfirmGone(remove: () => Promise<void>, exists: () => Promise<boolean>) {
  try { await remove(); }
  catch (error) {
    let stillThere = true;
    try { stillThere = await exists(); } catch { /* cannot confirm: keep the original failure */ }
    if (stillThere) throw error;
  }
}

export function createHeavyMirrorDeps(source: SupabaseClient, sequence = 0, timeoutMs = LIVE_MIRROR_TIMEOUT_MS): HeavyMirrorDeps {
  let external: ReturnType<typeof externalMirrorClient> | undefined;
  const target = () => external ??= externalMirrorClient(timeoutMs);
  return {
    enabled: process.env["EXT_SUPABASE_DUAL_WRITE"] === "true",
    read: async (table, id, userId) => {
      const { data, error } = await source.from(table).select("*").eq("id", id).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return data as HeavyMirrorRow | null;
    },
    upsert: async (table, row) => {
      const { error } = await target().rpc("noquitai_mirror_upsert", { p_table: table, p_row: row, p_sequence: sequence });
      if (error) throw error;
    },
    remove: (table, id, userId) => removeOrConfirmGone(
      async () => {
        const { error } = await target().rpc("noquitai_mirror_delete", { p_table: table, p_id: id, p_user: userId, p_sequence: sequence });
        if (error) throw error;
      },
      async () => {
        const { data, error } = await target().rpc("noquitai_mirror_exists", { p_table: table, p_id: id, p_user: userId });
        if (error) throw error;
        return data !== false;
      },
    ),
    queue: queueFailure,
    resolve: resolveFailure,
  };
}

async function upsertOne(table: HeavyMirrorTable, id: string, userId: string, deps: HeavyMirrorDeps) {
  const row = await deps.read(table, id, userId);
  if (!row) {
    await deps.remove(table, id, userId);
    return;
  }
  if (row["id"] !== id || row["user_id"] !== userId) throw new Error("Source ownership check failed.");

  if (table === "messages") {
    const conversationId = row["conversation_id"];
    if (typeof conversationId !== "string") throw new Error("Message parent is missing.");
    const parent = await deps.read("conversations", conversationId, userId);
    if (!parent) throw new Error("Message parent is unavailable.");
    await deps.upsert("conversations", parent);
  }

  if (table === "memories") {
    const parents: HeavyMirrorRow[] = [];
    const seen = new Set<string>([id]);
    let parentId = row["parent_id"];
    while (typeof parentId === "string") {
      if (seen.has(parentId) || parents.length >= 32) throw new Error("Memory parent chain is invalid.");
      seen.add(parentId);
      const parent = await deps.read("memories", parentId, userId);
      if (!parent) throw new Error("Memory parent is unavailable.");
      parents.unshift(parent);
      parentId = parent["parent_id"];
    }
    for (const parent of parents) await deps.upsert("memories", parent);
  }

  await deps.upsert(table, row);
}

export async function mirrorHeavyChange(
  userId: string,
  input: HeavyMirrorInput,
  deps: HeavyMirrorDeps,
  outboxId?: string,
) {
  if (!deps.enabled) return { status: "disabled" as const, mirrored: 0, queued: 0 };
  let mirrored = 0;
  let queued = 0;
  for (const id of input.ids) {
    try {
      // Even a delete retry reconciles current primary state, never old payloads.
      await upsertOne(input.table, id, userId, deps);
      await deps.resolve(input.table, id, userId, outboxId);
      mirrored += 1;
    } catch (error) {
      await deps.queue(input, id, userId, error, outboxId);
      queued += 1;
      console.warn(`[external-mirror] ${input.table} mirror queued for retry`);
    }
  }
  return { status: queued ? "queued" as const : "mirrored" as const, mirrored, queued };
}

type WaitUntilRequest = Request & { waitUntil?: (promise: Promise<unknown>) => void };

export function scheduleHeavyMirror(request: Request, source: SupabaseClient, userId: string, input: HeavyMirrorInput) {
  const pending = runPersistedHeavyMirror(source, userId, input).catch((error) => {
    console.warn("[external-mirror] Background mirror failed", errorText(error));
  });
  const waitUntil = (request as WaitUntilRequest).waitUntil;
  if (waitUntil) waitUntil.call(request, pending);
  else void pending;
}

export async function runPersistedHeavyMirror(source: SupabaseClient, userId: string, input: HeavyMirrorInput) {
  if (process.env["EXT_SUPABASE_DUAL_WRITE"] !== "true") return { status: "disabled" as const, mirrored: 0, queued: 0 };
  const { data: control, error: controlError } = await supabaseAdmin.from("external_mirror_control").select("enabled").eq("id", true).single();
  if (controlError || !control?.enabled) return { status: "disabled" as const, mirrored: 0, queued: 0 };
  let mirrored = 0, queued = 0;
  for (const id of input.ids) {
    // The primary transaction already recorded the event, even if the tab closed.
    const { data: event, error } = await supabaseAdmin.from("external_mirror_outbox")
      .select("id,event_sequence").eq("user_id", userId).eq("table_name", input.table)
      .eq("record_id", id).order("event_sequence", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    if (!event) continue;
    const result = await mirrorHeavyChange(userId, { ...input, ids: [id] }, createHeavyMirrorDeps(source, event.event_sequence), event.id);
    mirrored += result.mirrored; queued += result.queued;
  }
  return { status: queued ? "queued" as const : "mirrored" as const, mirrored, queued };
}

export interface HeavyMirrorRetryEvent {
  id: string;
  user_id: string;
  table_name: HeavyMirrorTable;
  record_id: string;
  operation: HeavyMirrorInput["operation"];
  event_sequence: number;
}

export interface HeavyMirrorRetryBatchDeps {
  enabled: boolean;
  claim: (limit: number, leaseSeconds: number) => Promise<HeavyMirrorRetryEvent[]>;
  retry: (event: HeavyMirrorRetryEvent) => Promise<{ mirrored: number; queued: number }>;
}

export async function runHeavyMirrorRetryBatch(limit: number, deps: HeavyMirrorRetryBatchDeps) {
  if (!deps.enabled) return { scanned: 0, mirrored: 0, queued: 0 };
  const boundedLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const events = await deps.claim(boundedLimit, 900);
  let mirrored = 0;
  let queued = 0;
  for (const event of events) {
    const result = await deps.retry(event);
    mirrored += result.mirrored;
    queued += result.queued;
  }
  return { scanned: events.length, mirrored, queued };
}

export async function retryHeavyMirrorOutbox(limit = 25) {
  if (process.env["EXT_SUPABASE_DUAL_WRITE"] !== "true") return { scanned: 0, mirrored: 0, queued: 0 };
  const { data: control } = await supabaseAdmin.from("external_mirror_control").select("enabled").eq("id", true).single();
  return runHeavyMirrorRetryBatch(limit, {
    enabled: control?.enabled === true,
    claim: async (boundedLimit, leaseSeconds) => {
      const { data, error } = await supabaseAdmin.rpc("claim_external_mirror_retries", {
        p_limit: boundedLimit,
        p_lease_seconds: leaseSeconds,
      });
      if (error) throw error;
      return (data ?? []).map(item => ({
        ...item,
        table_name: item.table_name as HeavyMirrorTable,
        operation: item.operation as HeavyMirrorInput["operation"],
      }));
    },
    retry: item => mirrorHeavyChange(item.user_id, {
      table: item.table_name,
      operation: item.operation,
      ids: [item.record_id],
    }, createHeavyMirrorDeps(supabaseAdmin, item.event_sequence, RETRY_MIRROR_TIMEOUT_MS), item.id),
  });
}

type HeavyMirrorBatchResult = { scanned: number; mirrored: number; queued: number };

/** Runs several bounded batches so a large delete (such as a removed account) clears within hours, stopping at the first failure. */
export async function drainHeavyMirrorBatches(
  maxBatches: number,
  batchSize: number,
  runBatch: (limit: number) => Promise<HeavyMirrorBatchResult>,
) {
  const total: HeavyMirrorBatchResult = { scanned: 0, mirrored: 0, queued: 0 };
  for (let batch = 0; batch < Math.max(1, Math.min(8, Math.floor(maxBatches))); batch += 1) {
    const result = await runBatch(batchSize);
    total.scanned += result.scanned;
    total.mirrored += result.mirrored;
    total.queued += result.queued;
    if (result.scanned < batchSize || result.queued > 0) break;
  }
  return total;
}

export function drainHeavyMirrorOutbox() {
  return drainHeavyMirrorBatches(4, 25, retryHeavyMirrorOutbox);
}
