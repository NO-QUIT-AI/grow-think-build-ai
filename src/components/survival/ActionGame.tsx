import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GameMode } from "@/lib/survival-game";
import { LEVELS, damage, finalScore, key, type Pos } from "@/lib/survival-action";

type Status = "intro" | "play" | "won" | "lost";
const TIME = 75;

function parse(map: string[]) {
  let player: Pos = { x: 1, y: 1 }; const people: Pos[] = []; let item: Pos | null = null; const tables = new Set<string>(); let lift: Pos | null = null; let start: Pos | null = null;
  map.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === "P") player = { x, y }; if (c === "H") people.push({ x, y }); if (c === "I") item = { x, y };
    if (c === "T") tables.add(key({ x, y })); if (c === "L") lift = { x, y }; if (c === "F") start = { x, y };
  }));
  return { player, people, item: item as Pos | null, tables, lift: lift as Pos | null, start: start as Pos | null };
}

export function ActionGame({ mode, onExit }: { mode: GameMode; onExit: () => void }) {
  const L = LEVELS[mode];
  const W = L.map[0]!.length, Hh = L.map.length;
  const init = useRef(parse(L.map)).current;
  const [status, setStatus] = useState<Status>("intro");
  const [player, setPlayer] = useState<Pos>(init.player);
  const [people, setPeople] = useState<Pos[]>(init.people);
  const [followers, setFollowers] = useState(0);
  const [rescued, setRescued] = useState(0);
  const [hasItem, setHasItem] = useState(false);
  const [health, setHealth] = useState(100);
  const [time, setTime] = useState(TIME);
  const [hazards, setHazards] = useState<Set<string>>(new Set());
  const [warns, setWarns] = useState<Set<string>>(new Set());
  const [blasts, setBlasts] = useState<Set<string>>(new Set());
  const [cover, setCover] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [msg, setMsg] = useState(L.goal);
  const tick = useRef(0);
  const st = useRef({ player, hazards, warns, cover, hasItem, followers });
  st.current = { player, hazards, warns, cover, hasItem, followers };

  const wall = (p: Pos) => L.map[p.y]?.[p.x] === "#" || p.x < 0 || p.y < 0 || p.x >= W || p.y >= Hh;
  const isExit = (p: Pos) => L.map[p.y]?.[p.x] === "E";

  const reset = () => { setPlayer(init.player); setPeople(init.people); setFollowers(0); setRescued(0); setHasItem(false); setHealth(100); setTime(TIME);
    setHazards(new Set(init.start ? [key(init.start)] : [])); setWarns(new Set()); setBlasts(new Set()); setCover(0); setMsg(L.goal); tick.current = 0; setStatus("play"); };

  const move = useCallback((dx: number, dy: number) => {
    if (status !== "play" || st.current.cover > 0) return;
    const n = { x: st.current.player.x + dx, y: st.current.player.y + dy };
    if (wall(n)) return;
    if (mode === "fire" && init.lift && n.x === init.lift.x && n.y === init.lift.y) { setMsg("🚫 Never use the lift in a fire! Lifts stop and fill with smoke. Use the stairs."); return; }
    setPlayer(n);
    setPeople((ps) => { const hit = ps.find((p) => p.x === n.x && p.y === n.y); if (!hit) return ps;
      setFollowers((f) => f + 1); setMsg("🤝 You are helping someone! Take them to safety."); return ps.filter((p) => p !== hit); });
    if (init.item && !st.current.hasItem && n.x === init.item.x && n.y === init.item.y) { setHasItem(true); setMsg(`✅ ${L.itemTip}`); }
    if (isExit(n)) {
      if (st.current.followers > 0) { setRescued((r) => r + st.current.followers); setFollowers(0); }
      setStatus("won");
    }
  }, [status, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const takeCover = () => {
    if (status !== "play") return;
    if (mode === "earthquake" && !init.tables.has(key(st.current.player))) setMsg("⚠️ Find a table first (🪑) and press Hide!");
    setCover(3);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const m: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
      if (m[e.key]) { e.preventDefault(); move(...m[e.key]!); } if (e.key === " ") { e.preventDefault(); takeCover(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });

  useEffect(() => {
    if (status !== "play") return;
    const id = setInterval(() => {
      tick.current++; const t = tick.current; const s = st.current;
      if (t % 2 === 0) setTime((v) => v - 1);
      setCover((c) => Math.max(0, c - 1));
      const floor: Pos[] = []; L.map.forEach((r, y) => [...r].forEach((c, x) => { if (c !== "#" && c !== "E") floor.push({ x, y }); }));
      let hz = new Set(s.hazards);
      // spread hazards
      if (mode === "fire" && t % 4 === 0) { [...hz].forEach((h) => { const [x, y] = h.split(",").map(Number) as [number, number];
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)]!; const n = { x: x + nb[0]!, y: y + nb[1]! }; if (!wall(n) && !isExit(n)) hz.add(key(n)); }); }
      if (mode === "flood" && t % 14 === 0) { const row = Hh - 2 - Math.floor(t / 14) + 1; floor.filter((p) => p.y === row).forEach((p) => hz.add(key(p))); }
      // timed explosions / debris with warning first
      let bl = new Set<string>();
      if ((mode === "war" || mode === "earthquake") && t % 6 === 3) {
        const w = new Set<string>(); const n = mode === "war" ? 2 : 4;
        for (let i = 0; i < n; i++) { const c = floor[Math.floor(Math.random() * floor.length)]!; w.add(key(c));
          if (mode === "war") [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => w.add(key({ x: c.x + a!, y: c.y + b! }))); }
        if (Math.random() < 0.4) w.add(key(s.player));
        setWarns(w); if (mode === "earthquake") { setShaking(true); setMsg("🌍 SHAKING! Hide under a table now!"); } else setMsg("⚠️ Bomb warning! Lie flat now!");
      }
      if ((mode === "war" || mode === "earthquake") && t % 6 === 5) {
        bl = new Set(s.warns); setWarns(new Set()); setShaking(false);
        if (mode === "earthquake") bl.forEach((b) => { if (!init.tables.has(b)) hz.add(b); });
      }
      if (mode === "earthquake" && hz.size > 6) hz = new Set([...hz].slice(-6));
      setHazards(hz); setBlasts(bl);
      const pk = key(s.player); const onTable = init.tables.has(pk); let d = 0;
      if (bl.has(pk) || (mode === "earthquake" && bl.size > 0 && !(s.cover > 0 && onTable))) d += damage(mode, "blast", s.cover > 0, onTable, s.hasItem);
      if (hz.has(pk)) d += damage(mode, "hazard", s.cover > 0, onTable, s.hasItem);
      if (d > 0) setHealth((h) => { const v = h - d; if (v <= 0) setStatus("lost"); return Math.max(0, v); });
    }, 500);
    return () => clearInterval(id);
  }, [status, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (time <= 0 && status === "play") setStatus("lost"); }, [time, status]);

  const cells = [];
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const k = key({ x, y }); const c = L.map[y]![x]; const isP = player.x === x && player.y === y;
    let e = ""; let bg = "bg-secondary/40";
    if (c === "#") bg = "bg-slate-500/60"; if (c === "E") { bg = "bg-green-600/40"; e = mode === "flood" ? "🏠" : mode === "war" ? "🛡️" : "🌳"; }
    if (c === "T") e = "🪑"; if (c === "L") e = "🛗"; if (init.item && !hasItem && init.item.x === x && init.item.y === y) e = L.itemName.split(" ").pop()!;
    if (people.some((p) => p.x === x && p.y === y)) e = "🙋";
    if (hazards.has(k)) { e = L.hazardEmoji; bg = mode === "flood" ? "bg-blue-600/50" : "bg-orange-600/40"; }
    if (warns.has(k)) { bg = "bg-yellow-500/40 animate-pulse"; e = e || L.warnEmoji; }
    if (blasts.has(k)) { e = L.hazardEmoji; bg = "bg-red-600/60"; }
    if (isP) e = cover > 0 ? (mode === "earthquake" ? "🫣" : "🧎") : "🧍";
    cells.push(<div key={k} className={`grid aspect-square place-items-center rounded-sm text-[clamp(14px,4.5vw,28px)] ${bg}`}>{e}{isP && followers > 0 && <span className="absolute text-xs">+{followers}</span>}</div>);
  }

  if (status === "intro") return (
    <div className="rounded-2xl border-2 border-primary/40 bg-card p-6">
      <h2 className="font-display text-2xl font-bold">🎮 {L.title}</h2>
      <p className="mt-2 text-lg">{L.goal}</p>
      <ul className="mt-3 space-y-1 text-muted-foreground">
        <li>⬆️⬇️⬅️➡️ Move with the big arrow buttons (or keyboard).</li>
        <li>🛡️ Press “{L.coverLabel}” to protect yourself.</li>
        <li>🙋 Walk to people to help them — they follow you to safety.</li>
        <li>❤️ Keep your health above zero before time runs out.</li>
      </ul>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Button size="lg" className="h-14 text-lg" onClick={reset}>Start game ▶</Button>
        <Button size="lg" variant="outline" className="h-14 text-lg" onClick={onExit}>Back</Button>
      </div>
    </div>
  );

  if (status !== "play") {
    const won = status === "won"; const score = finalScore(health, rescued, won);
    return (
      <div className={`rounded-2xl border-2 p-6 text-center ${won ? "border-green-500 bg-green-500/10" : "border-red-500 bg-red-500/10"}`}>
        <p className="text-6xl">{won ? "🏆" : "💔"}</p>
        <h2 className="mt-2 font-display text-3xl font-bold">{won ? "You survived!" : "You did not survive"}</h2>
        <p className="mt-2 text-lg">People you helped: <b>{rescued}</b> · Health left: <b>{health}</b></p>
        <p className="mt-2 font-display text-4xl font-bold text-primary">Survival Score: {score}</p>
        {!won && <p className="mt-2 text-lg">{L.goal}</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Button size="lg" className="h-14 text-lg" onClick={reset}>Play again</Button>
          <Button size="lg" variant="outline" className="h-14 text-lg" onClick={onExit}>Back</Button>
        </div>
      </div>
    );
  }

  const pad = "h-16 w-16 text-lg";
  return (
    <div>
      <div className="mb-2 mr-14 grid grid-cols-3 gap-2 text-center font-bold">
        <div className="rounded-xl bg-card p-2"><Heart className="mr-1 inline size-4 text-red-500" />{health}</div>
        <div className="rounded-xl bg-card p-2">⏱ {time}s</div>
        <div className="rounded-xl bg-card p-2">🤝 {rescued + followers}</div>
      </div>
      <p className="mb-2 min-h-12 rounded-xl border bg-card p-2 text-center">{msg}{hasItem && <span className="ml-2">· {L.itemName}</span>}</p>
      <div className={`relative grid gap-0.5 rounded-xl border bg-background p-1 ${shaking ? "animate-[shake_0.15s_infinite]" : ""}`} style={{ gridTemplateColumns: `repeat(${W}, minmax(0, 1fr))` }}>{cells}</div>
      <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-4">
        <div className="grid grid-cols-3 gap-1">
          <span /><Button className={pad} onClick={() => move(0, -1)} aria-label="Up"><ArrowUp /></Button><span />
          <Button className={pad} onClick={() => move(-1, 0)} aria-label="Left"><ArrowLeft /></Button>
          <Button className={pad} variant="outline" onClick={() => move(0, 1)} aria-label="Down"><ArrowDown /></Button>
          <Button className={pad} onClick={() => move(1, 0)} aria-label="Right"><ArrowRight /></Button>
        </div>
        <Button className="h-24 text-lg" variant={cover > 0 ? "secondary" : "default"} onClick={takeCover}><Shield /> {L.coverLabel}</Button>
      </div>
    </div>
  );
}
