import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ArrowUp, Coins, FileText, Hammer, Home as HomeIcon, LogOut, Mic, User, Users, UserPlus, Radio, Wrench } from "lucide-react";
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
import { OPEN_TOOLS_EVT, CHAT_ACTION_EVT } from "@/components/nova/ToolsMenu";
import { parseVoiceCommand, storeVoicePrefill, VOICE_TOOL_ROUTES } from "@/lib/voice-command";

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
      <div className="home-light mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 pb-24 pt-5">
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
          <HomePrompt guest />
          <p className="mb-6 text-center text-xs text-muted-foreground">
            <Link to="/passport-photo" className="underline-offset-2 hover:underline">{tx.guestNote}</Link>
          </p>
          <SeoContent />
          <LegalFooter />
        </main>
        <BottomNav guest />
      </div>
    );
  }

  function openMemoryInStudio(memoryId: string) {
    setActiveMemoryId(memoryId);
    setActiveTab("studio");
  }

  return (
    <div className="home-light mx-auto flex min-h-screen w-full max-w-[1280px] flex-col gap-6 px-4 pb-24 pt-5">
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
      <HomePrompt onChat={(text) => { setActiveTab("chat"); window.dispatchEvent(new CustomEvent(CHAT_ACTION_EVT, { detail: { prefill: text } })); }} />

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
    <BottomNav onMakeApp={() => setActiveTab("chat")} onTools={() => { setActiveTab("chat"); window.dispatchEvent(new Event(OPEN_TOOLS_EVT)); }} />
    </div>
  );
}

/** Clean front: one prompt box with mic + 4 small shortcuts (design plan). */
function HomePrompt({ guest, onChat }: { guest?: boolean; onChat?: (text: string) => void }) {
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  const tools = toolsMenuTexts(lang).tools;
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const submit = () => {
    const text = value.trim();
    if (!text) { void navigate({ to: "/bol-kar-kaam" }); return; }
    const parsed = parseVoiceCommand(text);
    if (parsed.tool && parsed.prefill) { storeVoicePrefill(parsed.prefill); void navigate({ to: VOICE_TOOL_ROUTES[parsed.tool] }); return; }
    if (onChat) onChat(text); else void navigate({ to: "/bol-kar-kaam" });
  };
  const shortcuts = [
    ["/invoice-maker", tools.invoice],
    ["/cv", tools.cvs],
    ["/logo-maker", tools["logo-maker"]],
    ["/whatsapp-order-maker", tools["whatsapp-order"]],
  ] as const;
  return (
    <section className="mx-auto mb-6 w-full max-w-xl">
      <h2 className="mb-3 text-center text-xl font-semibold">{tx.promptTitle}</h2>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex items-center gap-2 rounded-full border border-border bg-card p-1.5 shadow-sm focus-within:border-primary/60">
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={tx.promptPlaceholder} aria-label={tx.promptTitle} className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground" />
        <Link to="/bol-kar-kaam" aria-label={tools["bol-kar-kaam"]} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary hover:bg-secondary"><Mic className="h-5 w-5" /></Link>
        <button type="submit" aria-label={tx.promptGo} className="btn-green flex h-9 w-9 shrink-0 items-center justify-center rounded-full"><ArrowUp className="h-5 w-5" /></button>
      </form>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {shortcuts.map(([to, label]) => (
          <Link key={to} to={to} className="rounded-full border border-border bg-card/60 px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-primary/60">{label}</Link>
        ))}
      </div>
      {guest && <p className="mt-3 text-center text-xs text-muted-foreground">{tx.freeTools}</p>}
    </section>
  );
}

/** Bottom 5 tabs: Home / Make an App / Tools / Friends / Profile. */
function BottomNav({ guest, onMakeApp, onTools }: { guest?: boolean; onMakeApp?: () => void; onTools?: () => void }) {
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  const item = "flex flex-1 flex-col items-center gap-0.5 px-1 py-1 text-[10px] text-muted-foreground hover:text-primary";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto flex w-full max-w-xl items-center px-2 py-1.5">
        <Link to="/" className={`${item} text-primary`}><HomeIcon className="h-5 w-5" />{tx.navHome}</Link>
        {guest
          ? <Link to="/auth" className={item}><Hammer className="h-5 w-5" />{tx.buildTitle}</Link>
          : <button type="button" onClick={onMakeApp} className={item}><Hammer className="h-5 w-5" />{tx.buildTitle}</button>}
        {guest
          ? <Link to="/bol-kar-kaam" className={item}><Wrench className="h-5 w-5" />{tx.navTools}</Link>
          : <button type="button" onClick={onTools} className={item}><Wrench className="h-5 w-5" />{tx.navTools}</button>}
        <Link to="/community" className={item}><Users className="h-5 w-5" />{tx.navFriends}</Link>
        <Link to={guest ? "/auth" : "/earn"} className={item}><User className="h-5 w-5" />{tx.navProfile}</Link>
      </div>
    </nav>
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
