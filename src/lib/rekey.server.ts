import { decryptVaultValue, encryptVaultValue, vaultKeyVersion } from "./vault-crypto";
import { backupEnvelopeVersion, decryptBackup, encryptBackup } from "./security-crypto";

/** One-time rekey engine (design: ~/workspace/noquit-migration/REKEY.md).
 * Plaintext sirf memory me rehta hai; report me sirf counts jaate hain, kabhi content/keys nahi. */

export interface RekeyStore {
  get(key: string): Promise<string | null>;
  put(key: string, body: string): Promise<void>;
  delete(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
}
export interface RekeyDb {
  listBackupSettings(): Promise<{ user_id: string; object_id: string | null }[]>;
  /** Sirf tab update karo jab pointer abhi bhi oldId ho (CAS). */
  casBackupObject(userId: string, oldId: string, newId: string): Promise<boolean>;
}
export interface RekeySecrets {
  vaultOld?: string | undefined;
  vaultNew?: string | undefined;
  backupOld?: string | undefined;
  backupNew?: string | undefined;
}
export type RekeyScope = "vault" | "backups" | "both";
export interface RekeyReport {
  mode: "dry-run" | "execute";
  scope: RekeyScope;
  configured: { vaultNew: boolean; backupNew: boolean };
  scanned: number;
  alreadyV2: number;
  oldReadable: number;
  unreadable: number;
  rekeyed: number;
  conflicts: number;
  failed: number;
  nextCursor: string | null;
  done: boolean;
}

const LOCK_KEY = "rekey-backup/.lock.json";
const LOCK_TTL_MS = 10 * 60 * 1000;

async function sha256Hex(text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type WorkItem = {
  kind: "vault" | "backup";
  key: string;
  userId?: string;
  objectId?: string;
  referenced?: boolean;
};

async function collectWork(store: RekeyStore, db: RekeyDb, scope: RekeyScope): Promise<WorkItem[]> {
  const items: WorkItem[] = [];
  if (scope !== "backups") {
    for (const key of (await store.list("vault/")).filter((k) => k.endsWith(".enc")).sort())
      items.push({ kind: "vault", key });
  }
  if (scope !== "vault") {
    const settings = await db.listBackupSettings();
    const referenced = new Map(
      settings.filter((s) => s.object_id).map((s) => [s.user_id, s.object_id!]),
    );
    for (const key of (await store.list("security-backups/"))
      .filter((k) => k.endsWith(".enc"))
      .sort()) {
      const m = key.match(/^security-backups\/([^/]+)\/([^/]+)\.enc$/);
      if (!m) continue;
      const userId = m[1]!;
      const objectId = m[2]!;
      items.push({
        kind: "backup",
        key,
        userId,
        objectId,
        referenced: referenced.get(userId) === objectId,
      });
    }
  }
  return items.sort((a, b) => a.key.localeCompare(b.key));
}

type Classified = { cls: "v2" | "old" | "unreadable"; plaintext?: string };

async function classify(item: WorkItem, body: string, secrets: RekeySecrets): Promise<Classified> {
  const marker = item.kind === "vault" ? vaultKeyVersion(body) : backupEnvelopeVersion(body);
  const next = item.kind === "vault" ? secrets.vaultNew : secrets.backupNew;
  const old = item.kind === "vault" ? secrets.vaultOld : secrets.backupOld;
  const trySecret = async (secret?: string) => {
    if (!secret) return null;
    try {
      return item.kind === "vault"
        ? (await decryptVaultValue(body, [secret])).value
        : await decryptBackup(body, secret, item.userId!);
    } catch {
      return null;
    }
  };
  const fromNew = await trySecret(next);
  if (fromNew !== null) return { cls: "v2", plaintext: fromNew };
  const fromOld = await trySecret(old);
  if (fromOld !== null) return { cls: "old", plaintext: fromOld };
  // Marker v2 hai lekin nayi key configured nahi: classification ke liye v2 gino.
  if (marker >= 2 && !next) return { cls: "v2" };
  return { cls: "unreadable" };
}

export async function runRekey(
  deps: { store: RekeyStore; db: RekeyDb; secrets: RekeySecrets; now?: () => number },
  opts: {
    mode: "dry-run" | "execute";
    scope: RekeyScope;
    limit?: number | undefined;
    cursor?: string | null | undefined;
  },
): Promise<RekeyReport> {
  const { store, db, secrets } = deps;
  const now = deps.now ?? Date.now;
  const limit = Math.min(Math.max(opts.limit ?? 10, 1), 50);
  if (opts.mode === "execute") {
    if (opts.scope !== "backups" && !secrets.vaultNew)
      throw new Error("VAULT_KEY_NEW not configured");
    if (opts.scope !== "vault" && !secrets.backupNew)
      throw new Error("SECURITY_BACKUP_KEY_NEW not configured");
    const lockBody = await store.get(LOCK_KEY);
    if (lockBody) {
      try {
        const at = Number(JSON.parse(lockBody).at) || 0;
        if (now() - at < LOCK_TTL_MS) throw new Error("Rekey already running");
      } catch (e) {
        if (e instanceof Error && e.message === "Rekey already running") throw e;
      }
    }
    await store.put(LOCK_KEY, JSON.stringify({ at: now() }));
  }
  const report: RekeyReport = {
    mode: opts.mode,
    scope: opts.scope,
    configured: { vaultNew: !!secrets.vaultNew, backupNew: !!secrets.backupNew },
    scanned: 0,
    alreadyV2: 0,
    oldReadable: 0,
    unreadable: 0,
    rekeyed: 0,
    conflicts: 0,
    failed: 0,
    nextCursor: null,
    done: true,
  };
  try {
    const all = await collectWork(store, db, opts.scope);
    const start = opts.cursor ? all.findIndex((i) => i.key > opts.cursor!) : 0;
    const batch = start < 0 ? [] : all.slice(start, start + limit);
    report.done = start < 0 || start + batch.length >= all.length;
    report.nextCursor = report.done || !batch.length ? null : batch[batch.length - 1]!.key;
    for (const item of batch) {
      report.scanned++;
      try {
        const body = await store.get(item.key);
        if (body === null) {
          report.unreadable++;
          continue;
        }
        const { cls, plaintext } = await classify(item, body, secrets);
        if (cls === "v2") report.alreadyV2++;
        else if (cls === "old") report.oldReadable++;
        else report.unreadable++;
        if (opts.mode !== "execute" || cls !== "old" || plaintext === undefined) continue;

        // Backup-first: asal ciphertext ki write-once copy (pehli copy jeetti hai).
        const backupKey = `rekey-backup/${item.key}`;
        if ((await store.get(backupKey)) === null) await store.put(backupKey, body);

        const newBody =
          item.kind === "vault"
            ? await encryptVaultValue(plaintext, secrets.vaultNew!, 2)
            : await encryptBackup(plaintext, secrets.backupNew!, item.userId!, 2);
        // Round-trip verify: nayi ciphertext nayi key se khul kar wohi plaintext de.
        const check = await classify(item, newBody, secrets);
        if (
          check.cls !== "v2" ||
          check.plaintext === undefined ||
          (await sha256Hex(check.plaintext)) !== (await sha256Hex(plaintext))
        )
          throw new Error("round-trip verify failed");

        if (item.kind === "backup" && item.referenced) {
          const newId = crypto.randomUUID();
          const newKey = `security-backups/${item.userId}/${newId}.enc`;
          await store.put(newKey, newBody);
          const swapped = await db.casBackupObject(item.userId!, item.objectId!, newId);
          if (!swapped) {
            await store.delete(newKey).catch(() => {});
            report.conflicts++;
            continue;
          }
          await store.delete(item.key).catch(() => {});
        } else {
          await store.put(item.key, newBody);
        }
        report.rekeyed++;
      } catch {
        report.failed++;
      }
    }
    return report;
  } finally {
    if (opts.mode === "execute") await store.delete(LOCK_KEY).catch(() => {});
  }
}
