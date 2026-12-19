import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Crosshair, Heart, Pause, Play, RotateCcw, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createShooter, stepShooter, shooterLevelConfig, MAX_LEVEL, type Shooter, type ShooterInput } from '@/lib/pixel-shooter';
import { GameAudio, type Sfx } from '@/lib/game-audio';

const W = 320, H = 180, GROUND = 150;
// 16-bit palette (pixel art colors live with the sprite data, drawn only inside the canvas).
const P: Record<string, string> = { k: '#101018', s: '#e8b48a', g: '#3f6b2a', G: '#6c9a3c', b: '#5a3a1e', r: '#c8242c', w: '#f2f2f2', m: '#7c8794', M: '#b8c2cc', y: '#f6c90e', c: '#38d6e6', o: '#ff8a1c' };
const HERO = [
  ['....kkkk....', '...kGGGGk...', '...kssssk...', '...ksksk....', '....kssk....', '..kgggggk...', '.kggGggMMMMk', '.kgsgggkkkk.', '..kgggggk...', '...kbbbk....', '...kg.gk....', '..kgk.kgk...', '..kkk.kkk...'],
  ['....kkkk....', '...kGGGGk...', '...kssssk...', '...ksksk....', '....kssk....', '..kgggggk...', '.kggGggMMMMk', '.kgsgggkkkk.', '..kgggggk...', '...kbbbk....', '..kgk.kg....', '.kgk...kgk..', '.kkk...kkk..'],
];
const BOT = ['...kkkk...', '..kMMMMk..', '..kMrrMk..', '..kMMMMk..', '.kmmmmmmk.', 'kmMmmmmMmk', 'kmkmmmmkmk', '..kmmmmk..', '..km..mk..', '.kkk..kkk.'];

function sprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, flip: boolean, scale = 2) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => { const c = P[ch]; if (!c) return; ctx.fillStyle = c; ctx.fillRect(Math.round(x + (flip ? row.length - 1 - i : i) * scale), Math.round(y + j * scale), scale, scale); }));
}

