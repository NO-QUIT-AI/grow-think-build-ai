import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Database, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { getHeavyReadStatusFn, setHeavyReadSwitchFn } from "@/lib/heavy-read.functions";
import type { HeavyReadReason } from "@/lib/heavy-read";
import { setExternalReadHint } from "@/lib/use-heavy-read";

type Status = { owner: boolean; enabled: boolean; source: "external" | "cloud"; reason: HeavyReadReason };

const notes: Record<HeavyReadReason, string> = {
  active: "Your chats, messages and builds are now loaded from Supabase on this account.",
  "switch-off": "Everything is loaded from NO QUIT AI cloud.",
  "not-owner": "Only the app owner can use this switch.",
  "mirror-off": "Saving to Supabase is paused, so everything is loaded from NO QUIT AI cloud.",
  "pending-saves": "Some of your saves have not reached Supabase yet, so everything is loaded from NO QUIT AI cloud until they do.",
};

export function ExternalReadSwitch({ userId }: { userId: string }) {
  const getStatus = useServerFn(getHeavyReadStatusFn);
  const setSwitch = useServerFn(setHeavyReadSwitchFn);
  const [status, setStatus] = useState<Status | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getStatus().then((next) => {
      if (!active) return;
      setStatus(next);
      setExternalReadHint(userId, next.enabled);
    }).catch(() => { /* leave the switch hidden; reads stay on NO QUIT AI cloud */ });
    return () => { active = false; };
  }, [getStatus, userId]);

  async function change(enabled: boolean) {
    setSaving(true);
    // Turning off takes effect on this device before the server even answers.
    if (!enabled) setExternalReadHint(userId, false);
    try {
      const next = await setSwitch({ data: { enabled } });
      setStatus(next);
      setExternalReadHint(userId, next.enabled);
      toast.success(next.enabled ? "Supabase reads turned on" : "Back on NO QUIT AI cloud");
    } catch {
      toast.error("Could not change the setting");
    } finally {
      setSaving(false);
    }
  }

  if (!status?.owner) return null;
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold"><Database className="h-4 w-4 shrink-0 text-primary" /> Load my data from Supabase</h2>
          <p className="mt-1 text-xs text-muted-foreground">Owner test only. Off by default. Turning it off returns to NO QUIT AI cloud immediately.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {saving && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          <Switch checked={status.enabled} disabled={saving} onCheckedChange={change} aria-label="Load my data from Supabase" />
        </div>
      </div>
      <p className="mt-3 rounded-xl border border-border p-2 text-xs text-muted-foreground" data-testid="external-read-status">
        <span className="font-medium text-foreground">Now reading from: {status.source === "external" ? "Supabase" : "NO QUIT AI cloud"}.</span>{" "}
        {notes[status.reason]}
      </p>
    </section>
  );
}
