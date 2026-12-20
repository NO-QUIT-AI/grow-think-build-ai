import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Brain, Coins, FileText, Hammer, LogOut, Mic, Users, UserPlus, Radio } from "lucide-react";
import logoAsset from "@/assets/logo.jpg.asset.json";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChatPanel } from "@/components/nova/ChatPanel";
import { MemoryPanel } from "@/components/nova/MemoryPanel";
import { BuildsPanel } from "@/components/nova/BuildsPanel";
import { StudioPanel } from "@/components/nova/StudioPanel";
import { MindPanel } from "@/components/nova/MindPanel";
import { InviteDialog } from "@/components/nova/InviteDialog";
import { useAuth } from "@/hooks/useAuth";
import { redeemReferral } from "@/lib/referral";
import { LegalFooter } from "@/components/legal/LegalPage";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/i18n/LanguageContext";
import { homeAuthTexts } from "@/i18n/home-auth";
import { toolsMenuTexts } from "@/i18n/tools-menu";
import { useJalsaMode } from "@/hooks/useJalsaMode";
import type { StudioContext } from "@/lib/studio-edit";
import type { BuildActivity } from "@/lib/build-activity";
import { LiveBuildProgress } from "@/components/nova/LiveBuildProgress";

export const Route = createFileRoute("/")({
  head: () => ({
    scripts: [{ type: "text/plain", async: true, src: "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2482034823952749", crossOrigin: "anonymous" }],
    meta: [
      { title: "NO QUIT AI — Build Websites, Apps & Domains from Chat" },
      {
        name: "description",
        content:
          "NO QUIT AI: describe your idea in a simple chat and get websites, app blueprints and domain names, with a builder community and NQAI rewards.",
      },
      { property: "og:title", content: "NO QUIT AI — Build Websites, Apps & Domains from Chat" },
      {
        property: "og:description",
        content:
          "Chat with NO QUIT AI and get complete websites, app blueprints and domain names — with a builder community and NQAI rewards.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { lang, t } = useLanguage();
  const tx = homeAuthTexts(lang);
  const { user, signOut } = useAuth();
  const { enabled: jalsa } = useJalsaMode();
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState("chat");
  const [activeMemoryId, setActiveMemoryId] = useState<string | null>(null);
  const [studioContext, setStudioContext] = useState<StudioContext | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [buildActivity, setBuildActivity] = useState<BuildActivity | null>(null);
  const openLiveBuild = useCallback(() => setActiveTab("studio"), []);
  const buildBusy = buildActivity?.status === "submitted" || buildActivity?.status === "streaming";

  // Keep the crawlable head loader inert until hydration finishes: Auto Ads mutates body.
  useEffect(() => {
    const pending = document.querySelector<HTMLScriptElement>('script[type="text/plain"][src*="adsbygoogle.js"]');
    if (!pending) return;
    const active = document.createElement("script");
    active.async = true;
    active.crossOrigin = "anonymous";
    active.src = pending.src;
    pending.replaceWith(active);
  }, []);

  useEffect(() => {
    if (user) void redeemReferral();
  }, [user]);

  useEffect(() => {
    const h = (e: Event) => setActiveTab(String((e as CustomEvent).detail));
    window.addEventListener("nqai-open-tab", h);
    return () => window.removeEventListener("nqai-open-tab", h);
  }, []);

  // Logged-out visitors see public project navigation instead of a sign-in redirect.
  if (!user) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 pb-4 pt-5">
        <main className="flex w-full min-w-0 flex-col">
          <header className="mb-4 flex flex-wrap items-center gap-3 pr-14">
            <img
              src={logoAsset.url}
              alt="NO QUIT AI logo"
              className="h-10 w-10 shrink-0 rounded-2xl border border-border object-cover"
            />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold leading-tight md:text-lg">
                NO QUIT AI <span className="text-gradient">{t("buildStudio")}</span>
              </h1>
              <p className="truncate text-xs text-muted-foreground">{t("homeTagline")}</p>
            </div>
            <Button asChild variant="ghost" size="sm"><Link to="/my-story">{tx.myStory}</Link></Button>
            <Button asChild size="sm" className="btn-green">
              <Link to="/auth">{tx.signIn}</Link>
            </Button>
          </header>
          <TwoSections buildTo="/auth" dailyTo="/bol-kar-kaam" />
          <section className="mb-6 grid gap-3 sm:grid-cols-2">
            <Button asChild size="lg" variant="outline" className="h-auto flex-col gap-1 py-4">
              <Link to="/passport-photo">
                <span className="text-base font-semibold">{tx.guest}</span>
                <span className="text-xs font-normal text-muted-foreground">{tx.guestNote}</span>
              </Link>
            </Button>
            <Button asChild size="lg" className="btn-green h-auto flex-col gap-1 py-4">
              <Link to="/auth">
                <span className="text-base font-semibold">{tx.signIn}</span>
                <span className="text-xs font-normal opacity-80">Google / Email</span>
              </Link>
            </Button>
          </section>
          <section className="mb-6">
            <h2 className="mb-3 text-sm font-semibold">{tx.freeTools}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {([
                ["/bol-kar-kaam", `${toolsMenuTexts(lang).tools["bol-kar-kaam"]} 🎙️`],
                ["/passport-photo", "Passport Photo"],
                ["/background-remover", "Background Remover"],
                ["/cv", "CV Maker"],
                ["/qr-shop-maker", "QR Shop Maker"],
                ["/template-studio", "Template Studio"],
                ["/logo-maker", "Logo Maker"],
                ["/video-voice-cleaner", "Video Voice Cleaner"],
                ["/video-background-changer", "Video Background Changer"],
              ] as const).map(([to, label]) => (
                <Link key={to} to={to} className="rounded-2xl border border-border bg-card/60 p-4 text-sm font-medium transition-colors hover:border-primary/60">
                  {label}
                </Link>
              ))}
            </div>
          </section>
          <SeoContent />
          <LegalFooter />
        </main>
      </div>
    );
  }

  function openMemoryInStudio(memoryId: string) {
    setActiveMemoryId(memoryId);
    setActiveTab("studio");
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1280px] flex-col gap-6 px-4 pb-4 pt-5">
    <main className="flex w-full min-w-0 flex-col">
      <header className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <img
            src={logoAsset.url}
            alt="NO QUIT AI logo"
            className="h-10 w-10 shrink-0 rounded-2xl border border-border object-cover"
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight md:text-lg">
              NO QUIT AI <span className="text-gradient">{t("buildStudio")}</span>
            </h1>
            <p className="truncate text-xs text-muted-foreground">{t("homeTagline")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-0.5 pr-12 md:gap-1">
          <Button asChild variant="ghost" size="sm"><Link to="/my-story">{tx.myStory}</Link></Button>
          <Button
            variant="ghost"
            asChild
            className="h-auto flex-col gap-0.5 px-2 py-1.5 text-[10px] text-muted-foreground"
          >
            <Link to="/cv" aria-label={t("cv")}>
              <FileText className="h-4 w-4" />
              {t("cv")}
            </Link>
          </Button>
          <Button
            variant="ghost"
            asChild
            className="h-auto flex-col gap-0.5 px-2 py-1.5 text-[10px] text-muted-foreground"
          >
            <Link to="/community" aria-label={t("community")}>
              <Users className="h-4 w-4" />
              {t("community")}
            </Link>
          </Button>
          <Button
            variant="ghost"
            asChild
            className="h-auto flex-col gap-0.5 px-2 py-1.5 text-[10px] text-muted-foreground"
          >
            <Link to="/earn" aria-label={t("mining")}>
              <Coins className="h-4 w-4" />
              {t("mining")}
            </Link>
          </Button>
          <Button
            variant="ghost"
            onClick={() => setInviteOpen(true)}
            aria-label={t("invite")}
            className="h-auto flex-col gap-0.5 px-2 py-1.5 text-[10px] text-muted-foreground"
          >
            <UserPlus className="h-4 w-4" />
            {t("invite")}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => signOut()} aria-label={t("logout")}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="mb-3 flex items-center justify-end">
        {jalsa && <Button asChild variant="outline" size="sm" className="mr-auto"><Link to="/jalsa-chat"><Radio /> {tx.goJalsaChat}</Link></Button>}
        <LanguageSelector />
      </div>

      <InviteDialog userId={user.id} open={inviteOpen} onOpenChange={setInviteOpen} />

      <TwoSections onBuild={() => setActiveTab("chat")} dailyTo="/bol-kar-kaam" />
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mb-3 grid w-full grid-cols-5 gap-0.5">
          <TabsTrigger value="chat" className="px-1 text-[11px]">{t("chat")}</TabsTrigger>
          <TabsTrigger value="memory" className="px-1 text-[11px]">{t("memory")}</TabsTrigger>
          <TabsTrigger value="builds" className="px-1 text-[11px]">{t("builds")}</TabsTrigger>
          <TabsTrigger value="studio" className="px-1 text-[11px]">{t("studio")}</TabsTrigger>
          <TabsTrigger value="mind" className="px-1 text-[11px]">{t("mind")}</TabsTrigger>
        </TabsList>

        <TabsContent forceMount value="chat" className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden">
          <ChatPanel userId={user.id} studioContext={studioContext} onOpenStudio={openMemoryInStudio} onBuildStart={openLiveBuild} onBuildActivity={setBuildActivity} onWorkChanged={() => setRefreshKey((key) => key + 1)} />
        </TabsContent>
        <TabsContent value="memory" className="mt-0 flex-1 overflow-y-auto">
          <MemoryPanel userId={user.id} refreshKey={refreshKey} />
        </TabsContent>
        <TabsContent value="builds" className="mt-0 flex-1 overflow-y-auto">
          <BuildsPanel
            userId={user.id}
            refreshKey={refreshKey}
            onOpenStudio={openMemoryInStudio}
          />
        </TabsContent>
        <TabsContent value="studio" className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
          {buildActivity && <LiveBuildProgress activity={buildActivity} />}
          {!buildBusy && <StudioPanel
            userId={user.id}
            refreshKey={refreshKey}
            activeMemoryId={activeMemoryId}
            onMemorySaved={() => setRefreshKey((key) => key + 1)}
            onContextChanged={setStudioContext}
          />}
        </TabsContent>
        <TabsContent value="mind" className="mt-0 flex-1 overflow-y-auto">
          <MindPanel userId={user.id} refreshKey={refreshKey} />
        </TabsContent>
      </Tabs>
      <SeoContent />
      <LegalFooter />
    </main>
    </div>
  );
}

const PROJECT_CARDS = [
  { id: "website-builder", titleKey: "cardWebsiteTitle", textKey: "cardWebsiteText" },
  { id: "cv-maker", titleKey: "cardCvTitle", textKey: "cardCvText" },
  { id: "photo-editor", titleKey: "cardPhotoTitle", textKey: "cardPhotoText" },
  { id: "expense-tracker", titleKey: "cardExpenseTitle", textKey: "cardExpenseText" },
  { id: "domain-search", titleKey: "cardDomainTitle", textKey: "cardDomainText" },
  { id: "phone-tools", titleKey: "cardPhoneTitle", textKey: "cardPhoneText" },
  { id: "ai-tools", titleKey: "cardAiTitle", textKey: "cardAiText" },
  { id: "community-rewards", titleKey: "cardCommunityTitle", textKey: "cardCommunityText" },
] as const;


/** One app, two clear sections: build apps, or everyday work + friends. */
function TwoSections({ buildTo, dailyTo, onBuild }: { buildTo?: "/auth"; dailyTo: "/bol-kar-kaam"; onBuild?: () => void }) {
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  const card = "flex items-start gap-3 rounded-3xl border border-border bg-card/60 p-5 text-left transition-colors hover:border-primary/60";
  const inner = (
    <>
      <Hammer className="mt-1 h-6 w-6 shrink-0 text-primary" />
      <span>
        <span className="block text-lg font-semibold">{tx.buildTitle}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{tx.buildText}</span>
      </span>
    </>
  );
  return (
    <section className="mb-6 grid gap-3 sm:grid-cols-2">
      {onBuild ? (
        <button type="button" onClick={onBuild} className={card}>{inner}</button>
      ) : (
        <Link to={buildTo ?? "/auth"} className={card}>{inner}</Link>
      )}
      <Link to={dailyTo} className={card}>
        <Mic className="mt-1 h-6 w-6 shrink-0 text-primary" />
        <span>
          <span className="block text-lg font-semibold">{tx.dailyTitle}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{tx.dailyText}</span>
        </span>
      </Link>
    </section>
  );
}

/** Compact navigation replaces the long article; the full guide has its own page. */
function SeoContent() {
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  return (
    <section aria-label={tx.exploreKicker} className="mt-8 border-t border-border pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">{tx.exploreKicker}</p>
          <h2 className="mt-1 text-lg font-semibold">{tx.exploreHeading}</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{tx.exploreText}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/about-project">{tx.aboutProject} <ArrowRight className="h-3.5 w-3.5" /></Link>
        </Button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PROJECT_CARDS.map((card) => (
          <Link
            key={card.id}
            to={card.id === "cv-maker" ? "/cv" : card.id === "photo-editor" || card.id === "expense-tracker" ? "/auth" : "/about-project"}
            {...(card.id === "photo-editor" || card.id === "expense-tracker" || card.id === "cv-maker" ? {} : { hash: card.id })}
            className="group rounded-2xl border border-border bg-card/60 p-4 transition-colors hover:border-primary/60 hover:bg-card"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">{tx[card.titleKey]}</h3>
              <ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{tx[card.textKey]}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
