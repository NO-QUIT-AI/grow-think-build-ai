import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { userFromRequest } from "@/lib/auth-user.server";

/** One-time owner-only rekey endpoint (REKEY.md design). REKEY_TOKEN set na ho to disabled (404).
 * Response me sirf counts — plaintext/keys kabhi nahi. Kaam ho jaye to ye route delete karna hai. */
const hits = new Map<string, number[]>();

function rateLimited(userId: string) {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  recent.push(now);
  hits.set(userId, recent);
  return recent.length > 5;
}

async function tokenMatches(given: string, expected: string) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i]! ^ bv[i]!;
  return diff === 0;
}

export const Route = createFileRoute("/api/rekey")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expectedToken = process.env["REKEY_TOKEN"];
        if (!expectedToken) return new Response("Not found", { status: 404 });
        const user = await userFromRequest(request);
        if (!user) return new Response("Unauthorized", { status: 401 });
        if (rateLimited(user.id)) return new Response("Rate limited", { status: 429 });
        const sb = createClient(
          process.env["SUPABASE_URL"]!,
          process.env["SUPABASE_PUBLISHABLE_KEY"]!,
          {
            auth: { persistSession: false },
            global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
          },
        );
        const { data: owner } = await sb.rpc("is_owner", { _uid: user.id });
        // TEMPORARY (Imran approved 2026-12-17): owner Google account browser me
        // switch nahi ho raha, is liye sirf rekey ke liye noquitai1 session +
        // valid REKEY_TOKEN (neeche check hota hai) allowed hai. Owner panel /
        // points / backups par koi asar nahi. Rekey mukammal hote hi ye
        // allowance + ye route + /admin/rekey page delete karne hain.
        const temporaryRekeyAccount =
          (user.email ?? "").trim().toLowerCase() === "noquitai1@gmail.com";
        if (!owner && !temporaryRekeyAccount)
          return new Response("Owner only", { status: 403 });
        const body = (await request.json().catch(() => ({}))) as {
          token?: string;
          mode?: string;
          scope?: string;
          limit?: number;
          cursor?: string | null;
        };
        if (!body.token || !(await tokenMatches(body.token, expectedToken)))
          return new Response("Bad token", { status: 403 });
        const mode = body.mode === "execute" ? "execute" : "dry-run";
        const scope = body.scope === "vault" || body.scope === "backups" ? body.scope : "both";

        const { r2 } = await import("@/lib/r2.server");
        const { client, base } = r2();
        const store = {
          async get(key: string) {
            const res = await client.fetch(`${base}/${key}`);
            return res.ok ? await res.text() : null;
          },
          async put(key: string, value: string) {
            const res = await client.fetch(`${base}/${key}`, {
              method: "PUT",
              body: value,
              headers: { "content-type": "application/octet-stream" },
            });
            if (!res.ok) throw new Error(`R2 put failed (${res.status})`);
          },
          async delete(key: string) {
            await client.fetch(`${base}/${key}`, { method: "DELETE" });
          },
          async list(prefix: string) {
            const keys: string[] = [];
            let token = "";
            do {
              const url = `${base}?list-type=2&prefix=${encodeURIComponent(prefix)}${token ? `&continuation-token=${encodeURIComponent(token)}` : ""}`;
              const xml = await (await client.fetch(url)).text();
              keys.push(...[...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]!));
              token =
                xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] ?? "";
            } while (token);
            return keys;
          },
        };
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = {
          async listBackupSettings() {
            const { data, error } = await supabaseAdmin
              .from("security_backup_settings")
              .select("user_id,object_id");
            if (error) throw new Error("backup settings read failed");
            return data ?? [];
          },
          async casBackupObject(userId: string, oldId: string, newId: string) {
            const { data, error } = await supabaseAdmin
              .from("security_backup_settings")
              .update({ object_id: newId })
              .eq("user_id", userId)
              .eq("object_id", oldId)
              .select("user_id");
            return !error && (data?.length ?? 0) > 0;
          },
        };
        const { runRekey } = await import("@/lib/rekey.server");
        try {
          const report = await runRekey(
            {
              store,
              db,
              secrets: {
                vaultOld: process.env["VAULT_KEY"],
                vaultNew: process.env["VAULT_KEY_NEW"],
                backupOld: process.env["SECURITY_BACKUP_KEY"],
                backupNew: process.env["SECURITY_BACKUP_KEY_NEW"],
              },
            },
            { mode, scope, limit: body.limit, cursor: body.cursor ?? null },
          );
          console.log("[rekey]", JSON.stringify(report));
          return Response.json(report);
        } catch (e) {
          const message = e instanceof Error ? e.message : "rekey failed";
          return Response.json(
            { error: message },
            { status: message.includes("already running") ? 409 : 400 },
          );
        }
      },
    },
  },
});
