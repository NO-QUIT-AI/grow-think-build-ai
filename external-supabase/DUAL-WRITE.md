# Phase A dual-write operations

Lovable Cloud remains the primary. App reads use it for everyone, except the owner while the private owner read switch (Owner Panel, default off) is on. Only conversations,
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

The `external-mirror-retry` App Workflow runs once per hour on the published app. Each
run claims at most 25 eligible events with a 15-minute lease; overlapping scheduled or
manual runs cannot claim the same live lease. Only the newest pending event for each
record is claimed, and events superseded by a completed newer event are closed without
another external write. The workflow's own step has two attempts for infrastructure
errors, while each mirror failure stays pending with exponential backoff from one hour
to a maximum of one day. External sequence checks and upserts keep repeated recovery
idempotent. The schedule starts only after publish; preview schedules do not fire.

From a trusted project sandbox with its configured server secrets, the same bounded
recovery can also be run manually:

```bash
bun external-supabase/scripts/retry-heavy-mirror.ts
```

Repeat batches for a larger backlog. Automatic and manual replay use the same atomic
claims, so they do not duplicate in-flight work. This does not backfill writes from
before event capture was installed. Existing source data is never bulk-deleted or
modified by mirror maintenance.

Run the retained SQL ordering test only against the external database:

```bash
psql "$EXT_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f external-supabase/tests/mirror-ordering.sql
```

The SQL test creates only temporary test records inside a rolled-back transaction.
Do not print credentials, row contents or private session data while operating these checks.
## Deletes and account removal

Database-level capture records every delete, including rows removed by an account
removal cascade, so nothing depends on the app sending the delete. App deletes are
dispatched at once; cascade deletes are delivered by the hourly retry (v2: up to 100
changes per run, stopping at the first failure). External relations cascade like the
primary. `scripts/verify-delete-mirroring.ts` repeats the real check with a temporary account.

## Owner read switch

`public.external_read_switch` holds one private row per owner, default off. Every read
re-checks ownership, the switch, both mirror switches and unsent saves for that owner;
any failure, timeout or doubt returns Lovable Cloud data. Writes always go to Lovable Cloud.
