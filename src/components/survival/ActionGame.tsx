import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, HandHeart, Shield, Pause, Play, RotateCcw, Swords, Trophy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GAMES, type GameMode } from '@/lib/survival-game';
import { createWorld, stepWorld, rescue, fight, cover, extinguish, nearbyPerson, nearbyEnemy, distance, type World } from '@/lib/survival-world';
import { SurvivalScene, type Palette } from './SurvivalScene';

type Snapshot = { health:number; score:number; rescued:number; total:number; status:World['status']; message:string; inventory:string[]; help:boolean; fight:boolean; cover:boolean; distance:number; player:{x:number;y:number}; safe:{x:number;y:number}; waiting:{x:number;y:number}[] };
type Debug = { state:World; action:(name:string)=>void; sim:(seconds:number,x?:number,y?:number)=>void };
declare global { interface Window { __survival?: Debug } }
const TOKEN_KEYS = ['ground','grass','road','roadLine','line','wall','roof','safe','danger','fire','water','paper','wood','metal','smoke','sky','fog','window'] as const;
const snapshot = (w:World):Snapshot => ({health:Math.round(w.health),score:w.score,rescued:w.rescued,total:w.people.length,status:w.status,message:w.message,inventory:[...w.inventory],help:!!nearbyPerson(w),fight:!!nearbyEnemy(w)&&w.inventory.some(i=>i==='stick'||i==='shield'),cover:w.cover>0,distance:Math.round(distance(w.player,w.safe)/10),player:{...w.player},safe:{...w.safe},waiting:w.people.filter(p=>p.state==='waiting').map(p=>({x:p.x,y:p.y}))});

