import { test } from "node:test";
import assert from "node:assert/strict";
import {
  heavyMirrorRetryDelaySeconds,
  mirrorHeavyChange,
  removeOrConfirmGone,
  runHeavyMirrorRetryBatch,
  type HeavyMirrorDeps,
  type HeavyMirrorRetryEvent,
  type HeavyMirrorRow,
} from "./heavy-mirror.server";
import type { HeavyMirrorInput } from "./heavy-mirror";
import workflowCollection from "./workflows";
import { hourly } from "@lovable.dev/workflows-sdk";

function fixture(rows: Partial<Record<HeavyMirrorInput["table"], HeavyMirrorRow[]>>, failing = false) {
  const writes: { action: string; table: string; row?: HeavyMirrorRow; id?: string }[] = [];
  const queued: string[] = [];
  const resolved: string[] = [];
  const deps: HeavyMirrorDeps = {
    enabled: true,
    read: async (table, id) => rows[table]?.find(row => row["id"] === id) ?? null,
    upsert: async (table, row) => {
      if (failing) throw new Error("external unavailable");
      writes.push({ action: "upsert", table, row });
    },
    remove: async (table, id) => {
      if (failing) throw new Error("external unavailable");
      writes.push({ action: "delete", table, id });
    },
    queue: async (_input, id) => { queued.push(id); },
    resolve: async (_table, id) => { resolved.push(id); },
  };
  return { deps, writes, queued, resolved };
}

const userId = "00000000-0000-4000-8000-000000000001";
const conversationId = "00000000-0000-4000-8000-000000000002";
const messageId = "00000000-0000-4000-8000-000000000003";
const memoryId = "00000000-0000-4000-8000-000000000004";
const parentId = "00000000-0000-4000-8000-000000000005";

test("keeps all work disabled when the instant-off flag is off", async () => {
  const state = fixture({});
  const result = await mirrorHeavyChange(userId, { table: "memories", operation: "upsert", ids: [memoryId] }, { ...state.deps, enabled: false });
  assert.deepEqual(result, { status: "disabled", mirrored: 0, queued: 0 });
  assert.equal(state.writes.length, 0);
});

test("writes the authoritative conversation parent before the identical message", async () => {
  const conversation = { id: conversationId, user_id: userId, title: "Portfolio", created_at: "2026-12-14T00:00:00Z", updated_at: "2026-12-14T00:00:00Z" };
  const message = { id: messageId, conversation_id: conversationId, user_id: userId, role: "user", content: "Build my portfolio", reasoning: null, created_at: "2026-12-14T00:00:01Z" };
  const state = fixture({ conversations: [conversation], messages: [message] });
  const result = await mirrorHeavyChange(userId, { table: "messages", operation: "upsert", ids: [messageId] }, state.deps);
  assert.equal(result.status, "mirrored");
  assert.deepEqual(state.writes, [
    { action: "upsert", table: "conversations", row: conversation },
    { action: "upsert", table: "messages", row: message },
  ]);
});

test("writes memory ancestors root-first without changing IDs or ownership", async () => {
  const parent = { id: parentId, user_id: userId, parent_id: null, prompt: "Parent" };
  const memory = { id: memoryId, user_id: userId, parent_id: parentId, prompt: "Child" };
  const state = fixture({ memories: [memory, parent] });
  await mirrorHeavyChange(userId, { table: "memories", operation: "upsert", ids: [memoryId] }, state.deps);
  assert.deepEqual(state.writes.map(write => write.row?.["id"]), [parentId, memoryId]);
  assert.equal(state.writes.every(write => write.row?.["user_id"] === userId), true);
});

test("queues an outage without rejecting or changing the primary row", async () => {
  const memory = { id: memoryId, user_id: userId, parent_id: null, prompt: "Still saved in Lovable Cloud" };
  const state = fixture({ memories: [memory] }, true);
  const result = await mirrorHeavyChange(userId, { table: "memories", operation: "upsert", ids: [memoryId] }, state.deps);
  assert.deepEqual(result, { status: "queued", mirrored: 0, queued: 1 });
  assert.deepEqual(state.queued, [memoryId]);
  assert.equal(memory.prompt, "Still saved in Lovable Cloud");
});

test("a retry reads the latest source state instead of replaying stale content", async () => {
  const memory = { id: memoryId, user_id: userId, parent_id: null, prompt: "newest edit", version: 2 };
  const state = fixture({ memories: [memory] });
  await mirrorHeavyChange(userId, { table: "memories", operation: "upsert", ids: [memoryId] }, state.deps, "outbox-1");
  assert.equal(state.writes[0]?.row?.["prompt"], "newest edit");
  assert.equal(state.writes[0]?.row?.["version"], 2);
});

