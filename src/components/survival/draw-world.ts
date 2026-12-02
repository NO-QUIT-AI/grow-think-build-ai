import { isShaking, type World, type Point, type Block } from '@/lib/survival-world';
export type Palette = Record<'ground'|'tile'|'road'|'line'|'wall'|'roof'|'side'|'ink'|'muted'|'safe'|'danger'|'fire'|'water'|'skin'|'hero'|'shadow'|'paper'|'grass',string>;
export type Camera = { x:number; y:number; scale:number; width:number; height:number };
export function screenToWorld(x:number,y:number,c:Camera):Point {return {x:(x-c.width/2)/c.scale+c.x,y:(y-c.height*.52)/(c.scale*.65)+c.y};}
export function drawWorld(ctx:CanvasRenderingContext2D,w:World,c:Camera,p:Palette,reduced:boolean):void {
 const W=c.width,H=c.height,t=w.time,shake=isShaking(w)&&!reduced?Math.sin(t*65)*3:0;
 ctx.clearRect(0,0,W,H);ctx.fillStyle=p.ground;ctx.fillRect(0,0,W,H);
 ctx.save();ctx.translate(W/2-c.x*c.scale+shake,H*.52-c.y*.65*c.scale);ctx.scale(c.scale,c.scale);
 const rect=(x:number,y:number,ww:number,hh:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y*.65,ww,hh*.65);};
 const label=(s:string,x:number,y:number,color=p.ink,size=13)=>{ctx.font=`bold ${size}px "DM Sans", sans-serif`;ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(s,x,y*.65);};
 const symbol=(s:string,x:number,y:number,size=32)=>{ctx.font=`${size}px sans-serif`;ctx.textAlign='center';ctx.fillText(s,x,y*.65);};
 // Ground texture is deterministic and never depends on a provider response.
 rect(0,0,w.width,w.height,w.mode==='flood'?p.grass:p.tile);
 for(let y=0;y<w.height;y+=65)for(let x=0;x<w.width;x+=65){ctx.globalAlpha=.18;rect(x+5,y+5,2+(x+y)%7,3,p.muted);}ctx.globalAlpha=1;
 if(w.mode==='fire'){
  rect(120,250,1810,1140,p.roof);
  for(let y=260;y<1380;y+=64)for(let x=140;x<1900;x+=64){ctx.globalAlpha=.16;rect(x,y,60,2,p.line);rect(x,y,2,60,p.line);}ctx.globalAlpha=1;
  rect(1920,500,165,1000,p.road);for(let y=550;y<1400;y+=36)rect(1930,y,145,7,p.line);
  label('OUTDOOR STAIRS',2010,450,p.paper,15);label('EXIT →',1820,1360,p.safe,24);
  rect(50,1460,2300,210,p.road);for(let x=70;x<2350;x+=100)rect(x,1560,45,6,p.line);
 }else{
  for(const x of [470,1040,1610,2180]){rect(x,0,160,w.height,p.road);for(let y=0;y<1800;y+=90)rect(x+75,y,5,35,p.line);}
  for(const y of [150,620,1070,1510]){rect(0,y,2400,95,p.road);for(let x=0;x<2400;x+=110)rect(x,y+43,45,5,p.line);}
 }
 if(w.mode==='flood'){
  rect(1020,700,350,150,p.water);
  for(let i=0;i<20;i++){ctx.globalAlpha=.4;rect(1040+i*15,710+Math.sin(t*2+i)*12,10,110,p.paper);}ctx.globalAlpha=1;
  if(!w.bridgeBroken){rect(990,725,420,70,p.side);for(let x=1000;x<1400;x+=25)rect(x,730,4,60,p.line);}else{rect(990,725,80,70,p.side);rect(1330,725,80,70,p.side);symbol('⚠',1200,720);}
  label(w.bridgeBroken?'BRIDGE CLOSED':'WEAK BRIDGE',1190,690,p.danger,15);
  ctx.globalAlpha=.5;rect(0,0,2400,w.water,p.water);ctx.globalAlpha=1;
  for(let x=0;x<2400;x+=100){ctx.strokeStyle=p.paper;ctx.globalAlpha=.25;ctx.beginPath();ctx.moveTo(x,w.water*.65);ctx.quadraticCurveTo(x+30,(w.water+Math.sin(t+x)*12)*.65,x+65,w.water*.65);ctx.stroke();}ctx.globalAlpha=1;
 }
 // Clearly marked green destination and red unsafe buildings.
 ctx.save();ctx.translate(w.safe.x,w.safe.y*.65);ctx.fillStyle=p.safe;ctx.globalAlpha=.15+(reduced?0:Math.sin(t*3)*.04);ctx.beginPath();ctx.ellipse(0,0,145,95,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle=p.safe;ctx.lineWidth=5;ctx.stroke();ctx.restore();
 label('SAFE ZONE',w.safe.x,w.safe.y-120,p.safe,22);
 if(w.mode==='war'){
  rect(w.safe.x-75,w.safe.y-110,150,70,p.wall);
  rect(w.safe.x-85,w.safe.y-155,170,35,p.safe);
  rect(w.safe.x-22,w.safe.y-90,44,50,p.side);
  label('✓ SHELTER',w.safe.x,w.safe.y-165,p.safe,16);
 }else symbol(w.mode==='flood'?'⛰️':'🌳',w.safe.x,w.safe.y-50,45);
 if(w.mode==='war'){
  // Moving tanks stay on roads, independent of player input.
  for(let i=0;i<2;i++){const x=600+i*800,y=250+(t*45+i*530)%1100;ctx.save();ctx.translate(x,y*.65);ctx.fillStyle=p.side;ctx.fillRect(-35,-22,70,40);ctx.fillStyle=p.wall;ctx.fillRect(-25,-18,50,32);ctx.fillStyle=p.roof;ctx.beginPath();ctx.ellipse(0,0,18,15,0,0,Math.PI*2);ctx.fill();ctx.fillRect(-4,-43,8,40);for(let n=-25;n<30;n+=12){ctx.fillStyle=p.shadow;ctx.fillRect(n,17,8,7);}ctx.restore();}
 }
 const human=(pos:Point,hero:boolean,following=false)=>{
  const running=hero?w.moving:following,phase=running&&!reduced?Math.sin(t*14+pos.x*.02):0;
  ctx.save();ctx.translate(pos.x,pos.y*.65);ctx.scale(hero?w.facing:1,1);
  ctx.fillStyle=p.shadow;ctx.globalAlpha=.25;ctx.beginPath();ctx.ellipse(0,4,19,7,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  if(hero&&w.mode==='flood'&&w.inventory.includes('boat')){ctx.fillStyle=p.fire;ctx.beginPath();ctx.ellipse(0,1,43,16,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=p.side;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(20,-15);ctx.lineTo(55,14);ctx.stroke();}
  if(hero&&w.cover>0){ctx.rotate(-.45);ctx.translate(-4,9);}
  ctx.lineCap='round';ctx.strokeStyle=p.side;ctx.lineWidth=7;
  ctx.beginPath();ctx.moveTo(-5,-19);ctx.lineTo(-8+phase*11,-3);ctx.lineTo(-11+phase*17,2);ctx.moveTo(5,-19);ctx.lineTo(8-phase*11,-3);ctx.lineTo(11-phase*17,2);ctx.stroke();
  ctx.strokeStyle=hero?p.hero:p.fire;ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-8,-38);ctx.lineTo(-14-phase*12,-23);ctx.moveTo(8,-38);ctx.lineTo(14+phase*12,-23);ctx.stroke();
  ctx.fillStyle=hero?p.hero:p.fire;ctx.fillRect(-10,-43,20,26);ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(0,-54,10,0,Math.PI*2);ctx.fill();ctx.fillStyle=hero?p.paper:p.side;ctx.fillRect(-10,-65,20,7);ctx.fillStyle=p.ink;ctx.fillRect(3,-55,2,2);
  if(hero&&w.inventory.includes('stick')){ctx.strokeStyle=p.fire;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(17,-23);ctx.lineTo(23,-57);ctx.stroke();}
  if(hero&&w.inventory.includes('shield')){ctx.fillStyle=p.safe;ctx.beginPath();ctx.ellipse(-16,-29,10,15,0,0,Math.PI*2);ctx.fill();}
  ctx.restore();if(hero)label('YOU',pos.x,pos.y-115,p.paper,12);
 };
 const building=(b:Block)=>{
  const off=b.kind==='building'?Math.sin(t*30+b.x)*(isShaking(w)&&!reduced?4:0):0,x=b.x+off,y=b.y*.65,z=b.height;
  if(b.kind==='pole'){ctx.strokeStyle=p.side;ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-z);ctx.moveTo(x-28,y-z+8);ctx.lineTo(x+28,y-z+8);ctx.stroke();symbol('⚡',x+35,b.y-100,25);return;}
  ctx.fillStyle=p.wall;ctx.fillRect(x,y-z,b.w,b.h*.65+z);ctx.fillStyle=p.side;ctx.fillRect(x+b.w-14,y-z,14,b.h*.65+z);ctx.fillStyle=p.roof;ctx.fillRect(x,y-z,b.w,b.h*.65);
  if(b.kind==='building'){ctx.strokeStyle=p.line;ctx.lineWidth=2;ctx.strokeRect(x+10,y-z+10,b.w-20,b.h*.65-20);ctx.fillStyle=p.line;for(let i=30;i<b.w-20;i+=50)ctx.fillRect(x+i,y+b.h*.65-30,20,20);label('UNSAFE ✕',x+b.w/2,b.y-25,p.danger,15);}
  if(b.kind==='lift'){symbol('🛗',x+b.w/2,b.y+50);label('✕ NO LIFT',x+b.w/2,b.y-100,p.danger,14);}
 };
 const nodes:Array<{y:number;draw:()=>void}>=w.blocks.map(b=>({y:b.y+b.h,draw:()=>building(b)}));
 for(const g of w.gear)if(!g.taken)nodes.push({y:g.y,draw:()=>{symbol(({stick:'🪵',shield:'🛡️',boat:'🛶',extinguisher:'🧯'})[g.kind],g.x,g.y,34);label(g.kind.toUpperCase(),g.x,g.y+28,p.paper,11);}});
 for(const tb of w.tables)nodes.push({y:tb.y+12,draw:()=>{rect(tb.x-45,tb.y-30,90,60,p.fire);ctx.fillStyle=p.side;ctx.fillRect(tb.x-40,tb.y*.65,6,22);ctx.fillRect(tb.x+34,tb.y*.65,6,22);label('COVER',tb.x,tb.y-60,p.paper,13);}});
 for(const person of w.people)if(person.state!=='safe')nodes.push({y:person.y,draw:()=>{human(person,false,person.state==='following');if(person.state==='waiting'){label('RESCUE',person.x,person.y-110,p.fire,12);label(person.name,person.x,person.y+28,p.paper,12);}}});
 for(const e of w.enemies)nodes.push({y:e.y,draw:()=>{if(e.kind==='snake'){ctx.strokeStyle=e.stunned>0?p.muted:p.safe;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(e.x-22,e.y*.65);ctx.bezierCurveTo(e.x-10,e.y*.65-20,e.x+6,e.y*.65+20,e.x+22,e.y*.65);ctx.stroke();}else{human(e,false);label(e.stunned>0?'DIZZY ★':'DODGE',e.x,e.y-112,p.danger,12);}if(e.stunned>0)symbol('💫',e.x,e.y-120,24);}});
 nodes.push({y:w.player.y,draw:()=>human(w.player,true)});nodes.sort((a,b)=>a.y-b.y).forEach(n=>n.draw());
 for(const f of w.flames){symbol('🔥',f.x,f.y,45+Math.sin(t*8+f.x)*6);ctx.globalAlpha=.28;for(let i=0;i<3;i++){ctx.fillStyle=p.muted;ctx.beginPath();ctx.arc(f.x+Math.sin(t+i)*12,f.y*.65-45-((t*20+i*26)%110),12+i*4,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
 for(const h of w.hazards){ctx.strokeStyle=p.danger;ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(h.x,h.y*.65,90,58,0,0,Math.PI*2);ctx.stroke();if(h.age<2){label('!',h.x,h.y,p.danger,27);symbol(w.mode==='war'?'💣':'🧱',h.x,h.y-((2-h.age)*200),30);}else{ctx.globalAlpha=Math.max(0,3.2-h.age);symbol(w.mode==='war'?'💥':'🧱',h.x,h.y,72);ctx.globalAlpha=1;}}
 if(w.effect>0){symbol(w.mode==='fire'?'💨':'💫',w.player.x+40,w.player.y-30,55);}
 if(w.mode==='war'){
  const x=(t*100)%2600-100,y=350+Math.sin(t*.3)*130;ctx.save();ctx.translate(x,y*.65-160);ctx.fillStyle=p.side;ctx.beginPath();ctx.ellipse(0,0,36,16,0,0,Math.PI*2);ctx.fill();ctx.fillRect(20,-5,65,8);ctx.fillRect(80,-20,7,32);ctx.fillStyle=p.water;ctx.fillRect(-25,-9,17,13);ctx.strokeStyle=p.ink;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-55,-25);ctx.lineTo(55,-25);ctx.moveTo(Math.sin(t*50)*45,-28);ctx.lineTo(-Math.sin(t*50)*45,-22);ctx.stroke();ctx.restore();
 }
 ctx.restore();
 // Mini-map uses the same world coordinates as movement and all four maps.
 const mw=Math.min(132,W*.29),mh=mw*.75,mx=W-mw-12,my=12;
 ctx.globalAlpha=.9;ctx.fillStyle=p.ink;ctx.fillRect(mx-4,my-4,mw+8,mh+30);ctx.globalAlpha=1;ctx.fillStyle=p.ground;ctx.fillRect(mx,my,mw,mh);
 const mini=(v:Point)=>({x:mx+v.x/w.width*mw,y:my+v.y/w.height*mh});
 for(const b of w.blocks){ctx.fillStyle=p.muted;const v=mini(b);ctx.fillRect(v.x,v.y,b.w/w.width*mw,b.h/w.height*mh);}
 for(const person of w.people)if(person.state==='waiting'){const v=mini(person);ctx.fillStyle=p.fire;ctx.fillRect(v.x-2,v.y-2,4,4);}
 for(const [pt,color,size] of [[w.safe,p.safe,5],[w.player,p.paper,4]] as const){const v=mini(pt);ctx.fillStyle=color;ctx.beginPath();ctx.arc(v.x,v.y,size,0,Math.PI*2);ctx.fill();}
 ctx.fillStyle=p.paper;ctx.textAlign='center';ctx.font='10px "DM Sans", sans-serif';ctx.fillText('YOU •    SAFE ●',mx+mw/2,my+mh+17);
}
