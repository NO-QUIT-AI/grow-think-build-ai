import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, RotateCcw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionGame } from "@/components/survival/ActionGame";
import { PixelShooter } from "@/components/survival/PixelShooter";
import { GAMES, type GameMode, sceneImage } from "@/lib/survival-game";
import { quizLevelConfig, quizScore, QUIZ_MAX_LEVEL } from "@/lib/quiz-levels";
import survivalCover from "@/assets/survival-rescue-cover.jpg.asset.json";

export const Route = createFileRoute("/survival-game")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Emergency Survival Game — NO QUIT AI" },
      { name: "description", content: "Play free 3D endless rescue runners through four disaster cities. Jump, slide, collect coins and help people with no gameplay API calls." },
      { property: "og:title", content: "Emergency Survival Game — NO QUIT AI" },
      { property: "og:description", content: "Four free 3D endless disaster-city runners with swipe controls, rescues, coins and short survival tips." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SurvivalGame,
});

function SurvivalGame() {
  const [mode, setMode] = useState<GameMode | null>(null);
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [action, setAction] = useState<GameMode | null>(null);
  const [shooter, setShooter] = useState(false);
  const [streak, setStreak] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [levelBreak, setLevelBreak] = useState(false);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const run = new URLSearchParams(window.location.search).get('run');
    if (run === 'fire' || run === 'flood' || run === 'war' || run === 'earthquake') setAction(run);
  }, []);

  const game = GAMES.find((g) => g.id === mode);
  const reset = (m: GameMode | null) => { setMode(m); setStep(0); setScore(0); setPicked(null); setStreak(0); setLevelBreak(false); setSecondsLeft(quizLevelConfig(1).secondsPerQuestion); };
  const quizLevel = Math.min(QUIZ_MAX_LEVEL, Math.floor(step / 3) + 1);
  useEffect(() => { // quiz timer: higher level = less time
    if (!mode || picked !== null || levelBreak || step >= 9) return;
    if (secondsLeft <= 0) { setPicked(-1); setStreak(0); return; }
    const id = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [mode, picked, levelBreak, secondsLeft, step]);

  if (shooter) return <main className="mx-auto min-h-screen w-full max-w-4xl"><PixelShooter onExit={() => setShooter(false)} /></main>;
  if (action) return <main className="mx-auto min-h-screen w-full max-w-6xl"><ActionGame key={action} mode={action} onExit={() => setAction(null)} /></main>;

  if (!game) {
    return (
      <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
        <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" /> Home</Link>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Emergency Survival Game</h1>
        <p className="mt-2 text-lg text-muted-foreground">Disaster City · Endless Rescue</p>
        <img src={survivalCover.url} alt="Illustrated survival rescue map with buildings, water and a helicopter" className="mt-6 aspect-video w-full rounded-lg object-cover" />
        <div className="mt-8 rounded-lg border-2 border-accent/60 bg-card p-6">
          <div className="text-5xl">💥</div>
          <div className="mt-3 font-display text-2xl font-bold">Pixel Commando</div>
          <div className="mt-1 text-muted-foreground">Retro 16-bit side-scrolling shooter. Run, jump and blast robots to reach the exit.</div>
          <Button size="lg" className="mt-4 h-14 w-full text-lg" onClick={() => setShooter(true)}>🕹️ Play Pixel Commando</Button>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {GAMES.map((g) => (
            <div key={g.id} className="rounded-lg border-2 border-primary/40 bg-card p-6">
              <div className="text-5xl">{g.emoji}</div>
              <div className="mt-3 font-display text-2xl font-bold">{g.title}</div>
              <div className="mt-1 text-muted-foreground">{g.blurb}</div>
              <div className="mt-4 grid gap-2">
                <Button size="lg" className="h-14 text-lg" onClick={() => setAction(g.id)}>🎮 Play endless runner</Button>
                <Button size="lg" variant="outline" className="h-12" onClick={() => reset(g.id)}>📝 Quiz · 3 levels</Button>
              </div>
            </div>
          ))}
        </div>
      </main>
    );
  }

  const done = step >= game.scenes.length;
  if (done) {
    const max = 300;
    return (
      <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
        <div className="rounded-2xl border-2 border-primary/50 bg-card p-6 text-center">
          <Trophy className="mx-auto size-14 text-primary" />
          <h1 className="mt-2 font-display text-3xl font-bold">Survival Score</h1>
          <p className="mt-2 font-display text-5xl font-bold text-primary">{score} points</p><p className="text-muted-foreground">3 levels completed · faster timer each level</p>
          <p className="mt-2 text-lg">{score >= 200 ? "Perfect! You are a survival hero!" : score >= 90 ? "Good job! Keep practicing." : "Keep learning — try again!"}</p>
        </div>
        <section className="mt-6 rounded-2xl border bg-card p-6">
          <h2 className="font-display text-2xl font-bold">{game.emoji} Survival Tips</h2>
          <ul className="mt-3 space-y-2 text-lg">
            {game.tips.map((t) => <li key={t} className="flex gap-2"><span>✅</span><span>{t}</span></li>)}
          </ul>
        </section>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Button size="lg" className="h-14 text-lg" onClick={() => reset(game.id)}><RotateCcw /> Play again</Button>
          <Button size="lg" variant="outline" className="h-14 text-lg" onClick={() => reset(null)}>Choose another game</Button>
        </div>
      </main>
    );
  }

  const scene = game.scenes[step];
  if (!scene) return null;
  if (levelBreak) return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8"><div className="rounded-2xl border-2 border-primary/50 bg-card p-6 text-center">
      <Trophy className="mx-auto size-14 text-primary" />
      <h1 className="mt-2 font-display text-3xl font-bold">Level {quizLevel - 1} complete!</h1>
      <p className="mt-2 text-lg">Score {score} · Next: {quizLevelConfig(quizLevel).unlock}</p>
      <p className="mt-1 text-muted-foreground">Only {quizLevelConfig(quizLevel).secondsPerQuestion} seconds per question — faster!</p>
      <Button size="lg" className="mt-5 h-14 w-full text-lg" onClick={() => { setLevelBreak(false); setSecondsLeft(quizLevelConfig(quizLevel).secondsPerQuestion); }}>Start level {quizLevel} →</Button>
    </div></main>
  );
  const answered = picked !== null;
  const right = picked === scene.correct;
  const choose = (i: number) => { if (answered) return; setPicked(i); if (i === scene.correct) { setScore((s) => s + quizScore(quizLevel, secondsLeft, streak)); setStreak((s) => s + 1); } else setStreak(0); };

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6">
      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <button onClick={() => reset(null)} className="inline-flex min-w-0 items-center gap-2 text-muted-foreground"><ArrowLeft className="size-4 shrink-0" /><span className="truncate">{game.emoji} {game.title}</span></button>
        <div className="shrink-0 rounded-full bg-primary/15 px-4 py-1 font-bold text-primary">⭐ {score} points</div>
      </div>
      <p className="text-sm text-muted-foreground">Level {quizLevel} of {QUIZ_MAX_LEVEL} · Scene {(step % 3) + 1} of 3 · ⏱️ {secondsLeft}s{streak > 1 ? ` · 🔥 streak ${streak}` : ""}</p>
      <div className="mt-2 aspect-video overflow-hidden rounded-2xl border bg-secondary">
        <img key={scene.image} src={sceneImage(scene.image)} alt={scene.text} className="size-full object-cover" loading="eager" />
      </div>
      <h1 className="mt-4 font-display text-2xl font-bold">{scene.text}</h1>
      <div className="mt-4 space-y-3">
        {scene.options.map((o, i) => {
          const state = !answered ? "" : i === scene.correct ? "border-green-500 bg-green-500/15" : i === picked ? "border-red-500 bg-red-500/15" : "opacity-60";
          return (
            <button key={o} onClick={() => choose(i)} disabled={answered}
              className={`flex w-full items-center gap-4 rounded-2xl border-2 bg-card p-4 text-left text-lg transition hover:border-primary ${state}`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground">{"ABC"[i]}</span>
              <span className="min-w-0">{o}</span>
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`mt-5 rounded-2xl border-2 p-5 ${right ? "border-green-500 bg-green-500/10" : "border-red-500 bg-red-500/10"}`}>
          <p className="font-display text-2xl font-bold">{right ? `🎉 Well done! You survived! +${quizScore(quizLevel, secondsLeft, Math.max(0, streak - 1))} points` : picked === -1 ? "⏱️ Time up! Faster next level." : "❌ Wrong! This could cost your life."}</p>
          {!right && <p className="mt-2 text-lg">The right answer was: <b>{scene.options[scene.correct]}</b></p>}
          <p className="mt-2 text-lg">{scene.why}</p>
          <Button size="lg" className="mt-4 h-14 w-full text-lg" onClick={() => { const next = step + 1; setStep(next); setPicked(null); setSecondsLeft(quizLevelConfig(Math.min(QUIZ_MAX_LEVEL, Math.floor(next / 3) + 1)).secondsPerQuestion); if (next > 0 && next % 3 === 0 && next < game.scenes.length) setLevelBreak(true); }}>
            {(step + 1) % 3 === 0 && step + 1 < game.scenes.length ? "Level complete →" : step + 1 < game.scenes.length ? "Next scene →" : "See my score 🏆"}
          </Button>
        </div>
      )}
    </main>
  );
}
