import type { GameMode } from './survival-game';
export type Point = { x: number; y: number };
export type Block = Point & { w: number; h: number; height: number; kind: 'building' | 'wall' | 'pole' | 'lift' };
export type Person = Point & { id: number; name: string; state: 'waiting' | 'following' | 'safe' };
export type Gear = Point & { kind: 'stick' | 'shield' | 'extinguisher' | 'boat'; taken: boolean };
export type Enemy = Point & { kind: 'enemy' | 'snake'; stunned: number };
export type Hazard = Point & { age: number; hit: boolean };
export type World = {
 mode: GameMode; width: number; height: number; player: Point; safe: Point; blocks: Block[]; people: Person[]; gear: Gear[]; enemies: Enemy[]; tables: Point[]; flames: Point[]; hazards: Hazard[];
 time: number; health: number; score: number; rescued: number; status: 'play' | 'won' | 'lost'; moving: boolean; facing: number; cover: number; cooldown: number; effect: number; water: number; bridgeBroken: boolean; message: string; inventory: string[]; tick: number;
};
export const SPEED = 210;
export const RESCUE_SCORE = 50;
export const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
export const isShaking = (w: World) => w.mode === 'earthquake' && w.time % 12 >= 6 && w.time % 12 < 10;
export const GOALS: Record<GameMode, string> = {
 war: 'Reach the marked shelter. Avoid blasts and rescue civilians.',
 flood: 'Find the boat. Rescue the stranded villager and reach high ground.',
 fire: 'Help the child and elder reach the stairs and the outdoor exit.',
 earthquake: 'Drop, cover and hold during shaking. Reach the open park afterward.',
};
export function createWorld(mode: GameMode): World {
 const blocks: Block[] = [];
 const width = 2400, height = 1800;
 const add = (x:number,y:number,w:number,h:number,kind:Block['kind']='building',z=75) => blocks.push({x,y,w,h,kind,height:z});
 if (mode === 'fire') {
  // Open doorways link rooms to two wide corridors; the east staircase remains reachable.
  for (const y of [300,750,1200]) { add(160,y,460,26,'wall',45); add(820,y,500,26,'wall',45); add(1510,y,370,26,'wall',45); }
  add(130,260,25,1100,'wall',45); add(1900,260,25,1060,'wall',45); add(1050,1020,85,100,'lift',70);
 } else {
  for (let row=0;row<3;row++) for(let col=0;col<4;col++) {
   const x=170+col*570, y=260+row*450;
   if(col===3 && row===2) continue;
   add(x,y,260,200,'building',mode==='flood'?55:90+(col%2)*20);
  }
  if(mode==='flood') { add(950,980,18,24,'pole',105); add(1450,600,18,24,'pole',105); }
 }
 const people: Person[] = (mode==='fire' ? [{x:480,y:540,name:'Child'},{x:1490,y:1030,name:'Elder'}] : mode==='flood' ? [{x:1120,y:950,name:'Villager'}] : [{x:780,y:670,name:'Civilian'},{x:1580,y:1110,name:'Neighbor'}]).map((p,id)=>({...p,id,state:'waiting'}));
 const gear: Gear[] = mode==='fire' ? [{x:430,y:180,kind:'extinguisher',taken:false}] : mode==='flood' ? [{x:530,y:160,kind:'boat',taken:false},{x:760,y:190,kind:'stick',taken:false}] : mode==='war' ? [{x:510,y:170,kind:'stick',taken:false},{x:750,y:190,kind:'shield',taken:false}] : [];
 return {mode,width,height,player:{x:300,y:160},safe:{x:2170,y:1550},blocks,people,gear,enemies:mode==='war' ? [{x:950,y:180,kind:'enemy',stunned:0},{x:1660,y:900,kind:'enemy',stunned:0}] : mode==='flood' ? [{x:870,y:880,kind:'snake',stunned:0},{x:1700,y:1400,kind:'snake',stunned:0}] : [],tables:mode==='earthquake'?[{x:580,y:180},{x:1060,y:680},{x:1640,y:1110}]:[],flames:mode==='fire'?[{x:270,y:550},{x:960,y:780},{x:1430,y:1100}]:[],hazards:[],time:0,health:100,score:0,rescued:0,status:'play',moving:false,facing:1,cover:0,cooldown:0,effect:0,water:0,bridgeBroken:false,message:GOALS[mode],inventory:[],tick:0};
}
export function canMove(w:World,p:Point):boolean {
 if(p.x<30||p.y<50||p.x>w.width-30||p.y>w.height-30) return false;
 if(w.mode==='flood'&&w.bridgeBroken&&p.x>1010&&p.x<1370&&p.y>710&&p.y<820) return false;
 return !w.blocks.some(b=>p.x>b.x-16&&p.x<b.x+b.w+16&&p.y>b.y-16&&p.y<b.y+b.h+16);
}
export function nearbyPerson(w:World) { return w.people.find(p=>p.state==='waiting'&&distance(w.player,p)<110); }
export function nearbyEnemy(w:World) { return w.enemies.find(e=>e.stunned<=0&&distance(w.player,e)<135); }
export function rescue(w:World):boolean {
 if(w.status!=='play') return false;
 const p=nearbyPerson(w); if(!p) {w.message='Move closer to someone who needs help.';return false;}
 if(w.mode==='flood'&&!w.inventory.includes('boat')) {w.message='Find the rescue boat first. Never enter real floodwater.';return false;}
 p.state='following';w.score+=RESCUE_SCORE;w.message=`${p.name} rescued +50! ${w.mode==='flood'?'In the boat — ':''}Take them to the green safe zone.`;return true;
}
export function fight(w:World):boolean {
 if(w.status!=='play'||w.cooldown>0) return false;
 const e=nearbyEnemy(w);if(!e||!w.inventory.some(i=>i==='stick'||i==='shield')) return false;
 e.stunned=6;const dx=e.x-w.player.x,dy=e.y-w.player.y,d=Math.hypot(dx,dy)||1;e.x+=dx/d*90;e.y+=dy/d*90;w.cooldown=.8;w.effect=.65;w.message=e.kind==='snake'?'Snake moved away. Keep your distance.':'Cartoon dodge! Keep moving toward shelter.';return true;
}
export function cover(w:World):boolean {
 if(w.status!=='play') return false;
 if(w.mode==='earthquake'&&!w.tables.some(t=>distance(w.player,t)<85)) {w.message='Move beside a sturdy table to take cover.';return false;}
 w.cover=3.5;w.message=w.mode==='earthquake'?'Drop, cover and hold on. Wait for shaking to stop.':w.mode==='fire'?'Stay low under smoke and keep heading to the exit.':'Cover your head. Move away after the warning.';return true;
}
export function extinguish(w:World):boolean {
 if(w.status!=='play'||!w.inventory.includes('extinguisher')||w.cooldown>0) return false;
 const near=w.flames.filter(f=>distance(w.player,f)<200);if(!near.length){w.message='No small fire within reach. Keep your exit clear.';return false;}
 w.flames=w.flames.filter(f=>!near.includes(f));w.effect=1;w.cooldown=2;w.message='Small fire cleared. Keep moving to the exit.';return true;
}
export function stepWorld(w:World,dt:number,input:Point):void {
 if(w.status!=='play') return;
 dt=Math.min(dt,.05);const was=Math.floor(w.time/4);w.time+=dt;w.cover=Math.max(0,w.cover-dt);w.cooldown=Math.max(0,w.cooldown-dt);w.effect=Math.max(0,w.effect-dt);
 const len=Math.hypot(input.x,input.y), shake=isShaking(w);w.moving=len>0&&!(w.cover>0&&w.mode==='earthquake');
 if(w.moving) {
  const speed=SPEED*(w.mode==='fire'&&w.cover>0?.6:1)*(w.mode==='flood'&&!w.inventory.includes('boat')&&w.player.y<w.water?.65:1);
  const n={x:w.player.x+input.x/(len||1)*speed*dt,y:w.player.y+input.y/(len||1)*speed*dt};
  if(canMove(w,{x:n.x,y:w.player.y}))w.player.x=n.x;if(canMove(w,{x:w.player.x,y:n.y}))w.player.y=n.y;if(input.x)w.facing=Math.sign(input.x);
 }
 for(const g of w.gear) if(!g.taken&&distance(w.player,g)<65){g.taken=true;w.inventory.push(g.kind);w.message=`${g.kind[0]?.toUpperCase()}${g.kind.slice(1)} collected.`;}
 for(const p of w.people) if(p.state==='following'){const d=distance(p,w.player);if(d>65){p.x+=(w.player.x-p.x)*Math.min(1,dt*5);p.y+=(w.player.y-p.y)*Math.min(1,dt*5);}}
 for(const e of w.enemies){e.stunned=Math.max(0,e.stunned-dt);const d=distance(e,w.player);if(e.stunned<=0&&d<320&&d>45){const n={x:e.x+(w.player.x-e.x)/d*60*dt,y:e.y+(w.player.y-e.y)/d*60*dt};if(canMove(w,n)){e.x=n.x;e.y=n.y;}}if(e.stunned<=0&&d<45)w.health-=dt*(w.inventory.includes('shield')?4:10);}
 if(w.mode==='flood'){w.water=Math.min(1300,w.time*11);w.bridgeBroken=w.time>20;if(w.player.y<w.water&&!w.inventory.includes('boat'))w.health-=dt*5;if(w.blocks.some(b=>b.kind==='pole'&&distance(w.player,b)<105))w.health-=dt*18;}
 if(w.mode==='fire'){
  if(Math.floor(w.time/4)>was){const i=Math.floor(w.time/4);w.flames.push({x:250+(i*137)%1500,y:400+(i*97)%850});}
  if(w.flames.some(f=>distance(w.player,f)<58))w.health-=dt*16;
  if(w.player.x<1900&&w.player.y>300&&w.cover<=0)w.health-=dt*.6;
  if(w.blocks.some(b=>b.kind==='lift'&&distance(w.player,{x:b.x+b.w/2,y:b.y+b.h/2})<125))w.message='No lift! Follow the stairs to the outdoor exit.';
 }
 if(w.mode==='war'||w.mode==='earthquake'){
  if(Math.floor(w.time/4)>was){w.hazards.push({x:w.player.x+Math.sin(w.time)*100,y:w.player.y+Math.cos(w.time)*100,age:0,hit:false});}
  for(const h of w.hazards){h.age+=dt;if(h.age>2&&!h.hit){h.hit=true;if(distance(h,w.player)<100&&!(w.mode==='earthquake'&&w.cover>0&&w.tables.some(t=>distance(w.player,t)<85)))w.health-=w.cover>0?6:22;}}
  w.hazards=w.hazards.filter(h=>h.age<3.2);
  if(shake&&w.cover<=0)w.message='Shaking! Find a table: drop, cover and hold on.';
 }
 if(distance(w.player,w.safe)<115&&!shake){for(const p of w.people)if(p.state==='following'){p.state='safe';w.rescued++;}w.score+=100+Math.round(w.health);w.status='won';w.message=w.mode==='fire'&&w.rescued===2?'HERO — everyone is safe!':'You reached the safe zone!';}
 if(w.health<=0){w.health=0;w.status='lost';w.message='Try again. Take cover and avoid the danger.';}
}