function draw(ctx: CanvasRenderingContext2D, s: Shooter) {
  const length = shooterLevelConfig(s.level).length;
  const cam = Math.max(0, Math.min(length - W + 60, s.x - 110));
  ctx.fillStyle = '#1a2230'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2a3a50'; ctx.fillRect(0, 10, W, 6);
  for (let i = -1; i < 8; i++) { // corridor doors with hazard stripes, parallax 0.6
    const x = i * 60 - ((cam * .6) % 60);
    ctx.fillStyle = '#3c4a5e'; ctx.fillRect(x, 22, 56, 100);
    ctx.fillStyle = '#121822'; ctx.fillRect(x + 8, 34, 40, 82);
    for (let k = 0; k < 82; k += 8) { ctx.fillStyle = (k / 8) % 2 ? '#f6c90e' : '#101018'; ctx.fillRect(x + 8, 34 + k, 4, 8); ctx.fillRect(x + 44, 34 + k, 4, 8); }
    ctx.fillStyle = (i + Math.floor(cam / 60)) % 3 ? '#38d6e6' : '#c8242c'; ctx.fillRect(x + 22, 26, 12, 4);
  }
  ctx.fillStyle = '#4a5a70'; ctx.fillRect(0, 122, W, 10); ctx.fillStyle = '#2b3646'; for (let x = -(cam % 16); x < W; x += 16) ctx.fillRect(x, 124, 8, 6);
  ctx.fillStyle = '#8e99a6'; ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = '#6b7684'; for (let x = -(cam % 24); x < W; x += 24) { ctx.fillRect(x, GROUND, 1, H - GROUND); ctx.fillRect(x, GROUND + 14, 24, 1); }
  // exit flag
  const fx = length - cam; if (fx < W + 10) { ctx.fillStyle = '#c8c8c8'; ctx.fillRect(fx, GROUND - 50, 2, 50); ctx.fillStyle = '#3fe07a'; ctx.fillRect(fx + 2, GROUND - 50, 18, 10); }
  for (const p of s.pickups) if (!p.taken) { const x = p.x - cam; if (x < -10 || x > W) continue; ctx.fillStyle = '#101018'; ctx.fillRect(x - 5, GROUND - 11, 10, 10); ctx.fillStyle = p.kind === 'med' ? '#f2f2f2' : p.kind === 'shield' ? '#38d6e6' : p.kind === 'star' ? '#ff8a1c' : '#f6c90e'; ctx.fillRect(x - 4, GROUND - 10, 8, 8); if (p.kind === 'med') { ctx.fillStyle = '#c8242c'; ctx.fillRect(x - 1, GROUND - 9, 2, 6); ctx.fillRect(x - 3, GROUND - 7, 6, 2); } }
  for (const e of s.enemies) { const x = e.x - cam; if (x < -30 || x > W + 30) continue;
    if (e.dead) { const r = 4 + e.dead * 30; ctx.fillStyle = '#ff8a1c'; ctx.fillRect(x - r / 2, GROUND - 12 - r / 2, r, r); ctx.fillStyle = '#f6c90e'; ctx.fillRect(x - r / 4, GROUND - 12 - r / 4, r / 2, r / 2); }
    else { const kind = e.kind ?? 'walker'; const scale = kind === 'tank' ? 3 : 2;
      sprite(ctx, BOT, x - 10 * scale / 2, GROUND - e.y - 10 * scale + (Math.floor(s.time * 6 + e.id) % 2), e.dir > 0, scale);
      if (kind !== 'walker') { ctx.fillStyle = kind === 'runner' ? '#f6c90e' : kind === 'shooter' ? '#c8242c' : kind === 'tank' ? '#ff8a1c' : '#38d6e6'; ctx.fillRect(x - 3, GROUND - e.y - 10 * scale - 5, 6, 3); } } }
  for (const b of s.bullets) { ctx.fillStyle = b.enemy ? '#c8242c' : '#f6c90e'; ctx.fillRect(b.x - cam - 2, GROUND - b.y - 1, 5, 2); }
  if (s.hurt <= 0 || Math.floor(s.time * 14) % 2) {
    const frame = s.y > 0 ? 1 : Math.floor(s.x / 10) % 2;
    sprite(ctx, HERO[frame] ?? HERO[0] ?? [], s.x - cam - 12, GROUND - 26 - s.y, s.facing < 0);
    if (s.fireCd > .15) { ctx.fillStyle = '#fff3a0'; ctx.fillRect(s.x - cam + (s.facing > 0 ? 12 : -16), GROUND - 13 - s.y, 4, 3); }
  }
  // HUD
  ctx.fillStyle = '#000a'; ctx.fillRect(0, 0, W, 10); ctx.fillStyle = '#f6c90e'; ctx.font = '8px monospace'; ctx.fillText(`SCORE ${String(s.score).padStart(6, '0')}`, 4, 8); ctx.fillStyle = '#3fe07a'; ctx.fillText(`LV ${s.level}`, 206, 8);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < s.hp ? '#c8242c' : '#3a3a3a'; ctx.fillRect(W - 60 + i * 11, 2, 9, 6); }
  if (s.shield) { ctx.strokeStyle = '#38d6e6'; ctx.strokeRect(s.x - cam - 14, GROUND - s.y - 28, 28, 28); }
  ctx.fillStyle = '#38d6e6'; ctx.fillRect(110, 3, (s.x / length) * 90, 4); ctx.strokeStyle = '#38d6e6'; ctx.strokeRect(110.5, 2.5, 90, 5);
}