export function ActionGame({ mode, onExit }: { mode:GameMode; onExit:()=>void }) {
  const wrap=useRef<HTMLDivElement>(null),world=useRef(createWorld(mode));
  const keys=useRef(new Set<string>()),paused=useRef(false);
  const [hud,setHud]=useState(()=>snapshot(world.current)),[pause,setPause]=useState(false),[ready,setReady]=useState(false),[palette,setPalette]=useState<Palette|null>(null),[run,setRun]=useState(0);
  const refresh=()=>setHud(snapshot(world.current));
  const act=(name:string)=>{const w=world.current;if(paused.current)return;if(name==='rescue')rescue(w);if(name==='fight')fight(w);if(name==='cover')cover(w);if(name==='extinguish')extinguish(w);refresh();};
  const restart=()=>{world.current=createWorld(mode);paused.current=false;setPause(false);keys.current.clear();setReady(false);setRun(v=>v+1);refresh();};
  useEffect(()=>{
    const box=wrap.current;if(!box)return;const styles=getComputedStyle(box);const colors={} as Palette;
    for(const key of TOKEN_KEYS){const token=key.replace(/[A-Z]/g,l=>`-${l.toLowerCase()}`);colors[key]=styles.getPropertyValue(`--game-${token}`).trim();}
    setPalette(colors);
    const down=(e:KeyboardEvent)=>{if(e.target instanceof HTMLElement&&['INPUT','TEXTAREA'].includes(e.target.tagName))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD','KeyE','KeyF'].includes(e.code)){e.preventDefault();keys.current.add(e.code);if(!e.repeat){if(e.code==='Space')act('cover');if(e.code==='KeyE')act('rescue');if(e.code==='KeyF')act('fight');}}};
    const up=(e:KeyboardEvent)=>keys.current.delete(e.code);const clear=()=>keys.current.clear();
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);
    if(import.meta.env.DEV)window.__survival={get state(){return world.current;},action:act,sim:(seconds,x=0,y=0)=>{for(let n=0;n<seconds*60;n++)stepWorld(world.current,1/60,{x,y});refresh();}};
    const timer=window.setInterval(refresh,140);
    return ()=>{window.clearInterval(timer);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);delete window.__survival;};
  },[mode]);
  const hold=(code:string)=>({onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(code);},onPointerUp:()=>keys.current.delete(code),onPointerCancel:()=>keys.current.delete(code),onLostPointerCapture:()=>keys.current.delete(code)});
  const game=GAMES.find(g=>g.id===mode);
  return <div className="survival-world w-full">
    <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><div className="min-w-0"><p className="text-xs font-bold uppercase text-primary">Cinematic 3D Survival</p><h1 className="truncate font-display text-xl font-bold">{game?.emoji} {game?.title} · Rescue Run</h1></div><div className="mr-12 flex gap-2"><Button variant="outline" size="icon" aria-label={pause?'Resume game':'Pause game'} onClick={()=>{paused.current=!paused.current;setPause(paused.current);keys.current.clear();}}>{pause?<Play/>:<Pause/>}</Button><Button variant="ghost" size="icon" aria-label="Leave game" onClick={onExit}><X/></Button></div></header>
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-bold" aria-label="Game status"><span className="flex items-center gap-1"><Heart className="size-4 text-destructive"/> {hud.health}</span><span className="text-accent">Score {hud.score}</span><span className="flex items-center gap-1"><HandHeart className="size-4 text-primary"/> {hud.rescued}/{hud.total} safe</span><span className="text-muted-foreground">{hud.distance} m to safety</span></div>
    <div ref={wrap} data-scene-ready={ready?'true':undefined} className="survival-stage relative w-full overflow-hidden bg-background">
      {palette&&<SurvivalScene key={`${mode}-${run}`} mode={mode} world={world} keys={keys} paused={paused} palette={palette} onReady={()=>setReady(true)}/>}
      {!ready&&<div className="absolute inset-0 grid place-items-center bg-background/70 text-sm font-bold">Loading local 3D models…</div>}
      <div className="pointer-events-none absolute right-3 top-3 h-24 w-32 rounded-lg border border-border bg-background/80 p-2 backdrop-blur-sm" aria-label="Mini map"><div className="relative size-full">{hud.waiting.map((p,i)=><span key={i} className="absolute size-2 rounded-full bg-destructive" style={{left:`${p.x/2400*100}%`,top:`${p.y/1800*100}%`}}/>)}<span className="absolute size-3 rounded-full bg-primary shadow-sm" style={{left:`${hud.safe.x/2400*100}%`,top:`${hud.safe.y/1800*100}%`}}/><span className="absolute size-3 rounded-full border-2 border-background bg-accent" style={{left:`${hud.player.x/2400*100}%`,top:`${hud.player.y/1800*100}%`}}/></div><span className="absolute -bottom-5 right-0 text-[10px] text-muted-foreground">YOU · SAFE · RESCUE</span></div>
      {(pause||hud.status!=='play')&&<div className="absolute inset-0 z-10 flex items-center justify-center bg-background/90 p-5"><div className="w-full max-w-md text-center"><Trophy className="mx-auto mb-3 size-12 text-accent"/><h2 className="font-display text-3xl font-bold">{pause?'Paused':hud.status==='won'?mode==='fire'&&hud.rescued===2?'HERO!':'You survived!':'Try again'}</h2>{!pause&&<><p className="mt-3 text-2xl font-bold text-primary">Survival Score: {hud.score}</p><p className="mt-2">{hud.rescued} of {hud.total} people brought to safety</p></>}<div className="mt-5 flex justify-center gap-3"><Button size="lg" onClick={pause?()=>{paused.current=false;setPause(false);}:restart}>{pause?<Play/>:<RotateCcw/>}{pause?'Resume':'Play again'}</Button><Button size="lg" variant="outline" onClick={onExit}>Maps</Button></div></div></div>}
    </div>
    <p className="min-h-14 border-b border-border px-4 py-3 text-sm" aria-live="polite">{hud.message}</p>
    <div className="flex flex-wrap items-center justify-between gap-4 px-3 py-4 sm:px-6"><div className="grid shrink-0 grid-cols-3 gap-1 touch-none"><span/><Button className="size-14 p-0" aria-label="Move forward" {...hold('ArrowUp')}><ArrowUp/></Button><span/><Button className="size-14 p-0" aria-label="Move left" {...hold('ArrowLeft')}><ArrowLeft/></Button><Button className="size-14 p-0" aria-label="Move back" {...hold('ArrowDown')}><ArrowDown/></Button><Button className="size-14 p-0" aria-label="Move right" {...hold('ArrowRight')}><ArrowRight/></Button></div><div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:max-w-sm sm:grid-cols-2"><Button className="h-14 px-3" variant={hud.cover?'secondary':'outline'} disabled={hud.status!=='play'||pause} onClick={()=>act('cover')}><Shield/>{mode==='fire'?'Crawl low':mode==='earthquake'?'Take cover':'Duck'}</Button><Button className="h-14 px-3" disabled={!hud.help||hud.status!=='play'||pause} onClick={()=>act('rescue')}><HandHeart/>Rescue +50</Button>{mode==='fire'&&<Button className="h-14 px-3" disabled={!hud.inventory.includes('extinguisher')||hud.status!=='play'||pause} onClick={()=>act('extinguish')}>Clear fire</Button>}{hud.fight&&<Button className="h-14 px-3" variant="secondary" disabled={hud.status!=='play'||pause} onClick={()=>act('fight')}><Swords/>Fight</Button>}</div></div>
    <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground"><span>{hud.inventory.length?`Gear: ${hud.inventory.join(' · ')}`:'Gear: none'}</span><span className="ml-auto">Local CC0 3D models · No gameplay API calls</span></div><p className="px-4 pb-4 text-xs text-muted-foreground">Fictional game, not emergency training. Follow local emergency services. Never enter floodwater or fight real threats.</p>
  </div>;
}