test("mirrors deletes and resolves the matching queued record", async () => {
  const state = fixture({});
  const result = await mirrorHeavyChange(userId, { table: "memories", operation: "delete", ids: [memoryId] }, state.deps, "outbox-1");
  assert.equal(result.status, "mirrored");
  assert.deepEqual(state.writes, [{ action: "delete", table: "memories", id: memoryId }]);
  assert.deepEqual(state.resolved, [memoryId]);
});

test("turns an upsert retry into a delete when the source row no longer exists", async () => {
  const state = fixture({});
  await mirrorHeavyChange(userId, { table: "messages", operation: "upsert", ids: [messageId] }, state.deps);
  assert.deepEqual(state.writes, [{ action: "delete", table: "messages", id: messageId }]);
});

test("a delayed delete reconciles a currently existing source row instead of deleting it", async () => {
  const memory = { id: memoryId, user_id: userId, parent_id: null, prompt: "current source" };
  const state = fixture({ memories: [memory] });
  await mirrorHeavyChange(userId, { table: "memories", operation: "delete", ids: [memoryId] }, state.deps);
  assert.deepEqual(state.writes, [{ action: "upsert", table: "memories", row: memory }]);
});

test("cross-user source rows are never mirrored", async () => {
  const state = fixture({ memories: [{ id: memoryId, user_id: "another-user", parent_id: null }] });
  const result = await mirrorHeavyChange(userId, { table: "memories", operation: "upsert", ids: [memoryId] }, state.deps);
  assert.equal(result.queued, 1);
  assert.equal(state.writes.length, 0);
});

test("a missing conversation parent queues the child instead of creating an orphan", async () => {
  const state = fixture({ messages: [{ id: messageId, user_id: userId, conversation_id: conversationId }] });
  const result = await mirrorHeavyChange(userId, { table: "messages", operation: "upsert", ids: [messageId] }, state.deps);
  assert.equal(result.queued, 1);
  assert.equal(state.writes.length, 0);
});

test("automatic retry backoff grows hourly and is capped at one day", () => {
  assert.equal(heavyMirrorRetryDelaySeconds(0), 3_600);
  assert.equal(heavyMirrorRetryDelaySeconds(1), 7_200);
  assert.equal(heavyMirrorRetryDelaySeconds(2), 14_400);
  assert.equal(heavyMirrorRetryDelaySeconds(6), 86_400);
  assert.equal(heavyMirrorRetryDelaySeconds(100), 86_400);
});

test("an instant-off scheduled batch never claims pending work", async () => {
  const result = await runHeavyMirrorRetryBatch(25, {
    enabled: false,
    claim: async () => { throw new Error("must not claim"); },
    retry: async () => { throw new Error("must not retry"); },
  });
  assert.deepEqual(result, { scanned: 0, mirrored: 0, queued: 0 });
});

test("a scheduled batch is bounded and processes each claimed event once", async () => {
  const events: HeavyMirrorRetryEvent[] = [
    { id: "retry-1", user_id: userId, table_name: "memories", record_id: memoryId, operation: "upsert", event_sequence: 1 },
    { id: "retry-2", user_id: userId, table_name: "messages", record_id: messageId, operation: "upsert", event_sequence: 2 },
  ];
  const retried: string[] = [];
  const result = await runHeavyMirrorRetryBatch(1_000, {
    enabled: true,
    claim: async (limit, leaseSeconds) => {
      assert.equal(limit, 100);
      assert.equal(leaseSeconds, 900);
      return events;
    },
    retry: async event => {
      retried.push(event.id);
      return event.id === "retry-1" ? { mirrored: 1, queued: 0 } : { mirrored: 0, queued: 1 };
    },
  });
  assert.deepEqual(retried, ["retry-1", "retry-2"]);
  assert.deepEqual(result, { scanned: 2, mirrored: 1, queued: 1 });
});

test("a claim failure reaches the workflow step retry policy", async () => {
  await assert.rejects(runHeavyMirrorRetryBatch(25, {
    enabled: true,
    claim: async () => { throw new Error("primary temporarily unavailable"); },
    retry: async () => ({ mirrored: 0, queued: 0 }),
  }), /primary temporarily unavailable/);
});

test("registers one non-overlapping hourly automatic retry schedule", () => {
  assert.equal(workflowCollection.triggers.length, 1);
  const trigger = workflowCollection.triggers[0];
  assert.equal(trigger?.id, "hourly-external-mirror-retry");
  assert.deepEqual(trigger?.cadence, hourly());
  assert.equal(trigger?.overlapPolicy, "skip");
  assert.equal(trigger?.enabled, true);
});

test("a delete whose answer was lost counts as done only when the record is confirmed gone", async () => {
  const timedOut = async () => { throw new Error("AbortError"); };
  await removeOrConfirmGone(timedOut, async () => false);
  await assert.rejects(removeOrConfirmGone(timedOut, async () => true), /AbortError/);
  await assert.rejects(removeOrConfirmGone(timedOut, async () => { throw new Error("offline"); }), /AbortError/);
});
