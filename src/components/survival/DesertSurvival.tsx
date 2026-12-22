import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  createDesertLevel, desertGoals, desertScore, desertText, moveDesert, tileAt,
  DESERT_MAX_LEVEL, type DesertState,
} from "@/lib/desert-survival";

const BEST_KEY = "nqai_desert_best_level";
const TW = 64, TH = 32; // isometric tile size

function drawWorld(ctx: CanvasRenderingContext2D, s: DesertState, w: number, h: number, time: number) {
  ctx.clearRect(0, 0, w, h);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#7dd3fc"); sky.addColorStop(0.45, "#fde68a"); sky.addColorStop(1, "#f59e0b");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.font = "34px serif"; ctx.fillText("☀️", w - 52, 44);
  const iso = (x: number, y: number, z = 0) => ({
    sx: w / 2 + ((x - s.player.x) - (y - s.player.y)) * (TW / 2),
    sy: h / 2 + ((x - s.player.x) + (y - s.player.y)) * (TH / 2) - z,
  });
  const diamond = (x: number, y: number, z: number, fill: string) => {
    const c = iso(x, y, z);
    ctx.beginPath();
    ctx.moveTo(c.sx, c.sy - TH / 2); ctx.lineTo(c.sx + TW / 2, c.sy);
    ctx.lineTo(c.sx, c.sy + TH / 2); ctx.lineTo(c.sx - TW / 2, c.sy);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = "rgba(120,72,20,0.18)"; ctx.stroke();
    return c;
  };
  const side = (x: number, y: number, z: number, fill: string) => { // 2.5D depth faces
    if (z <= 0) return;
    const c = iso(x, y, z), b = iso(x, y, 0);
    ctx.beginPath();
    ctx.moveTo(c.sx - TW / 2, c.sy); ctx.lineTo(c.sx, c.sy + TH / 2);
    ctx.lineTo(b.sx, b.sy + TH / 2); ctx.lineTo(b.sx - TW / 2, b.sy);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(c.sx + TW / 2, c.sy); ctx.lineTo(c.sx, c.sy + TH / 2);
    ctx.lineTo(b.sx, b.sy + TH / 2); ctx.lineTo(b.sx + TW / 2, b.sy);
    ctx.closePath(); ctx.fillStyle = fill; ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
  };
  const heightOf = (x: number, y: number) => {
    const t = tileAt(s, x, y);
    return t === "peak" ? 54 : t === "mountain" ? 30 : t === "tree" ? 10 : 0;
  };
  // tiles back-to-front
  for (let sum = 0; sum <= s.width + s.height - 2; sum++)
    for (let x = 0; x < s.width; x++) {
      const y = sum - x;
      if (y < 0 || y >= s.height) continue;
      const t = tileAt(s, x, y), z = heightOf(x, y);
      const wave = Math.sin(time / 450 + x + y) * 2;
      const fill = t === "sea" ? ((x + y) % 2 ? "#0284c7" : "#0ea5e9")
        : t === "peak" ? "#e7e5e4" : t === "mountain" ? "#a8a29e"
        : t === "grass" || t === "tree" ? ((x + y) % 2 ? "#65a30d" : "#84cc16")
        : t === "shore" ? "#fcd34d"
        : (x + y) % 2 ? "#fbbf24" : "#f59e0b";
      side(x, y, z, t === "peak" || t === "mountain" ? "#78716c" : "#b45309");
      diamond(x, y, z + (t === "sea" ? wave : 0), fill);
    }
  // sprites back-to-front with shadows
  type Sprite = { x: number; y: number; z: number; icon: string; size: number };
  const sprites: Sprite[] = [];
  sprites.push({ ...s.tree, z: 10, icon: "🌴", size: 52 });
  sprites.push({ ...s.peak, z: 54, icon: "🚩", size: 34 });
  sprites.push({ ...s.raftSite, z: 0, icon: s.raftBuilt ? "⛵" : "🔨", size: 36 });
  sprites.push({ ...s.shelterSite, z: 0, icon: s.shelterBuilt ? "⛺" : "🔨", size: 38 });
  sprites.push({ ...s.camp, z: 0, icon: "🏕️", size: 44 });
  for (const p of s.pickups) if (!p.taken)
    sprites.push({ x: p.x, y: p.y, z: heightOf(p.x, p.y), icon: p.kind === "water" ? "💧" : p.kind === "food" ? "🍞" : "🪵", size: 30 });
  for (const p of s.people) if (!p.rescued)
    sprites.push({ x: p.x, y: p.y, z: heightOf(p.x, p.y), icon: "🆘", size: 34 });
  for (const hz of s.hazards) sprites.push({ x: hz.x, y: hz.y, z: heightOf(hz.x, hz.y), icon: "🦂", size: 26 });
  const onSea = tileAt(s, s.player.x, s.player.y) === "sea";
  sprites.push({ ...s.player, z: heightOf(s.player.x, s.player.y), icon: onSea ? "⛵" : "🚶", size: 42 });
  sprites.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const sp of sprites) {
    const c = iso(sp.x, sp.y, sp.z);
    ctx.beginPath();
    ctx.ellipse(c.sx, c.sy + 4, sp.size * 0.34, sp.size * 0.13, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fill();
    ctx.font = `${sp.size}px serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText(sp.icon, c.sx, c.sy + 6);
  }
}

export function DesertSurvival({ onExit }: { onExit: () => void }) {
  const { lang } = useLanguage();
  const t = desertText(lang);
  const [state, setState] = useState<DesertState>(() => createDesertLevel(1));
  const [total, setTotal] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => { // render loop (sea animation), DPR-aware
    let raf = 0;
    const draw = (time: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(rect.width * dpr)) {
          canvas.width = Math.round(rect.width * dpr);
          canvas.height = Math.round(rect.height * dpr);
        }
        const ctx = canvas.getContext("2d");
        if (ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawWorld(ctx, stateRef.current, rect.width, rect.height, time); }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const move = useCallback((dx: number, dy: number) => {
    setState((s) => {
      const next = moveDesert(s, dx, dy);
      if (next.status === "won" && s.status === "playing") {
        setTotal((v) => v + desertScore(next));
        try {
          const best = Number(localStorage.getItem(BEST_KEY) ?? 0);
          if (next.level > best) localStorage.setItem(BEST_KEY, String(next.level));
        } catch { /* storage blocked */ }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d: Record<string, [number, number]> = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      };
      const dir = d[e.key];
      if (dir) { e.preventDefault(); move(dir[0], dir[1]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  const goals = desertGoals(state);
  const rescued = state.people.filter((p) => p.rescued).length;
  const goalRows: [boolean, string][] = [
    [goals.water, `💧 ${t.goalWater}`], [goals.food, `🍞 ${t.goalFood}`],
    [goals.tree, `🌴 ${t.goalTree}`], [goals.mountain, `⛰️ ${t.goalMountain}`],
    [goals.raft, `⛵ ${t.goalRaft}`], [goals.sea, `🌊 ${t.goalSea}`],
    [goals.shelter, `⛺ ${t.goalShelter}`],
    [goals.rescue, `🆘 ${t.goalRescue} (${rescued}/${state.people.length})`],
    [goals.camp, `🏕️ ${t.goalCamp}`],
  ];
  const eventText = state.lastEvent ? t.events[state.lastEvent] : "";

  return (
    <div className="px-4 py-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <button onClick={onExit} className="inline-flex items-center gap-2 text-muted-foreground">
          <ArrowLeft className="size-4" /> 🏜️ {t.title}
        </button>
        <div className="rounded-full bg-primary/15 px-4 py-1 font-bold text-primary">
          {t.level} {state.level}/{DESERT_MAX_LEVEL} · ⭐ {total}
        </div>
      </div>
      <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold">
        {goalRows.map(([done, label]) => (
          <span key={label} className={done ? "text-green-600 line-through" : ""}>{done ? "✅" : "⬜"} {label}</span>
        ))}
      </div>
      <div className="mb-1 flex justify-between text-sm text-muted-foreground">
        <span>❤️ {t.health}: {state.health}</span>
        <span>🪵 {t.wood}: {state.wood}</span>
        <span>{t.steps}: {state.steps}</span>
      </div>
      <div className="mb-3 h-3 overflow-hidden rounded-full bg-secondary">
        <div className={`h-full transition-all ${state.health > 35 ? "bg-green-500" : "bg-red-500"}`} style={{ width: `${state.health}%` }} />
      </div>
      {eventText && <p className="mb-3 rounded-lg bg-amber-500/15 p-3 font-semibold" aria-live="polite">{eventText}</p>}

      <canvas
        ref={canvasRef}
        className="h-[52vh] w-full touch-none select-none rounded-2xl border-2 border-amber-600/40"
        onTouchStart={(e) => { const p = e.touches[0]; if (p) touch.current = { x: p.clientX, y: p.clientY }; }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const p = e.changedTouches[0]; if (!p) return;
          const dx = p.clientX - touch.current.x, dy = p.clientY - touch.current.y;
          touch.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx), 0); else move(0, Math.sign(dy));
        }}
      />
      <p className="mt-2 text-center text-sm text-muted-foreground">{t.hint}</p>

      {state.status === "playing" ? (
        <div className="mx-auto mt-3 grid w-44 grid-cols-3 gap-2">
          <span /><Button size="lg" className="h-14" aria-label="Up" onClick={() => move(0, -1)}><ArrowUp /></Button><span />
          <Button size="lg" className="h-14" aria-label="Left" onClick={() => move(-1, 0)}><ArrowLeft /></Button>
          <Button size="lg" className="h-14" aria-label="Down" onClick={() => move(0, 1)}><ArrowDown /></Button>
          <Button size="lg" className="h-14" aria-label="Right" onClick={() => move(1, 0)}><ArrowRight /></Button>
        </div>
      ) : (
        <div className="mx-auto mt-5 max-w-md rounded-2xl border-2 border-primary/50 bg-card p-6 text-center">
          <Trophy className="mx-auto size-12 text-primary" />
          <p className="mt-2 font-display text-2xl font-bold">{state.status === "won" ? t.won : t.lost}</p>
          {state.status === "won" && <p className="mt-1 text-lg">{t.score}: {total}</p>}
          {state.status === "won" && state.level >= DESERT_MAX_LEVEL && <p className="mt-1 font-semibold">{t.allLevels}</p>}
          <div className="mt-4 grid gap-2">
            {state.status === "won" && state.level < DESERT_MAX_LEVEL && (
              <Button size="lg" className="h-14 text-lg" onClick={() => setState(createDesertLevel(state.level + 1))}>{t.nextLevel}</Button>
            )}
            <Button size="lg" variant="outline" className="h-12" onClick={() => {
              if (state.status === "won") { setTotal(0); setState(createDesertLevel(1)); }
              else setState(createDesertLevel(state.level));
            }}><RotateCcw /> {t.playAgain}</Button>
            <Button size="lg" variant="outline" className="h-12" onClick={onExit}>{t.chooseAnother}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
