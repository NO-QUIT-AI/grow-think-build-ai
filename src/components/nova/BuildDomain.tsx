import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Globe, Loader2, Pencil, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useHeavyMirror } from "@/lib/use-heavy-mirror";
import { useServerFn } from "@tanstack/react-start";
import { normalizeDomain } from "@/lib/build-domain";
import { checkBuildDomainFn } from "@/lib/build-domain.functions";
import {
  checkCustomDomainFn,
  removeCustomDomainFn,
  startCustomDomainFn,
  type CustomDomainState,
} from "@/lib/custom-domain.functions";

/**
 * True custom domain (user's own name stays in the address bar) via
 * Cloudflare for SaaS. OFF until the owner enables it end-to-end
 * (Cloudflare + migration + Worker); forwarding help below stays the
 * live path until then.
 */
const CUSTOM_DOMAINS_UI_ENABLED =
  (import.meta.env as Record<string, string | undefined>)["VITE_CUSTOM_DOMAINS_ENABLED"] === "true";

/**
 * Flip to true once *.noquitai.com wildcard DNS + hosting actually serves
 * subdomains. Until then, shared links use the path URL so they never 404.
 */
export const SUBDOMAINS_LIVE = false;

export function liveUrls(sub: string) {
  const pretty = `https://${sub}.noquitai.com`;
  const working = `https://noquitai.com/s/${sub}`;
  return { pretty, working, share: SUBDOMAINS_LIVE ? pretty : working };
}

export async function checkSubdomainAvailability(sub: string): Promise<boolean> {
  const { data } = await supabase.rpc("check_subdomain_availability", { _subdomain: sub });
  return data === true;
}

