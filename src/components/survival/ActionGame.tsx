import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Coins, HandHeart, Heart, Pause, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GAMES, type GameMode } from '@/lib/survival-game';
import { createRunner, continueLevel, runnerAction, runnerLevelConfig, stepRunner, swipeAction, RUNNER_TIPS, type Runner, type RunnerAction } from '@/lib/survival-runner';
import type { Palette } from './SurvivalScene';
import { RunnerScene } from './RunnerScene';
import { GameAudio } from '@/lib/game-audio';

const TOKEN_KEYS = ['ground','grass','road','roadLine','line','wall','roof','safe','danger','fire','water','paper','wood','metal','smoke','sky','fog','window'] as const;
const BEST_KEY = 'nqai-survival-runner-best-v1';
const snapshot = (s: Runner) => ({ shield: s.shield, magnet: Math.ceil(s.magnet), star: Math.ceil(s.star), unlock: runnerLevelConfig(s.level).unlock, level: s.level, distance: Math.floor(s.distance), health: s.health, coins: s.coins, rescued: s.rescued, score: s.score, best: s.best, status: s.status, tip: RUNNER_TIPS[s.mode][Math.floor(s.distance / 100) % 3] });
declare global { interface Window { __runner?: { state: Runner; action: (name: RunnerAction) => void; sim: (seconds: number) => void } } }