export function PixelShooter({ onExit }: { onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), state = useRef(createShooter()), input = useRef<ShooterInput>({ left: false, right: false, jump: false, fire: false });
  const paused = useRef(false), audio = useRef<GameAudio | null>(null);
  const [status, setStatus] = useState<Shooter['status']>('ready'), [pause, setPause] = useState(false), [muted, setMuted] = useState(false), [result, setResult] = useState({ score: 0, kills: 0, level: 1 });
  const sound = () => (audio.current ??= new GameAudio());
  const begin = (level = 1, score = 0) => { state.current = createShooter(level, score); state.current.status = 'running'; paused.current = false; setPause(false); setStatus('running'); sound().unlock(); sound().startAmbient('shooter'); };
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d'); if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000; last = now; const s = state.current;
      if (!paused.current) { stepShooter(s, input.current, dt); input.current.jump = false; }
      for (const ev of s.events.splice(0)) audio.current?.play((ev === 'hurt' ? 'hit' : ev) as Sfx);
      if (s.status === 'won' || s.status === 'over') { setStatus(s.status); setResult({ score: s.score, kills: s.kills, level: s.level }); audio.current?.stopAmbient(); }
      draw(ctx, s); raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const keys: Record<string, keyof ShooterInput> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyJ: 'fire', KeyK: 'fire', KeyF: 'fire' };
    const key = (down: boolean) => (e: KeyboardEvent) => { const k = keys[e.code]; if (!k) return; e.preventDefault(); if (k === 'jump') { if (down && !e.repeat) input.current.jump = true; } else input.current[k] = down; };
    const kd = key(true), ku = key(false);
    const blur = () => { if (state.current.status === 'running') { paused.current = true; setPause(true); } };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); audio.current?.dispose(); audio.current = null; };
  }, []);
  const hold = (k: 'left' | 'right' | 'fire') => ({
    onPointerDown: (e: PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); input.current[k] = true; },
    onPointerUp: () => { input.current[k] = false; }, onPointerCancel: () => { input.current[k] = false; }, onPointerLeave: () => { input.current[k] = false; },
  });
  const running = status === 'running' && !pause;
  return <div className="w-full select-none">
    <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><div className="min-w-0"><p className="text-xs font-bold uppercase text-primary">16-bit arcade</p><h1 className="truncate font-display text-xl font-bold">💥 Pixel Commando</h1></div>
      <div className="mr-12 flex shrink-0 gap-1"><Button variant="outline" size="icon" aria-label={muted ? 'Turn sound on' : 'Mute sound'} onClick={() => { const n = !muted; setMuted(n); sound().unlock(); sound().setMuted(n); }}>{muted ? <VolumeX/> : <Volume2/>}</Button>
        <Button variant="outline" size="icon" disabled={status !== 'running'} aria-label={pause ? 'Resume game' : 'Pause game'} onClick={() => { paused.current = !paused.current; setPause(paused.current); }}>{pause ? <Play/> : <Pause/>}</Button>
        <Button variant="ghost" size="icon" aria-label="Leave game" onClick={onExit}><X/></Button></div></header>
    <div className="relative w-full bg-background">
      <canvas ref={canvas} width={W} height={H} className="block aspect-video w-full" style={{ imageRendering: 'pixelated' }} aria-label="Pixel Commando game screen"/>
      {(!running) && <div className="absolute inset-0 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm"><div className="text-center">
        <Trophy className="mx-auto mb-2 size-9 text-accent"/>
        <h2 className="font-display text-2xl font-bold">{pause ? 'Paused' : status === 'won' ? (result.level < MAX_LEVEL ? `Level ${result.level} complete!` : 'All levels complete!') : status === 'over' ? 'Game over' : 'Pixel Commando'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{status === 'ready' ? `${MAX_LEVEL} levels — faster every level, new robots & weapons unlock. Reach the green flag.` : pause ? 'Take a breath, soldier.' : `Level ${result.level} · Score ${result.score} · ${result.kills} robots${status === 'won' && result.level < MAX_LEVEL ? ` · New: ${shooterLevelConfig(result.level + 1).unlock}` : ''}`}</p>
        <Button className="mt-4 h-12" onClick={pause ? () => { paused.current = false; setPause(false); } : status === 'won' && result.level < MAX_LEVEL ? () => begin(result.level + 1, result.score) : () => begin()}>{status === 'ready' || pause || (status === 'won' && result.level < MAX_LEVEL) ? <Play/> : <RotateCcw/>}{pause ? 'Resume' : status === 'ready' ? 'Start mission' : status === 'won' && result.level < MAX_LEVEL ? `Start level ${result.level + 1}` : 'Play again'}</Button>
      </div></div>}
    </div>
    <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] items-center gap-2 px-3 py-4 touch-none">
      <Button className="size-16 p-0" variant="outline" aria-label="Move left" {...hold('left')}><ArrowLeft/></Button>
      <Button className="size-16 p-0" variant="outline" aria-label="Move right" {...hold('right')}><ArrowRight/></Button>
      <span className="flex items-center justify-center gap-1 text-sm text-muted-foreground"><Heart className="size-4 text-destructive"/>Hold to move</span>
      <Button className="size-16 p-0" variant="secondary" aria-label="Jump" onPointerDown={() => { input.current.jump = true; }}><ArrowUp/></Button>
      <Button className="size-16 p-0" aria-label="Fire" {...hold('fire')}><Crosshair/></Button>
    </div>
    <p className="px-4 pb-4 text-xs text-muted-foreground">Keyboard: arrows/A-D move, W or Space jump, J or F fire. Cartoon robots only — fictional arcade game.</p>
  </div>;
}
