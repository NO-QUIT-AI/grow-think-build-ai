import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DesertSurvival } from "@/components/survival/DesertSurvival";
import { useLanguage } from "@/i18n/LanguageContext";
import { desertText, DESERT_MAX_LEVEL } from "@/lib/desert-survival";

export const Route = createFileRoute("/survival-game")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Desert Survival Adventure — NO QUIT AI" },
      { name: "description", content: "Play a free 2.5D desert adventure: climb a tree and a mountain, build a raft and a shelter, cross the sea, rescue people and reach the camp. No gameplay API calls." },
      { property: "og:title", content: "Desert Survival Adventure — NO QUIT AI" },
      { property: "og:description", content: "Climb, build, cross the sea and rescue people in a free 2.5D desert world with 5 levels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SurvivalGame,
});

function SurvivalGame() {
  const { lang } = useLanguage();
  const t = desertText(lang);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (new URLSearchParams(window.location.search).get("run") === "desert") setPlaying(true);
  }, []);

  if (playing) return <main className="mx-auto min-h-screen w-full max-w-3xl"><DesertSurvival onExit={() => setPlaying(false)} /></main>;

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" /> Home</Link>
      <div className="rounded-2xl bg-gradient-to-b from-sky-300 via-amber-200 to-amber-500 p-8 text-center">
        <div className="text-6xl">🏜️⛰️🌊</div>
        <h1 className="mt-3 font-display text-3xl font-bold text-amber-950 sm:text-4xl">{t.title}</h1>
        <p className="mx-auto mt-2 max-w-xl text-lg text-amber-900">{t.blurb}</p>
        <Button size="lg" className="mt-6 h-14 px-8 text-lg" onClick={() => setPlaying(true)}>
          🧭 {t.play} · {DESERT_MAX_LEVEL} {t.level}s
        </Button>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 text-center font-semibold sm:grid-cols-3">
        <div className="rounded-lg border bg-card p-4">🌴⛰️<br />{t.goalTree} · {t.goalMountain}</div>
        <div className="rounded-lg border bg-card p-4">🔨⛵⛺<br />{t.goalRaft} · {t.goalShelter}</div>
        <div className="rounded-lg border bg-card p-4">🌊🆘🏕️<br />{t.goalSea} · {t.goalRescue}</div>
      </div>
    </main>
  );
}