export function BuildDomain({
  buildId,
  subdomain,
  edits,
  onChange,
}: {
  buildId: string;
  subdomain: string | null;
  edits: number;
  onChange: (sub: string, edits: number) => void;
}) {
  const mirrorHeavy = useHeavyMirror();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [avail, setAvail] = useState<null | boolean | "checking">(null);

  useEffect(() => {
    if (!editing) return;
    const v = value.trim().toLowerCase();
    if (v.length < 3) { setAvail(null); return; }
    setAvail("checking");
    const t = setTimeout(() => void checkSubdomainAvailability(v).then(setAvail), 350);
    return () => clearTimeout(t);
  }, [value, editing]);

  async function publish() {
    setBusy(true);
    const { data, error } = await supabase.rpc("publish_build", { _build_id: buildId });
    setBusy(false);
    if (error || !data) { toast.error("Couldn't publish"); return; }
    mirrorHeavy({ table: "memories", operation: "upsert", ids: [buildId] });
    onChange(data, edits);
    const link = liveUrls(data).share;
    toast.success("App is live 🎉", {
      description: link,
      action: { label: "Copy", onClick: () => void navigator.clipboard.writeText(link) },
    });
  }

  async function rename() {
    setBusy(true);
    const { data, error } = await supabase.rpc("rename_build_subdomain", { _build_id: buildId, _subdomain: value.trim().toLowerCase() });
    setBusy(false);
    if (error || !data) { toast.error(error?.message ?? "Rename failed"); return; }
    mirrorHeavy({ table: "memories", operation: "upsert", ids: [buildId] });
    onChange(data, edits + 1);
    setEditing(false);
    toast.success("Subdomain updated");
  }

  if (!subdomain) {
    return (
      <Button size="sm" className="h-7 gap-1 text-xs" disabled={busy} onClick={() => void publish()}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />} Publish App
      </Button>
    );
  }

  const urls = liveUrls(subdomain);
  return (
    <div className="mt-3 w-full rounded-xl border border-primary/30 bg-primary/5 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Globe className="h-4 w-4 text-primary" />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-primary">{urls.share}</span>
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => { void navigator.clipboard.writeText(urls.share); toast.success("Link copied"); }}>
          <Copy className="h-3.5 w-3.5" /> Copy
        </Button>
        <Button variant="secondary" size="sm" className="h-7 gap-1 text-xs" onClick={() => window.open(urls.working, "_blank", "noopener")}>
          <ExternalLink className="h-3.5 w-3.5" /> Visit
        </Button>
        {edits < 1 && !editing && (
          <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => { setValue(subdomain); setEditing(true); }}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        )}
      </div>
      {editing && (
        <div className="mt-2 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center rounded-lg border border-border bg-background px-2">
            <input
              value={value}
              onChange={(e) => setValue(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
              maxLength={40}
              className="min-w-0 flex-1 bg-transparent py-1.5 font-mono text-xs outline-none"
              aria-label="Subdomain"
            />
            <span className="text-xs text-muted-foreground">.noquitai.com</span>
            <span className="ml-2 w-4">
              {avail === "checking" && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
              {avail === true && <Check className="h-4 w-4 text-primary" />}
              {avail === false && <X className="h-4 w-4 text-destructive" />}
            </span>
          </div>
          <Button size="sm" className="h-7 text-xs" disabled={busy || avail !== true} onClick={() => void rename()}>Save</Button>
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      )}
      {editing && <p className="mt-1 text-[10px] text-muted-foreground">Can only be changed once.</p>}
      <p className="mt-2 text-[10px] text-muted-foreground">✅ Public — anyone with the link can view it.</p>
      {CUSTOM_DOMAINS_UI_ENABLED && <TrueCustomDomain buildId={buildId} />}
      <CustomDomainHelp target={urls.working} buildId={buildId} />
    </div>
  );
}

type CheckState = null | "checking" | "connected" | "not_pointing" | "unreachable" | "not_published" | "no_domain";
const CHECK_TEXT: Record<Exclude<CheckState, null | "checking">, string> = {
  connected: "Connected. Your domain opens this website.",
  not_pointing: "Not set yet. Your domain opens, but it does not forward to this website. Check step 3 and try again.",
  unreachable: "Your domain could not be reached. New settings can take up to 24 hours; check again later.",
  not_published: "Publish this website first, then check again.",
  no_domain: "Save your domain first.",
};

function CustomDomainHelp({ target, buildId }: { target: string; buildId: string }) {
  const mirrorHeavy = useHeavyMirror();
  const check = useServerFn(checkBuildDomainFn);
  const [open, setOpen] = useState<null | "buy" | "own">(null);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<CheckState>(null);
  const clean = normalizeDomain(name);
  const q = encodeURIComponent(clean ?? name.trim().toLowerCase());
  const shops = [
    { label: "Namecheap", url: `https://www.namecheap.com/domains/registration/results/?domain=${q}` },
    { label: "Porkbun", url: `https://porkbun.com/checkout/search?q=${q}` },
    { label: "GoDaddy", url: `https://www.godaddy.com/domainsearch/find?domainToCheck=${q}` },
  ];

  useEffect(() => {
    let live = true;
    void supabase.from("memories").select("custom_domain").eq("id", buildId).maybeSingle().then(({ data }) => {
      if (!live || !data?.custom_domain) return;
      setSaved(data.custom_domain); setName(data.custom_domain); setOpen("own");
    });
    return () => { live = false; };
  }, [buildId]);

  async function save() {
    if (!clean) { toast.error("Enter a domain like myshop.com"); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("set_build_custom_domain", { _build_id: buildId, _domain: clean });
    setBusy(false);
    if (error) { toast.error("That domain could not be saved"); return; }
    mirrorHeavy({ table: "memories", operation: "upsert", ids: [buildId] });
    setSaved(data ?? clean); setState(null);
    toast.success("Domain saved");
  }
  async function runCheck() {
    setState("checking");
    try { setState((await check({ data: { buildId } })).status); }
    catch { setState("unreachable"); }
  }

  return (
    <div className="mt-3 border-t border-primary/20 pt-2">
      <div className="flex flex-wrap gap-2">
        <Button variant={open === "own" ? "default" : "outline"} size="sm" className="h-7 text-xs" onClick={() => setOpen(open === "own" ? null : "own")}>Use my own domain</Button>
        <Button variant={open === "buy" ? "default" : "outline"} size="sm" className="h-7 text-xs" onClick={() => setOpen(open === "buy" ? null : "buy")}>Buy a domain</Button>
      </div>
      {open && (
        <div className="mt-2 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="myshop.com"
            aria-label="Domain name"
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 font-mono text-xs outline-hidden"
          />
          {open === "own" && <Button size="sm" className="h-8 shrink-0 text-xs" disabled={busy || !clean || clean === saved} onClick={() => void save()}>{clean && clean === saved ? "Saved" : "Save"}</Button>}
        </div>
      )}
      {open === "buy" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {shops.map((s) => (
            <Button key={s.label} variant="secondary" size="sm" className="h-7 gap-1 text-xs" disabled={q.length < 3} onClick={() => window.open(s.url, "_blank", "noopener")}>
              <ExternalLink className="h-3.5 w-3.5" /> {s.label}
            </Button>
          ))}
          <p className="w-full text-[10px] text-muted-foreground">After buying, connect it here with "Use my own domain".</p>
        </div>
      )}
      {open === "own" && (
        <>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] text-muted-foreground">
            <li>Type your domain above and press Save.</li>
            <li>Sign in where you bought the domain (Namecheap, GoDaddy, etc.) and open its <b className="text-foreground">Domain / URL Forwarding</b> (Redirect) settings.</li>
            <li>
              Forward the domain to this link:{" "}
              <button type="button" className="font-mono text-primary underline" onClick={() => { void navigator.clipboard.writeText(target); toast.success("Link copied"); }}>{target}</button>
            </li>
            <li>Choose "Permanent (301)" and save. It can take 10 minutes to 24 hours.</li>
            <li>Press Check below to see whether it is working.</li>
          </ol>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" className="h-7 gap-1 text-xs" disabled={!saved || state === "checking"} onClick={() => void runCheck()}>
              {state === "checking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Check my domain
            </Button>
            {state && state !== "checking" && (
              <p role="status" data-testid="domain-check-result" className={`min-w-0 flex-1 text-[11px] ${state === "connected" ? "text-primary" : "text-muted-foreground"}`}>{CHECK_TEXT[state]}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const TRUE_DOMAIN_TEXT: Record<string, string> = {
  pending: "Waiting for your DNS settings. Add the records below where you bought the domain, then press Check. It can take 10 minutes to 24 hours.",
  active: "Connected. Your website now opens on your own domain with HTTPS.",
  failed: "This domain could not be connected. Remove it and try again, or check the records below.",
  disabled: "This domain is switched off.",
  domain_taken: "That domain is already connected to another website.",
  free_limit_reached: "Free custom domains are full right now. Please try later.",
  invalid_domain: "Enter a domain like myshop.com",
  not_published: "Publish this website first, then connect your domain.",
  not_enabled: "Custom domains are not switched on yet.",
};

function TrueCustomDomain({ buildId }: { buildId: string }) {
  const start = useServerFn(startCustomDomainFn);
  const check = useServerFn(checkCustomDomainFn);
  const remove = useServerFn(removeCustomDomainFn);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<CustomDomainState | null>(null);

  async function run(fn: () => Promise<CustomDomainState>) {
    setBusy(true);
    try { setState(await fn()); }
    catch { toast.error("Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  const connected = state && "hostname" in state ? state : null;
  return (
    <div className="mt-3 border-t border-primary/20 pt-2">
      <p className="text-[11px] font-medium text-foreground">Your own domain (your name stays on top)</p>
      <div className="mt-2 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="myshop.com"
          aria-label="Your domain"
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 font-mono text-xs outline-hidden"
        />
        <Button size="sm" className="h-8 shrink-0 text-xs" disabled={busy || name.trim().length < 4}
          onClick={() => void run(() => start({ data: { buildId, domain: name } }))}>
          Connect
        </Button>
      </div>
      {state && state.status !== "none" && (
        <p role="status" className="mt-2 text-[11px] text-muted-foreground">
          {connected ? <span className="font-mono text-foreground">{connected.hostname}</span> : null}{" "}
          {TRUE_DOMAIN_TEXT[state.status] ?? ""}
        </p>
      )}
      {connected && connected.records.length > 0 && (
        <div className="mt-2 space-y-1">
          {connected.records.map((r) => (
            <button key={`${r.type}-${r.name}-${r.purpose}`} type="button"
              className="block w-full rounded-lg bg-background px-2 py-1.5 text-left font-mono text-[10px] text-muted-foreground"
              onClick={() => { void navigator.clipboard.writeText(`${r.type} ${r.name} ${r.value}`); toast.success("Record copied"); }}>
              {r.type} · {r.name} → {r.value}
            </button>
          ))}
          <p className="text-[10px] text-muted-foreground">
            Add these where you bought the domain. Also forward myshop.com (without www) to www.myshop.com there.
            Tap a record to copy it.
          </p>
        </div>
      )}
      {connected && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="secondary" className="h-7 text-xs" disabled={busy}
            onClick={() => void run(() => check({ data: { buildId } }))}>Check</Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy}
            onClick={() => void run(() => remove({ data: { buildId } }))}>Remove domain</Button>
        </div>
      )}
    </div>
  );
}
