import { useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BadgeDollarSign, CheckCircle2, ExternalLink, Loader2, XCircle } from "lucide-react";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { isAdsActive, useAdsConfig } from "@/lib/adsense";
import { OWNER_EMAIL, estimateEarnings, fetchAdStats, type AdStats } from "@/lib/ads-stats";

export const Route = createFileRoute("/_authenticated/admin/ads")({
  head: () => ({
    meta: [
      { title: "Ad Earnings — NO QUIT AI" },
      {
        name: "description",
        content:
          "NO QUIT AI ad earnings dashboard: ad views, estimated revenue and AdSense payout setup checklist.",
      },
      { property: "og:title", content: "Ad Earnings — NO QUIT AI" },
      {
        property: "og:description",
        content: "Track ad views and AdSense payout setup for NO QUIT AI.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminAdsPage,
});

const RPM_KEY = "noquit_ad_rpm";

function AdminAdsPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();


  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </main>
    );
  }

  const email = (user.email ?? "").toLowerCase();
  if (OWNER_EMAIL && email !== OWNER_EMAIL) {
    return (
      <CommunityShell userId={user.id} title="Ad Earnings" subtitle="Sirf owner ke liye">
        <section className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
          This page is only for the app owner.
        </section>
      </CommunityShell>
    );
  }

  return <AdsDashboard userId={user.id} />;
}

function AdsDashboard({ userId }: { userId: string }) {
  const ads = useAdsConfig();
  const [stats, setStats] = useState<AdStats | null>(null);
  const [rpm, setRpm] = useState(1);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(RPM_KEY) : null;
    if (saved) setRpm(Number(saved) || 1);
  }, []);

  const load = useCallback(async () => {
    setStats(await fetchAdStats());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function updateRpm(value: number) {
    setRpm(value);
    if (typeof window !== "undefined") window.localStorage.setItem(RPM_KEY, String(value));
  }

  const cards = [
    { label: "Aaj ke ad views", value: stats?.today ?? 0 },
    { label: "Pichle 7 din", value: stats?.last7 ?? 0 },
    { label: "Pichle 30 din", value: stats?.last30 ?? 0 },
    { label: "Total views", value: stats?.total ?? 0 },
  ];

  const checks = [
    {
      ok: isAdsActive(ads),
      label: "Publisher ID (ADSENSE_PUBLISHER_ID) is set",
    },
    { ok: ads.slots.feed.length > 0, label: "Feed ad unit ID is set" },
    { ok: ads.slots.footer.length > 0, label: "Footer ad unit ID is set" },
    { ok: isAdsActive(ads) && ads.slots.feed.length > 0, label: "Real ads are running on the live site" },
  ];

  return (
    <CommunityShell userId={userId} title="Ad Earnings" subtitle="Ad views and payout setup">
      <section className="grid grid-cols-2 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold">{card.value.toLocaleString()}</p>
          </div>
        ))}
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BadgeDollarSign className="h-4 w-4 text-primary" /> Andazan kamai (30 din)
        </h2>
        <p className="mt-2 text-3xl font-semibold text-primary">
          ${estimateEarnings(stats?.last30 ?? 0, rpm).toFixed(2)}
        </p>
        <label className="mt-3 block text-xs text-muted-foreground">
          RPM (dollars per 1,000 views — enter it from your AdSense report)
          <input
            type="number"
            min={0}
            step={0.1}
            value={rpm}
            onChange={(event) => updateRpm(Number(event.target.value))}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <p className="mt-2 text-[11px] text-muted-foreground">
          This is only an estimate. Google pays real earnings into your AdSense account — this page
          only keeps a count.
        </p>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Setup status</h2>
        <ul className="mt-2 space-y-1.5">
          {checks.map((check) => (
            <li key={check.label} className="flex items-center gap-2 text-xs">
              {check.ok ? (
                <CheckCircle2 className="h-4 w-4 text-primary" />
              ) : (
                <XCircle className="h-4 w-4 text-destructive" />
              )}
              <span className={check.ok ? "" : "text-muted-foreground"}>{check.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">How payouts reach your account</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-muted-foreground">
          <li>Create an AdSense account in your name and add the site.</li>
          <li>After the site is approved, create ad units and save their IDs in the app.</li>
          <li>A user views an ad → Google credits that view/click to your AdSense balance.</li>
          <li>Verify your address in AdSense (PIN letter) and add bank / Payoneer details.</li>
          <li>Once your balance reaches $100, Google pays out monthly between the 21st and 26th.</li>
        </ol>
        <Button asChild variant="outline" className="mt-3 w-full">
          <a href="https://www.google.com/adsense" target="_blank" rel="noopener noreferrer">
            AdSense dashboard kholein <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      </section>
    </CommunityShell>
  );
}
