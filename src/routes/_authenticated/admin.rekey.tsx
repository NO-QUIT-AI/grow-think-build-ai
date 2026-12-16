import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

/** Temporary owner-only rekey page. Token paste karo, dry-run pehle, execute baad me.
 * Kaam ho jaye to ye page + /api/rekey route dono delete karne hain. */
export const Route = createFileRoute("/_authenticated/admin/rekey")({
  head: () => ({
    meta: [{ title: "Rekey — NO QUIT AI" }, { name: "robots", content: "noindex" }],
  }),
  component: RekeyPage,
});

function RekeyPage() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [confirmExecute, setConfirmExecute] = useState(false);

  async function run(mode: "dry-run" | "execute") {
    if (!token.trim() || busy) return;
    setBusy(true);
    setResult("");
    try {
      const { data: s } = await supabase.auth.getSession();
      const res = await fetch("/api/rekey", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${s.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ token: token.trim(), mode, scope: "both" }),
      });
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* plain text error */
      }
      setResult(`STATUS ${res.status}\n${pretty}`);
    } catch (e) {
      setResult(`ERROR ${e instanceof Error ? e.message : "request failed"}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: 24, display: "grid", gap: 16 }}>
      <h1 style={{ fontSize: 24, fontWeight: 700 }}>Rekey check</h1>
      <p>
        Bitwarden se REKEY_TOKEN copy karke yahan paste karo. Pehle <b>Dry-run</b> dabao — sirf
        ginti hogi, kuch badlega nahi.
      </p>
      <Input
        type="password"
        placeholder="REKEY_TOKEN paste karo"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        autoComplete="off"
      />
      <Button disabled={busy || !token.trim()} onClick={() => void run("dry-run")}>
        {busy ? <Loader2 className="animate-spin" /> : null} Dry-run (sirf ginti)
      </Button>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          checked={confirmExecute}
          onChange={(e) => setConfirmExecute(e.target.checked)}
        />
        Main samajhta hun ke Execute asal shift karega
      </label>
      <Button
        variant="destructive"
        disabled={busy || !token.trim() || !confirmExecute}
        onClick={() => void run("execute")}
      >
        Execute (asal shift)
      </Button>
      {result ? (
        <pre
          style={{
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            border: "1px solid #8884",
            borderRadius: 12,
            padding: 16,
            fontSize: 16,
          }}
        >
          {result}
        </pre>
      ) : null}
    </main>
  );
}
