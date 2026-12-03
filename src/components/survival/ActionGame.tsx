import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, HandHeart, Shield, Pause, Play, RotateCcw, Swords, Trophy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GAMES, type GameMode } from '@/lib/survival-game';
import { createWorld, stepWorld, rescue, fight, cover, extinguish, nearbyPerson, nearbyEnemy, GOALS, distance, type Point } from '@/lib/survival-world';
import { drawWorld, screenToWorld, type Palette, type Camera } from './draw-world';

type Debug = { state: ReturnType<typeof createWorld>; action:(name:string)=>void; sim:(seconds:number,x?:number,y?:number)=>void };
declare global { interface Window { __survival?: Debug } }
const COLORS = ['ground','tile','road','line','wall','roof','side','ink','muted','safe','danger','fire','water','skin','hero','shadow','paper','grass','uniform','uniformLight','uniformDark','glass','metal','metalLight','rubber','wood','roadLine','roofLight','buildingAlt','buildingTeal','leafLight'] as const;
export function ActionGame({ mode, onExit }: { mode:GameMode; onExit:()=>void }) {
 const canvas=useRef<HTMLCanvasElement>(null),wrap=useRef<HTMLDivElement>(null),world=useRef(createWorld(mode));
 const keys=useRef(new Set<string>()),target=useRef<Point|null>(null),paused=useRef(false),camera=useRef<Camera>({x:300,y:160,scale:1,width:900,height:600});
 const [hud,setHud]=useState(()=>snapshot(world.current));const [pause,setPause]=useState(false);const [ready,setReady]=useState(false);
 function snapshot(w:ReturnType<typeof createWorld>){return {health:Math.round(w.health),score:w.score,rescued:w.rescued,total:w.people.length,status:w.status,message:w.message,inventory:[...w.inventory],help:!!nearbyPerson(w),fight:!!nearbyEnemy(w)&&w.inventory.some(i=>i==='stick'||i==='shield'),cover:w.cover>0,distance:Math.round(distance(w.player,w.safe)/10)};}
 const refresh=()=>setHud(snapshot(world.current));
 const act=(name:string)=>{const w=world.current;if(paused.current)return;if(name==='rescue')rescue(w);if(name==='fight')fight(w);if(name==='cover')cover(w);if(name==='extinguish')extinguish(w);refresh();};
 const restart=()=>{world.current=createWorld(mode);camera.current.x=world.current.player.x;camera.current.y=world.current.player.y;paused.current=false;setPause(false);target.current=null;keys.current.clear();refresh();};
 useEffect(()=>{
  const el=canvas.current,box=wrap.current;if(!el||!box)return;
  const ctx=el.getContext('2d');if(!ctx)return;
  const styles=getComputedStyle(box),palette={} as Palette;for(const key of COLORS){const token=key.replace(/[A-Z]/g,letter=>`-${letter.toLowerCase()}`);palette[key]=styles.getPropertyValue(`--game-${token}`).trim();}
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame=0,last=0,ui=0,visible=true,drew=false;
  const resize=()=>{const r=box.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio,2);el.width=Math.round(r.width*dpr);el.height=Math.round(r.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);camera.current.width=r.width;camera.current.height=r.height;camera.current.scale=r.width<600?.88:1.12;};
  const observer=new ResizeObserver(resize);observer.observe(box);resize();
  const clear=()=>{keys.current.clear();target.current=null;};
  const visibility=()=>{visible=!document.hidden;last=0;clear();};
  const down=(e:KeyboardEvent)=>{if((e.target instanceof HTMLElement)&&['INPUT','TEXTAREA'].includes(e.target.tagName))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','w','a','s','d','W','A','S','D','e','f'].includes(e.key)){e.preventDefault();keys.current.add(e.key.toLowerCase());target.current=null;if(!e.repeat){if(e.key===' ')act('cover');if(e.key==='e')act('rescue');if(e.key==='f')act('fight');}}};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',visibility);
  if(import.meta.env.DEV)window.__survival={get state(){return world.current;},action:act,sim:(seconds,x=0,y=0)=>{for(let n=0;n<seconds*60;n++)stepWorld(world.current,1/60,{x,y});refresh();}};
  const loop=(now:number)=>{
   const dt=last?Math.min((now-last)/1000,.05):0;last=now;const w=world.current;
   const input={x:Number(keys.current.has('arrowright')||keys.current.has('d'))-Number(keys.current.has('arrowleft')||keys.current.has('a')),y:Number(keys.current.has('arrowdown')||keys.current.has('s'))-Number(keys.current.has('arrowup')||keys.current.has('w'))};
   if(target.current&&distance(target.current,w.player)>18){input.x=target.current.x-w.player.x;input.y=target.current.y-w.player.y;}else if(target.current)target.current=null;
   if(visible&&!paused.current)stepWorld(w,dt,input);
   const cam=camera.current;cam.x+=(w.player.x-cam.x)*(1-Math.exp(-8*dt));cam.y+=(w.player.y-cam.y)*(1-Math.exp(-8*dt));drawWorld(ctx,w,cam,palette,reduced);
   if(now-ui>120){ui=now;refresh();}if(!drew){drew=true;setReady(true);}frame=requestAnimationFrame(loop);
  };frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',visibility);delete window.__survival;};
 },[mode]); // Scene lifetime only: mutable simulation, input and pause live in refs.
 const hold=(key:string)=>({onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(key);target.current=null;},onPointerUp:()=>keys.current.delete(key),onPointerCancel:()=>keys.current.delete(key),onLostPointerCapture:()=>keys.current.delete(key)});
 const game=GAMES.find(g=>g.id===mode);
 return <div className="survival-world w-full">
  <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
   <div className="min-w-0"><p className="text-xs font-bold uppercase text-primary">Emergency Survival</p><h1 className="truncate font-display text-xl font-bold">{game?.emoji} {game?.title} · Rescue Run</h1></div>
   <div className="mr-12 flex gap-2"><Button variant="outline" size="icon" aria-label={pause?'Resume game':'Pause game'} title={pause?'Resume':'Pause'} onClick={()=>{paused.current=!paused.current;setPause(paused.current);keys.current.clear();}}>{pause?<Play/>:<Pause/>}</Button><Button variant="ghost" size="icon" aria-label="Leave game" title="Leave game" onClick={onExit}><X/></Button></div>
  </header>
  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-bold" aria-label="Game status">
   <span className="flex items-center gap-1"><Heart className="size-4 text-destructive"/> {hud.health}</span><span className="text-accent">Score {hud.score}</span><span className="flex items-center gap-1"><HandHeart className="size-4 text-primary"/> {hud.rescued}/{hud.total} safe</span><span className="text-muted-foreground">{hud.distance} m to safety</span>
  </div>
  <div ref={wrap} data-scene-ready={ready?'true':undefined} className="survival-stage relative w-full overflow-hidden bg-background">
   <canvas ref={canvas} className="block size-full touch-none" aria-label={`${game?.title} full map with player, rescue survivors and green safe zone`} onPointerDown={e=>{if(paused.current||world.current.status!=='play')return;const r=e.currentTarget.getBoundingClientRect();target.current=screenToWorld(e.clientX-r.left,e.clientY-r.top,camera.current);}}/>
   {(pause||hud.status!=='play')&&<div className="absolute inset-0 flex items-center justify-center bg-background/85 p-5"><div className="w-full max-w-md text-center">
    <Trophy className="mx-auto mb-3 size-12 text-accent"/><h2 className="font-display text-3xl font-bold">{pause?'Paused':hud.status==='won'?mode==='fire'&&hud.rescued===2?'HERO!':'You survived!':'Try again'}</h2>
    {!pause&&<><p className="mt-3 text-2xl font-bold text-primary">Survival Score: {hud.score}</p><p className="mt-2">{hud.rescued} of {hud.total} people brought to safety</p><ul className="mt-4 space-y-2 text-left text-sm text-muted-foreground">{game?.tips.slice(0,3).map(t=><li key={t}>• {t}</li>)}</ul></>}
    <div className="mt-5 flex justify-center gap-3"><Button size="lg" onClick={pause?()=>{paused.current=false;setPause(false);}:restart}>{pause?<Play/>:<RotateCcw/>}{pause?'Resume':'Play again'}</Button><Button size="lg" variant="outline" onClick={onExit}>Maps</Button></div>
   </div></div>}
  </div>
  <p className="min-h-14 border-b border-border px-4 py-3 text-sm" aria-live="polite">{hud.message}</p>
  <div className="flex flex-wrap items-center justify-between gap-4 px-3 py-4 sm:px-6">
   <div className="grid shrink-0 grid-cols-3 gap-1 touch-none"><span/><Button className="size-14 p-0" aria-label="Move up" {...hold('arrowup')}><ArrowUp/></Button><span/><Button className="size-14 p-0" aria-label="Move left" {...hold('arrowleft')}><ArrowLeft/></Button><Button className="size-14 p-0" aria-label="Move down" {...hold('arrowdown')}><ArrowDown/></Button><Button className="size-14 p-0" aria-label="Move right" {...hold('arrowright')}><ArrowRight/></Button></div>
   <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:max-w-sm sm:grid-cols-2">
    <Button className="h-14 px-3" variant={hud.cover?'secondary':'outline'} disabled={hud.status!=='play'||pause} onClick={()=>act('cover')}><Shield/>{mode==='fire'?'Crawl low':mode==='earthquake'?'Take cover':'Duck'}</Button>
    <Button className="h-14 px-3" disabled={!hud.help||hud.status!=='play'||pause} onClick={()=>act('rescue')}><HandHeart/>Rescue +50</Button>
    {mode==='fire'&&<Button className="h-14 px-3" disabled={!hud.inventory.includes('extinguisher')||hud.status!=='play'||pause} onClick={()=>act('extinguish')}>🧯 Clear fire</Button>}
    {hud.fight&&<Button className="h-14 px-3" variant="secondary" disabled={hud.status!=='play'||pause} onClick={()=>act('fight')}><Swords/>Fight</Button>}
   </div>
  </div>
  <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground"><span>{hud.inventory.length?`Gear: ${hud.inventory.join(' · ')}`:'Gear: none'}</span><span className="ml-auto">Offline Canvas artwork · No live API calls</span></div>
  <p className="px-4 pb-4 text-xs text-muted-foreground">Fictional game, not emergency training. In real danger, follow local emergency services. Never enter floodwater or fight people or snakes; evacuate rather than re-enter a burning building.</p>
 </div>;
}
