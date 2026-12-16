import { r2 } from "@/lib/r2.server";
import { decryptVaultValue, encryptVaultValue } from "@/lib/vault-crypto";

/** Owner ka secret vault: AES-GCM encrypted values in R2 vault/. Values kabhi chat/UI me wapas nahi jaate.
 * Rekey transition: VAULT_KEY_NEW set ho to nayi writes usi se (keyVersion 2),
 * reads pehle nayi phir purani VAULT_KEY try karti hain. NEW na ho to behavior pehle jaisa. */
export function safeSecretName(name: string) {
  const n = name
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "_")
    .slice(0, 64);
  if (!/^[A-Z_][A-Z0-9_]*$/.test(n)) throw new Error("Invalid secret name");
  return n;
}

/** [new, old] order me maujood secrets; khaali list matlab koi key configured nahi. */
export function vaultSecrets(): { secrets: string[]; hasNew: boolean } {
  const next = process.env["VAULT_KEY_NEW"];
  const old = process.env["VAULT_KEY"];
  return { secrets: [next, old].filter((s): s is string => !!s), hasNew: !!next };
}

export async function vaultSet(name: string, value: string) {
  const { secrets, hasNew } = vaultSecrets();
  if (!secrets.length) throw new Error("VAULT_KEY missing");
  const body = await encryptVaultValue(value, secrets[0]!, hasNew ? 2 : undefined);
  const { client, base } = r2();
  const res = await client.fetch(`${base}/vault/${safeSecretName(name)}.enc`, {
    method: "PUT",
    body,
    headers: { "content-type": "application/json" },
  });
  if (!res.ok) throw new Error(`Vault save failed (${res.status})`);
}

export async function vaultGet(name: string): Promise<string | null> {
  const n = safeSecretName(name);
  const { client, base } = r2();
  const res = await client.fetch(`${base}/vault/${n}.enc`);
  if (res.ok) {
    const { secrets } = vaultSecrets();
    if (!secrets.length) throw new Error("VAULT_KEY missing");
    // Dual-read: nayi key fail ho to purani try; dono fail hon to pehle ki tarah throw.
    const { value } = await decryptVaultValue(await res.text(), secrets);
    return value;
  }
  return process.env[n] ?? null;
}

export async function vaultList(): Promise<string[]> {
  const { client, base } = r2();
  const res = await client.fetch(`${base}?list-type=2&prefix=vault/`);
  const xml = await res.text();
  return [...xml.matchAll(/<Key>vault\/([^<]+)\.enc<\/Key>/g)].map((m) => m[1]!);
}
