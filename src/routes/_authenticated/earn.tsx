import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, Pickaxe, Share2, Sparkles, Timer, Zap } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { backupToWorker } from "@/lib/worker-backup";
import { useT } from "@/i18n/LanguageContext";
import { fetchInviteCode, inviteLink } from "@/lib/referral";
import {
  COIN,
  claimMining,
  countdown,
  fetchInviteCount,
  fetchMiningState,
  fetchTransactions,
  fetchWallet,
  formatCoins,
  startMining,
  type MiningState,
  type NqaiTx,
  type NqaiWallet,
} from "@/lib/nqai";

export const Route = createFileRoute("/_authenticated/earn")({
  head: () => ({
    meta: [
      { title: "NQAI Test Points — NO QUIT AI" },
      {
        name: "description",
        content:
          "Collect NQAI Test Points daily on NO QUIT AI. Test points have no monetary value.",
      },
      { property: "og:title", content: "NQAI Test Points — NO QUIT AI" },
      {
        property: "og:description",
        content: "Collect daily NQAI Test Points and invite friends. Test points have no monetary value.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EarnPage,
});

function EarnPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();


  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </main>
    );
  }
  return <Earn userId={user.id} />;
}

const RULES = [
  { key: "rule_mining", valueKey: "rule_mining_v" },
  { key: "rule_referral", valueKey: "rule_referral_v" },
  { key: "rule_post", value: "+2" },
  { key: "rule_comment", value: "+1" },
] as const;

function Earn({ userId }: { userId: string }) {
  const t = useT();
  const [wallet, setWallet] = useState<NqaiWallet | null>(null);
  const [mining, setMining] = useState<MiningState | null>(null);
  const [txs, setTxs] = useState<NqaiTx[]>([]);
  const [invites, setInvites] = useState(0);
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [nativeAds, setNativeAds] = useState(false);
  const [adBusy, setAdBusy] = useState(false);
  const [, setTick] = useState(0);

  // Earn par banner ad nahi. Coin mining start/claim kamyab honay ke
  // baad forced ad aata hai (coins pehle, ad baad mein); rewarded ad
  // sirf user ke khud button dabane par.
  useEffect(() => {
    let cancelled = false;
    void import("@/lib/admob").then((admob) => {
      if (!cancelled) setNativeAds(admob.isNativeAdMob());
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  async function onWatchAd() {
    setAdBusy(true);
    try {
      const admob = await import("@/lib/admob");
      const reward = await admob.showRewardedAd();
      if (reward) {
        // Points server verification ke baghair credit nahi hote (nqai.ts
        // note) — jhoota balance kabhi nahi dikhana.
        toast.success("Ad mukammal dekha, shukriya! Test points server check ke baad milenge.");
      } else {
        toast.info("Ad abhi tayyar nahi, thodi der baad try karo.");
      }
    } catch {
      toast.info("Ad abhi tayyar nahi, thodi der baad try karo.");
    } finally {
      setAdBusy(false);
    }
  }
  function triggerCoinMiningAd() {
    void import("@/components/ads/RewardAd")
      .then((ads) => ads.showAdAfterCoinMining())
      .catch(() => {});
  }
  const skew = useRef(0);

  const load = useCallback(async () => {
    const [w, m, txRows, c, code] = await Promise.all([
      fetchWallet(userId),
      fetchMiningState(),
      fetchTransactions(userId),
      fetchInviteCount(userId),
      fetchInviteCode(userId),
    ]);
    setInviteCode(code);
    setWallet(w);
    setMining(m);
    if (m.server_time) skew.current = new Date(m.server_time).getTime() - Date.now();
    setTxs(txRows);
    setInvites(c);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const now = Date.now() + skew.current;
  const sessionOver = mining?.ends_at ? new Date(mining.ends_at).getTime() <= now : false;
  const canClaim =
    !!mining?.is_mining &&
    (!mining.next_claim_at || new Date(mining.next_claim_at).getTime() <= now);

  async function onStart() {
    setBusy(true);
    try {
      const result = await startMining();
      const started = !(result.ok === false && result.reason === "already_mining");
      if (!started) toast.info("Mining is already running.");
      else toast.success(`Mining shuru! ${formatCoins(result.mining_rate)} ${COIN} har ghanta.`);
      await load();
      if (started) triggerCoinMiningAd();
    } catch {
      toast.error("Couldn't start mining, please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onClaim() {
    setBusy(true);
    try {
      const result = await claimMining();
      let claimed = false;
      if (result.ok) {
        backupToWorker("coins", { reward: result.reward ?? 0, next_claim_at: result.next_claim_at ?? null });
        toast.success(`+${formatCoins(result.reward ?? 0)} ${COIN} claim ho gaye!`);
        claimed = true;
      } else if (result.reason === "cooldown") {
        toast.info(`Agla claim ${countdown(result.next_claim_at, skew.current)} baad.`);
      } else if (result.reason === "not_mining") {
        toast.info("Start mining first.");
      } else {
        toast.info("Nothing mined yet — claim a little later.");
      }
      await load();
      if (claimed) triggerCoinMiningAd();
    } catch {
      toast.error("Couldn't claim, please try again later.");
    } finally {
      setBusy(false);
    }
  }

  async function shareInvite() {
    const link = inviteLink(inviteCode);
    const text = `Join NO QUIT AI — my invite code: ${inviteCode}\n${link}`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: "NO QUIT AI", text, url: link });
      } else {
        await navigator.clipboard.writeText(link);
        toast.success("Invite link copied");
      }
    } catch {
      /* share cancel */
    }
  }

  return (
    <CommunityShell userId={userId} title={t("earn_title")} subtitle={t("earn_subtitle")}>

      <section className="rounded-2xl border border-border bg-card p-5 text-center">
        <img
          src="/nqai-coin.svg"
          alt="NQAI Coin"
          width={112}
          height={112}
          className="mx-auto h-28 w-28 rounded-full object-cover shadow-[0_10px_30px_-10px_rgba(212,175,55,0.8)] ring-2 ring-amber-400/60"
        />
        <p className="mt-3 text-lg font-bold tracking-wide">NQAI Coin</p>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Test Points
        </p>
        <p className="mx-auto mt-2 max-w-sm text-[11px] leading-relaxed text-muted-foreground">
          {t("earn_disclaimer")}
        </p>
        <p className="mt-3 text-4xl font-semibold tracking-tight">
          {wallet ? formatCoins(wallet.balance) : "—"}{" "}
          <span className="text-base text-muted-foreground">{COIN}</span>
        </p>
        <p className="mt-1 flex items-center justify-center gap-1 text-xs text-muted-foreground">
          <Zap className="h-3 w-3 text-primary" /> {t("earn_miningSpeed")}{" "}
          {formatCoins(mining?.mining_rate ?? 0.5)}
          {t("earn_perHour")} · {mining?.total_invites ?? invites} {t("earn_invites")}
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{t("earn_inviteBonus")}</p>

        {mining?.is_mining && !sessionOver ? (
          <div className="mt-4 rounded-xl border border-border bg-background/50 p-4">
            <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
              <Timer className="h-3.5 w-3.5 text-primary" /> {t("earn_session")}
            </p>
            <p className="mt-1 font-mono text-2xl tabular-nums text-primary">
              {countdown(mining.ends_at, skew.current)} {t("earn_remaining")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("earn_mined")}{" "}
              <span className="font-medium text-foreground">{formatCoins(mining.pending)} {COIN}</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">{t("earn_convertInfo")}</p>
          </div>
        ) : (
          <p className="mt-4 text-xs text-muted-foreground">
            {sessionOver ? t("earn_sessionOver") : t("earn_notMining")}
          </p>
        )}

        <p className="mt-3 inline-flex items-center gap-1 rounded-full border border-border bg-background/50 px-3 py-1 text-[11px] font-medium text-muted-foreground">
          {t("earn_phase")}
        </p>
        {mining?.is_mining ? (
          <Button
            className="btn-green btn-green-hover mt-3 w-full shadow-[0_0_20px_-4px_oklch(0.78_0.17_160)]"
            onClick={() => void onClaim()}
            disabled={busy || !canClaim}
          >
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Pickaxe className="mr-2 h-4 w-4" />}
            {canClaim
              ? t("earn_claimRestart")
              : `${t("earn_claimAfter")} ${countdown(mining.next_claim_at, skew.current)}`}
          </Button>
        ) : (
          <Button
            className="btn-green btn-green-hover mt-3 w-full shadow-[0_0_20px_-4px_oklch(0.78_0.17_160)]"
            onClick={() => void onStart()}
            disabled={busy}
          >
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Pickaxe className="mr-2 h-4 w-4" />}
            {t("earn_start")}
          </Button>
        )}

        <div className="mt-3 rounded-xl border border-border bg-background/50 p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Invite code</p>
          <p className="font-mono text-xl font-semibold tracking-[0.2em] text-primary">
            {inviteCode || "—"}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t("earn_inviteCard")}
          </p>
        </div>

        <Button variant="outline" className="mt-2 w-full" onClick={() => void shareInvite()}>
          <Share2 className="mr-2 h-4 w-4" /> {t("shareInvite")}
        </Button>

        {nativeAds && (
          <div className="mt-3 rounded-xl border border-border bg-background/50 p-3">
            <p className="text-xs text-muted-foreground">
              Marzi ho to ek ad dekho — test points server check ke baad milenge. Paisa/coin ka
              wada nahi hai.
            </p>
            <Button
              variant="outline"
              className="mt-2 w-full"
              disabled={adBusy}
              onClick={() => void onWatchAd()}
            >
              {adBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Ad dekho, test points lo
            </Button>
          </div>
        )}

      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-primary" /> {t("earn_howTo")}
        </h2>
        <ul className="mt-2 space-y-1.5">
          {RULES.map((rule) => (
            <li key={rule.key} className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t(rule.key)}</span>
              <span className="font-medium">
                {"valueKey" in rule ? t(rule.valueKey) : rule.value}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-muted-foreground">{t("earn_serverNote")}</p>
      </section>

      <section className="mt-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">{t("earn_recent")}</h2>
        {txs.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">{t("earn_noEarnings")}</p>
        )}
        <ul className="mt-2 space-y-1.5">
          {txs.map((tx) => (
            <li key={tx.id} className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{tx.reason}</span>
              <span className="font-medium text-primary">+{formatCoins(tx.amount)}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        {t("earn_disclaimer")}
      </p>
    </CommunityShell>
  );
}
