/** Pure vault crypto (no env/R2) so dual-read rekey logic is unit-testable.
 * Format: JSON {iv, ct, at, keyVersion?} — keyVersion 2 = encrypted with VAULT_KEY_NEW.
 * Pre-rekey objects have no marker. AES-GCM auth makes trial decryption safe. */
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (u: Uint8Array) => {
  let s = "";
  for (const byte of u) s += String.fromCharCode(byte);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function aesKey(raw: string) {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(raw));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptVaultValue(
  value: string,
  secret: string,
  keyVersion?: 2,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(value)),
  );
  return JSON.stringify({
    iv: b64(iv),
    ct: b64(ct),
    at: new Date().toISOString(),
    ...(keyVersion ? { keyVersion } : {}),
  });
}

export type VaultDecryptResult = { value: string; keyIndex: number; keyVersion: number };

/** Try each secret in order (caller passes [new, old]); marker is advisory only. */
export async function decryptVaultValue(
  body: string,
  secrets: string[],
): Promise<VaultDecryptResult> {
  const data = JSON.parse(body) as { iv: string; ct: string; keyVersion?: number };
  let lastError: unknown;
  for (let i = 0; i < secrets.length; i++) {
    try {
      const pt = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: unb64(data.iv) },
        await aesKey(secrets[i]!),
        unb64(data.ct),
      );
      return { value: dec.decode(pt), keyIndex: i, keyVersion: data.keyVersion ?? 1 };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Vault decrypt failed");
}

export function vaultKeyVersion(body: string): number {
  try {
    return (JSON.parse(body) as { keyVersion?: number }).keyVersion ?? 1;
  } catch {
    return 0;
  }
}
