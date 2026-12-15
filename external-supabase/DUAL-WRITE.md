# Phase A dual-write operations

Lovable Cloud remains the primary and all app reads still use it. Only conversations,
messages and memories are mirrored. External RPCs are executable by the server's
service role only; the `noquitai` schema remains outside the exposed Data API.

## Switches

- `EXT_SUPABASE_DUAL_WRITE=true` enables the application dispatcher. The preview
  receives secret changes immediately; the published code receives them on publish.
- `public.external_mirror_control.enabled` is the private, database-backed instant-off
  control. Trusted maintenance may set its single row to false without publishing.
  Both dispatch and replay check it. Already-started requests may finish.
- Disabling mirroring never changes primary reads or saves. Capturing events pauses
  with the database switch; changes made during that pause need a later approved backfill.

## Capture and recovery

After each primary insert/update/delete, a database trigger records the owner, table,
record ID, operation and sequence in the private outbox. It performs no network I/O.
Capture failures warn rather than rejecting the primary save.

The browser starts a separate non-blocking authenticated mirror call. Chat tools and
Studio start background work using request `waitUntil` when the runtime provides it.
If a tab closes or a request is interrupted, its primary transaction's event still exists.
Failures stay pending with a bounded private error. Replay reads current primary data;
it does not trust browser-supplied rows or old queue payloads. Conversation parents and
memory ancestors are copied before children. External locks and sequence tombstones
prevent old retries overwriting a newer edit or resurrecting a deleted row.

From a trusted project sandbox with its configured server secrets, run one bounded batch:

```bash
bun external-supabase/scripts/retry-heavy-mirror.ts
```

Repeat batches for a larger backlog. This step has no recurring retry schedule and does
not backfill writes from before event capture was installed. Existing source data is
never bulk-deleted or modified by mirror maintenance.

Run the retained SQL ordering test only against the external database:

```bash
psql "$EXT_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f external-supabase/tests/mirror-ordering.sql
```

The SQL test creates only temporary test records inside a rolled-back transaction.
Do not print credentials, row contents or private session data while operating these checks.