import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Brain, Coins, FileText, LogOut, Users, UserPlus, Radio } from "lucide-react";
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
import { useT } from "@/i18n/LanguageContext";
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
  const t = useT();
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
            <Button asChild variant="ghost" size="sm"><Link to="/my-story">My Story</Link></Button>
            <Button asChild size="sm" className="btn-green">
              <Link to="/auth">Sign in</Link>
            </Button>
          </header>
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
          <Button asChild variant="ghost" size="sm"><Link to="/my-story">My Story</Link></Button>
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
        {jalsa && <Button asChild variant="outline" size="sm" className="mr-auto"><Link to="/jalsa-chat"><Radio /> Go to Jalsa Chat</Link></Button>}
        <LanguageSelector />
      </div>

      <InviteDialog userId={user.id} open={inviteOpen} onOpenChange={setInviteOpen} />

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
  { id: "website-builder", title: "Build a website", text: "Turn your idea into a live website and improve it through chat." },
  { id: "cv-maker", title: "CV Maker", text: "Make a professional resume, preview it and download it in minutes." },
  { id: "photo-editor", title: "Photo Editor", text: "Upload your own photo in Chat, request an edit and compare the original with your edited image." },
  { id: "expense-tracker", title: "Expense Tracker", text: "Ask the website builder for your personal expense tracker with income, spending categories, totals and a monthly overview." },
  { id: "domain-search", title: "Find a domain", text: "Search for a memorable name and learn how to connect it." },
  { id: "phone-tools", title: "Voice & phone tools", text: "Dictate messages, chat locally and use practical phone shortcuts." },
  { id: "ai-tools", title: "Explore AI tools", text: "Create images, videos, research and written content with AI." },
  { id: "community-rewards", title: "Community & rewards", text: "Share your projects, help other builders and collect NQAI points." },
];

/** Compact navigation replaces the long article; the full guide has its own page. */
function SeoContent() {
  return (
    <section aria-label="Explore NO QUIT AI Build Studio" className="mt-8 border-t border-border pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Explore NO QUIT AI</p>
          <h2 className="mt-1 text-lg font-semibold">What would you like to do?</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">NO QUIT AI brings website building, professional CVs and everyday creative tools together. Create a portfolio, edit your own photos, or build a personal expense tracker from Chat. Your saved projects stay available for review and improvement.</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/about-project">About Project <ArrowRight className="h-3.5 w-3.5" /></Link>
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
              <h3 className="text-sm font-semibold text-foreground">{card.title}</h3>
              <ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{card.text}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
