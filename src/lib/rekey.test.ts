import { test } from "node:test";
import assert from "node:assert/strict";
import { decryptVaultValue, encryptVaultValue, vaultKeyVersion } from "./vault-crypto";
import { decryptBackup, encryptBackup } from "./security-crypto";
import { runRekey, type RekeyDb, type RekeyStore } from "./rekey.server";

const OLD_V = "old-vault-secret";
const NEW_V = "new-vault-secret";
const OLD_B = "old-backup-secret";
const NEW_B = "new-backup-secret";
const secrets = { vaultOld: OLD_V, vaultNew: NEW_V, backupOld: OLD_B, backupNew: NEW_B };

function fakeStore(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  const store: RekeyStore = {
    async get(k) {
      return map.get(k) ?? null;
    },
    async put(k, v) {
      map.set(k, v);
    },
    async delete(k) {
      map.delete(k);
    },
    async list(prefix) {
      return [...map.keys()].filter((k) => k.startsWith(prefix));
    },
  };
  return { store, map };
}
function fakeDb(rows: { user_id: string; object_id: string | null }[] = []) {
  const db: RekeyDb = {
    async listBackupSettings() {
      return rows;
    },
    async casBackupObject(userId, oldId, newId) {
      const row = rows.find((r) => r.user_id === userId && r.object_id === oldId);
      if (!row) return false;
      row.object_id = newId;
      return true;
    },
  };
  return { db, rows };
}

test("vault dual-read: old object readable with [new, old], new write is v2", async () => {
  const oldBody = await encryptVaultValue("s3cr3t-value", OLD_V);
  assert.equal(vaultKeyVersion(oldBody), 1);
  const read = await decryptVaultValue(oldBody, [NEW_V, OLD_V]);
  assert.equal(read.value, "s3cr3t-value");
  assert.equal(read.keyIndex, 1);
  const newBody = await encryptVaultValue("s3cr3t-value", NEW_V, 2);
  assert.equal(vaultKeyVersion(newBody), 2);
  assert.equal((await decryptVaultValue(newBody, [NEW_V, OLD_V])).keyIndex, 0);
  await assert.rejects(decryptVaultValue(oldBody, ["wrong-key"]));
});

test("backup dual-read: v1 envelope with [new, old], v2 write marker", async () => {
  const v1 = await encryptBackup("hello backup", OLD_B, "user-1");
  assert.equal(JSON.parse(v1).version, 1);
  assert.equal(await decryptBackup(v1, [NEW_B, OLD_B], "user-1"), "hello backup");
  const v2 = await encryptBackup("hello backup", NEW_B, "user-1", 2);
  assert.equal(JSON.parse(v2).version, 2);
  assert.equal(await decryptBackup(v2, [NEW_B, OLD_B], "user-1"), "hello backup");
  await assert.rejects(decryptBackup(v1, [NEW_B], "user-1"));
});

test("rekey dry-run classifies without writing", async () => {
  const { store, map } = fakeStore({
    "vault/A.enc": await encryptVaultValue("a", OLD_V),
    "vault/B.enc": await encryptVaultValue("b", NEW_V, 2),
    "vault/C.enc": await encryptVaultValue("c", "unknown-key"),
    "security-backups/user-1/obj1.enc": await encryptBackup("data", OLD_B, "user-1"),
  });
  const { db } = fakeDb([{ user_id: "user-1", object_id: "obj1" }]);
  const before = new Map(map);
  const report = await runRekey({ store, db, secrets }, { mode: "dry-run", scope: "both" });
  assert.equal(report.scanned, 4);
  assert.equal(report.alreadyV2, 1);
  assert.equal(report.oldReadable, 2);
  assert.equal(report.unreadable, 1);
  assert.equal(report.rekeyed, 0);
  assert.deepEqual(map, before);
});

test("rekey execute: vault + referenced backup rotated, backup-first, idempotent", async () => {
  const { store, map } = fakeStore({
    "vault/A.enc": await encryptVaultValue("a-value", OLD_V),
    "security-backups/user-1/obj1.enc": await encryptBackup("backup-data", OLD_B, "user-1"),
    "security-backups/user-2/orphan.enc": await encryptBackup("orphan-data", OLD_B, "user-2"),
  });
  const { db, rows } = fakeDb([{ user_id: "user-1", object_id: "obj1" }]);
  const report = await runRekey({ store, db, secrets }, { mode: "execute", scope: "both" });
  assert.equal(report.rekeyed, 3);
  assert.equal(report.failed, 0);
  // Vault now v2 + readable with new key only; original preserved under rekey-backup/
  assert.equal(vaultKeyVersion(map.get("vault/A.enc")!), 2);
  assert.equal((await decryptVaultValue(map.get("vault/A.enc")!, [NEW_V])).value, "a-value");
  assert.ok(map.has("rekey-backup/vault/A.enc"));
  // Referenced backup: DB pointer moved, old object gone, new readable with new key
  const newId = rows[0]!.object_id!;
  assert.notEqual(newId, "obj1");
  assert.equal(map.has("security-backups/user-1/obj1.enc"), false);
  assert.equal(
    await decryptBackup(map.get(`security-backups/user-1/${newId}.enc`)!, NEW_B, "user-1"),
    "backup-data",
  );
  assert.ok(map.has("rekey-backup/security-backups/user-1/obj1.enc"));
  // Orphan rekeyed in place
  assert.equal(
    await decryptBackup(map.get("security-backups/user-2/orphan.enc")!, NEW_B, "user-2"),
    "orphan-data",
  );
  // Lock released; rerun is a no-op (all v2)
  assert.equal(map.has("rekey-backup/.lock.json"), false);
  const again = await runRekey({ store, db, secrets }, { mode: "execute", scope: "both" });
  assert.equal(again.rekeyed, 0);
  assert.equal(again.alreadyV2, 3);
  assert.equal(again.oldReadable, 0);
});

test("rekey execute refuses without new keys; lock blocks concurrent run", async () => {
  const { store } = fakeStore({ "vault/A.enc": await encryptVaultValue("a", OLD_V) });
  const { db } = fakeDb();
  await assert.rejects(
    runRekey({ store, db, secrets: { vaultOld: OLD_V } }, { mode: "execute", scope: "vault" }),
    /VAULT_KEY_NEW/,
  );
  const locked = fakeStore({
    "vault/A.enc": await encryptVaultValue("a", OLD_V),
    "rekey-backup/.lock.json": JSON.stringify({ at: Date.now() }),
  });
  await assert.rejects(
    runRekey({ store: locked.store, db, secrets }, { mode: "execute", scope: "vault" }),
    /already running/,
  );
});

test("rekey cursor batches and reports nextCursor", async () => {
  const seed: Record<string, string> = {};
  for (const n of ["A", "B", "C"]) seed[`vault/${n}.enc`] = await encryptVaultValue(n, OLD_V);
  const { store } = fakeStore(seed);
  const { db } = fakeDb();
  const first = await runRekey(
    { store, db, secrets },
    { mode: "dry-run", scope: "vault", limit: 2 },
  );
  assert.equal(first.scanned, 2);
  assert.equal(first.done, false);
  assert.equal(first.nextCursor, "vault/B.enc");
  const second = await runRekey(
    { store, db, secrets },
    { mode: "dry-run", scope: "vault", limit: 2, cursor: first.nextCursor },
  );
  assert.equal(second.scanned, 1);
  assert.equal(second.done, true);
});