export function ActionGame({ mode, onExit }: { mode: GameMode; onExit: () => void }) {
  const wrap = useRef<HTMLDivElement>(null), state = useRef(createRunner(mode)), paused = useRef(false), touch = useRef<{ x: number; y: number; id: number } | null>(null);
  const [hud, setHud] = useState(() => snapshot(state.current)), [pause, setPause] = useState(false), [ready, setReady] = useState(false), [palette, setPalette] = useState<Palette | null>(null);
  const audio = useRef<GameAudio | null>(null), [muted, setMuted] = useState(false);
  const sound = () => (audio.current ??= new GameAudio());
  const refresh = () => setHud(snapshot(state.current));
  const act = (action: RunnerAction) => { if (!paused.current && state.current.status === 'running') { runnerAction(state.current, action); sound().play(action === 'left' || action === 'right' ? 'lane' : action); } refresh(); };
  const nextLevel = () => { continueLevel(state.current); sound().play('rescue'); refresh(); };
  const start = () => { sound().unlock(); sound().startAmbient(mode); state.current.status = 'running'; refresh(); };
  const restart = () => { state.current = createRunner(mode, state.current.best); state.current.status = 'running'; paused.current = false; setPause(false); sound().unlock(); sound().startAmbient(mode); refresh(); };
  const togglePause = () => { paused.current = !paused.current; setPause(paused.current); sound().setMuted(paused.current || muted); };
  const toggleMute = () => { const next = !muted; setMuted(next); sound().unlock(); sound().setMuted(next); };
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const styles = getComputedStyle(el), colors = {} as Palette;
    for (const key of TOKEN_KEYS) colors[key] = styles.getPropertyValue(`--game-${key.replace(/[A-Z]/g, l => `-${l.toLowerCase()}`)}`).trim();
    setPalette(colors);
    try { const best = Number(localStorage.getItem(BEST_KEY)); state.current.best = Number.isFinite(best) && best > 0 ? best : 0; } catch { /* Storage can be unavailable. */ }
    const down = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return;
      const actions: Record<string, RunnerAction> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'slide', KeyS: 'slide' };
      const action = actions[event.code]; if (action) { event.preventDefault(); if (!event.repeat) act(action); }
    };
    const blur = () => { if (state.current.status === 'running') { paused.current = true; setPause(true); audio.current?.setMuted(true); } };
    const visibility = () => { if (document.hidden) blur(); };
    window.addEventListener('keydown', down); window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility);
    if (import.meta.env.DEV) window.__runner = { get state() { return state.current; }, action: act, sim: seconds => { if (!paused.current) for (let i = 0; i < seconds * 60; i++) stepRunner(state.current, 1 / 60); refresh(); } };
    let saved = state.current.best, last = { coins: 0, rescued: 0, health: 3, status: 'ready' as Runner['status'], step: 0 };
    const timer = window.setInterval(() => { refresh();
      const s = state.current, a = audio.current;
      if (a) { if (s.coins > last.coins) a.play('coin'); if (s.rescued > last.rescued) a.play('rescue'); if (s.health < last.health) a.play('hit'); if (s.status === 'over' && last.status !== 'over') { a.play('over'); a.stopAmbient(); }
        if (s.status === 'running' && !paused.current && s.jump <= 0 && ++last.step % 2 === 0) a.play('step'); }
      last = { ...last, coins: s.coins, rescued: s.rescued, health: s.health, status: s.status }; if (saved !== state.current.best) { saved = state.current.best; try { localStorage.setItem(BEST_KEY, String(saved)); } catch { /* Local score only. */ } } }, 120);
    return () => { try { localStorage.setItem(BEST_KEY, String(state.current.best)); } catch { /* Local score only. */ } audio.current?.dispose(); audio.current = null; window.clearInterval(timer); window.removeEventListener('keydown', down); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility); delete window.__runner; };
  }, [mode]);
  const game = GAMES.find(g => g.id === mode);
  const disabled = pause || hud.status !== 'running';
  return <div className="survival-world w-full">
    <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><div className="min-w-0"><p className="text-xs font-bold uppercase text-primary">Disaster City</p><h1 className="truncate font-display text-xl font-bold">{game?.emoji} {game?.title} · Endless Rescue</h1></div><div className="mr-12 flex shrink-0 gap-1"><Button variant="outline" size="icon" aria-label={muted ? 'Turn sound on' : 'Mute sound'} onClick={toggleMute}>{muted ? <VolumeX/> : <Volume2/>}</Button><Button variant="outline" size="icon" disabled={hud.status !== 'running'} aria-label={pause ? 'Resume game' : 'Pause game'} onClick={togglePause}>{pause ? <Play/> : <Pause/>}</Button><Button variant="ghost" size="icon" aria-label="Leave game" onClick={onExit}><X/></Button></div></header>
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm font-bold" aria-label="Game status"><span className="text-primary">Level {hud.level}</span><span>{hud.distance} m</span><span className="flex items-center gap-1 text-destructive"><Heart className="size-4"/> {hud.health}</span><span className="flex items-center gap-1 text-accent"><Coins className="size-4"/> {hud.coins}</span><span className="flex items-center gap-1 text-primary"><HandHeart className="size-4"/> {hud.rescued}</span><span>Score {hud.score}</span>{hud.shield && <span>🛡️ Shield</span>}{hud.magnet > 0 && <span>🧲 {hud.magnet}s</span>}{hud.star > 0 && <span>⭐ {hud.star}s</span>}</div>
    <div ref={wrap} data-scene-ready={ready ? 'true' : undefined} className="survival-stage relative w-full touch-none overflow-hidden bg-background" onPointerDown={e => { if (e.target instanceof HTMLElement && e.target.closest('button')) return; touch.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={e => { const t = touch.current; touch.current = null; if (!t || t.id !== e.pointerId) return; const action = swipeAction(e.clientX - t.x, e.clientY - t.y); if (action) act(action); }} onPointerCancel={() => { touch.current = null; }}>
      {palette && <RunnerScene state={state} paused={paused} palette={palette} onReady={() => setReady(true)}/>}
      {(!ready || pause || hud.status !== 'running') && <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm"><div className="max-w-sm text-center"><Trophy className="mx-auto mb-3 size-10 text-accent"/><h2 className="font-display text-3xl font-bold">{!ready ? 'Preparing city…' : pause ? 'Paused' : hud.status === 'levelup' ? `Level ${hud.level - 1} complete!` : hud.status === 'over' ? 'Run complete' : 'Endless Rescue'}</h2>{ready && <><p className="mt-3 text-primary">{hud.status === 'levelup' ? `+100 bonus · Health refilled · Faster! New: ${hud.unlock}` : hud.status === 'over' ? `Reached level ${hud.level} · ${hud.distance} m · ${hud.coins} coins · ${hud.rescued} rescued` : `Run. Rescue. Survive. Level up every 300 m — faster each level, new pickups unlock.`}</p><p className="mt-2 text-sm text-muted-foreground">Best {hud.best}{hud.status === 'over' ? ` · Score ${hud.score}` : ''}</p><Button className="mt-5 h-14" size="lg" onClick={pause ? togglePause : hud.status === 'levelup' ? nextLevel : hud.status === 'over' ? restart : start}>{hud.status === 'over' ? <RotateCcw/> : <Play/>}{pause ? 'Resume' : hud.status === 'levelup' ? `Start level ${hud.level}` : hud.status === 'over' ? 'Run again' : 'Start run'}</Button></>}</div></div>}
    </div>
    <p className="min-h-14 border-b border-border px-4 py-3 text-sm" aria-live="polite"><span className="font-bold text-primary">Survival tip · </span>{hud.tip}</p>
    <div className="grid grid-cols-4 gap-2 px-3 py-3"><Button className="h-16 p-0" variant="outline" aria-label="Change lane left" title="Change lane left" disabled={disabled} onClick={() => act('left')}><ArrowLeft/></Button><Button className="h-16" aria-label="Jump" title="Jump" disabled={disabled} onClick={() => act('jump')}><ArrowUp/>Jump</Button><Button className="h-16" variant="secondary" aria-label="Slide" title="Slide" disabled={disabled} onClick={() => act('slide')}><ArrowDown/>Slide</Button><Button className="h-16 p-0" variant="outline" aria-label="Change lane right" title="Change lane right" disabled={disabled} onClick={() => act('right')}><ArrowRight/></Button></div>
    <p className="px-4 pb-4 text-xs text-muted-foreground">Fictional arcade game, not emergency training. Follow local emergency services; never enter floodwater or return to danger to attempt a rescue.</p>
  </div>;
}
