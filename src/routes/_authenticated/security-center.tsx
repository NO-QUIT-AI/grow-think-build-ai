import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ShieldCheck, LockKeyhole, CloudUpload, Download, Link2, Settings, RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { deviceSafetyScore, linkWarnings, type SafetyAnswer } from "@/lib/security-safety";
import { hasNativeSafety, nativeSecurity } from "@/lib/native-security";
import { getSecurityBackup, setSecurityBackup, runSecurityBackup, downloadSecurityBackup } from "@/lib/security-backup.functions";

export const Route = createFileRoute("/_authenticated/security-center")({
  head: () => ({ meta: [
    { title: "Security Center — NO QUIT AI" },
    { name: "description", content: "Review device safety, check suspicious links and back up saved NO QUIT AI chats, builds and domain settings." },
    { property: "og:title", content: "Security Center — NO QUIT AI" },
    { property: "og:description", content: "Simple Urdu and English safety guidance and encrypted backups for your saved work." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: SecurityCenter,
});

function SecurityCenter() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const statusFn = useServerFn(getSecurityBackup);
  const settingFn = useServerFn(setSecurityBackup);
  const backupFn = useServerFn(runSecurityBackup);
  const downloadFn = useServerFn(downloadSecurityBackup);
  const status = useQuery({ queryKey: ["security-backup", user?.id], queryFn: () => statusFn(), enabled: !!user });
  const [lock, setLock] = useState<SafetyAnswer>(null);
  const [reviewed, setReviewed] = useState<SafetyAnswer>(null);
  const [native, setNative] = useState(false);
  const [nativeNotice, setNativeNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [url, setUrl] = useState("");
  const [warnings, setWarnings] = useState<string[] | null>(null);
  const score = deviceSafetyScore(lock, reviewed, !!status.data?.last_backup_at);

  async function checkDevice() {
    setNative(hasNativeSafety());
    if (!hasNativeSafety()) return;
    try {
      const result = await nativeSecurity.check();
      setLock(result.screenLock);
      setNativeNotice(`Enabled accessibility services: ${result.accessibilityServices}. NO QUIT AI overlay: ${result.overlay ? "ON" : "OFF"}; install unknown apps: ${result.unknownSources ? "ON" : "OFF"}. Accessibility can be useful — keep only trusted services.`);
    } catch { setNativeNotice("Phone check unavailable — review manually below."); }
  }
  useEffect(() => { void checkDevice(); }, []);

  async function action(task: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try { await task(); await queryClient.invalidateQueries({ queryKey: ["security-backup", user?.id] }); setNotice(success); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't complete that, please try again."); }
    finally { setBusy(false); }
  }
  async function settings(section: "security" | "permissions" | "apps") {
    if (native) { try { await nativeSecurity.openSettings({ section }); } catch { setError("Open Phone Settings manually."); } }
    else setNotice(section === "security" ? "Phone Settings → Security → Screen lock → set a PIN/password." : section === "apps" ? "Phone Settings → Apps → choose the risky app → Uninstall. Save important data first." : "Phone Settings → Apps → Special app access; review Accessibility, Display over other apps and Install unknown apps.");
  }
  const answers = (value: SafetyAnswer, update: (v: SafetyAnswer) => void, disabled = false) => <div className="mt-3 flex gap-2"><Button size="sm" disabled={disabled} variant={value === true ? "default" : "outline"} onClick={() => update(true)}>Yes</Button><Button size="sm" disabled={disabled} variant={value === false ? "default" : "outline"} onClick={() => update(false)}>No</Button><Button size="sm" disabled={disabled} variant={value === null ? "secondary" : "ghost"} onClick={() => update(null)}>Not sure</Button></div>;

  return <main className="mx-auto w-full max-w-4xl px-4 py-6 text-foreground">
    <header className="flex items-center gap-3 border-b border-border pb-5"><Button asChild size="icon" variant="ghost"><Link to="/" aria-label="Back to home"><ArrowLeft className="h-5 w-5" /></Link></Button><ShieldCheck className="h-8 w-8 text-primary" /><div><h1 className="font-display text-2xl font-bold">Security Center</h1><p className="text-sm text-muted-foreground">Protect your phone and saved work</p></div></header>
    <section className="flex flex-wrap items-center gap-6 border-b border-border py-6">
      <div className="flex h-32 w-32 shrink-0 flex-col items-center justify-center rounded-full border-4 border-primary" aria-label={`Device Safety Score ${score} out of 100`}><strong className="text-4xl text-primary">{score}</strong><span className="text-sm text-muted-foreground">/ 100</span></div>
      <div className="max-w-xl"><h2 className="text-xl font-semibold">Device Safety Score</h2><p className="mt-2 text-sm text-muted-foreground">Checklist estimate, not a virus scan. Screen lock 40 + permission review 40 + successful backup 20 points. Unknown checks get no points.</p><p className="mt-2 text-sm text-accent">We don't remove viruses or hacks, and this score doesn't guarantee safety.</p></div>
    </section>
    <div className="grid gap-x-8 md:grid-cols-2">
      <section className="border-b border-border py-6"><h2 className="flex items-center gap-2 text-lg font-semibold"><LockKeyhole className="h-5 w-5 text-primary" />Screen lock</h2><p className="mt-2 text-sm text-muted-foreground">{native ? `Phone check: ${lock === true ? "Screen lock ON" : lock === false ? "Screen lock OFF" : "Not checked"}` : "The browser can't see your phone lock. Is a PIN, password or pattern ON? (Self-reported)"}</p>{answers(lock, setLock, native)}{lock === false && <p className="mt-3 text-sm text-accent">Lock OFF — enable a PIN/password.</p>}<Button className="mt-4" size="sm" variant="outline" onClick={() => void settings("security")}><Settings className="h-4 w-4" />Lock settings / Guide</Button></section>
      <section className="border-b border-border py-6"><h2 className="flex items-center gap-2 text-lg font-semibold"><TriangleAlert className="h-5 w-5 text-accent" />Risky permissions</h2><p className="mt-2 text-sm text-muted-foreground">{nativeNotice || "The browser and older Android app can't scan other apps' permissions."}</p><p className="mt-2 text-sm">Review accessibility, screen overlay, unknown app installs and mic/camera access. Give access only to trusted apps.</p><p className="mt-3 text-sm font-medium">Reviewed, and untrusted access is OFF?</p>{answers(reviewed, setReviewed)}<div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void settings("permissions")}><Settings className="h-4 w-4" />Permissions guide</Button><Button size="sm" variant="ghost" onClick={() => void settings("apps")}>Risky app delete guide</Button>{native && <Button size="sm" variant="ghost" onClick={() => void checkDevice()}><RefreshCw className="h-4 w-4" />Recheck</Button>}</div></section>
    </div>
    <section className="border-b border-border py-6"><h2 className="flex items-center gap-2 text-xl font-semibold"><CloudUpload className="h-5 w-5 text-primary" />Encrypted cloud backup</h2><p className="mt-2 text-sm text-muted-foreground">Saved chats (including Scott/Scout and friend chats), build code, memories and domain settings are saved with AES-256-GCM encryption. The key stays private on the server; this is not end-to-end encryption. Uploaded files/media, passwords, API keys and unsynced local chats are not included.</p>
      {!user ? <div className="mt-4"><Button asChild disabled={loading}><Link to="/auth">Sign in</Link></Button></div> : <>
        <div className="mt-5 flex items-center justify-between gap-3"><div><label htmlFor="auto-security-backup" className="font-medium">Auto Backup</label><p className="text-sm text-muted-foreground">Every 24 hours while the app is open and online; not when closed.</p></div><Switch id="auto-security-backup" checked={status.data?.auto_enabled ?? false} disabled={busy || status.isPending || status.isError} onCheckedChange={enabled => void action(async () => { await settingFn({ data: { enabled } }); if (enabled) await backupFn({ data: { automatic: true } }); }, enabled ? "Auto Backup ON — encrypted copy updated." : "Auto Backup OFF.")} /></div>
        <p className="mt-4 text-sm">Last successful backup: {status.data?.last_backup_at ? new Date(status.data.last_backup_at).toLocaleString() : "None yet"} {status.data?.last_backup_at && ` • ${status.data.row_count} records`}</p>
        <div className="mt-4 flex flex-wrap gap-3"><Button disabled={busy || status.isPending} onClick={() => void action(() => backupFn({ data: { automatic: false } }), "Backup saved — encrypted cloud copy is ready.")}><CloudUpload className="h-4 w-4" />{busy ? "Please wait…" : "Backup Now"}</Button><Button variant="outline" disabled={busy || !status.data?.last_backup_at} onClick={() => void action(async () => { const { text } = await downloadFn(); const object = URL.createObjectURL(new Blob([text], { type: "application/json" })); const a = document.createElement("a"); a.href = object; a.download = "NO-QUIT-AI-backup.json"; a.click(); setTimeout(() => URL.revokeObjectURL(object), 1000); }, "Download ready — this file is decrypted, keep it somewhere private.")}><Download className="h-4 w-4" />Download copy</Button></div><p className="mt-3 text-xs text-muted-foreground">The latest successful snapshot is kept; it never overwrites live data. Keep the downloaded JSON private.</p>
      </>}
    </section>
    {(error || status.isError) && <p role="alert" className="mt-4 break-words text-sm text-destructive">{error || "Couldn't load backup status. Refresh the page."}</p>}
    {notice && <p role="status" className="mt-4 break-words text-sm text-primary">{notice}</p>}
    <section className="py-6"><h2 className="flex items-center gap-2 text-xl font-semibold"><Link2 className="h-5 w-5 text-primary" />Check a link</h2><p className="mt-2 text-sm text-muted-foreground">Address-only checks: insecure, shortened and look-alike links. No live malware database; no link is ever declared 100% safe.</p><form className="mt-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setWarnings(linkWarnings(url)); }}><Input aria-label="Link to check" type="text" value={url} onChange={e => { setUrl(e.target.value); setWarnings(null); }} placeholder="https://example.com" className="min-w-0 flex-1" /><Button type="submit">Check link</Button></form>{warnings && <div role="status" className="mt-4 rounded-lg border border-border p-4 text-sm">{warnings.length ? <ul className="list-inside list-disc text-accent">{warnings.map(w => <li key={w}>{w}</li>)}</ul> : <p>No obvious address warning — still verify the sender and website; safety isn't guaranteed.</p>}<p className="mt-2 text-muted-foreground">Never share OTPs/passwords; if in doubt, don't open the link.</p></div>}</section>
  </main>;
}