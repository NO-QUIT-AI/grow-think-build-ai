import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, useGLTF } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { CanvasTexture, DoubleSide, Group, InstancedMesh, MathUtils, Object3D, PointLight, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three';
import { isShaking, stepWorld, type Point, type World } from '@/lib/survival-world';
import { facingRotation, sideCameraPosition, toScenePosition } from '@/lib/survival-scene';
import type { GameMode } from '@/lib/survival-game';
import { DynamicModel, StaticModel } from './Model';
import soldier from '@/assets/models/survival-soldier-real.glb.asset.json';
import civilian from '@/assets/models/survival-civilian.glb.asset.json';
import runner from '@/assets/models/survival-rescue-runner.glb.asset.json';
import bot from '@/assets/models/survival-enemy-bot.glb.asset.json';
import snake from '@/assets/models/survival-snake.glb.asset.json';
import tank from '@/assets/models/survival-tank.glb.asset.json';
import helicopter from '@/assets/models/survival-helicopter.glb.asset.json';
import buildingA from '@/assets/models/survival-building-a.glb.asset.json';
import buildingB from '@/assets/models/survival-building-b.glb.asset.json';
import buildingC from '@/assets/models/survival-building-c.glb.asset.json';
import buildingD from '@/assets/models/survival-building-d.glb.asset.json';
import trees from '@/assets/models/survival-trees.glb.asset.json';
import flag from '@/assets/models/survival-flag.glb.asset.json';
import crate from '@/assets/models/survival-crate.glb.asset.json';
import boat from '@/assets/models/survival-boat.glb.asset.json';
import table from '@/assets/models/survival-table.glb.asset.json';
import shield from '@/assets/models/survival-shield.glb.asset.json';
import bomb from '@/assets/models/survival-bomb.glb.asset.json';

export type Palette = Record<'ground'|'grass'|'road'|'roadLine'|'line'|'wall'|'roof'|'safe'|'danger'|'fire'|'water'|'paper'|'wood'|'metal'|'smoke'|'sky'|'fog'|'window', string>;
const URLS = { soldier: soldier.url, civilian: civilian.url, runner: runner.url, bot: bot.url, snake: snake.url, tank: tank.url, helicopter: helicopter.url, crate: crate.url, boat: boat.url, table: table.url, shield: shield.url, bomb: bomb.url };
Object.values(URLS).forEach((url) => useGLTF.preload(url));
const BUILDINGS = [buildingA.url, buildingB.url, buildingC.url, buildingD.url];
BUILDINGS.forEach((url) => useGLTF.preload(url));
useGLTF.preload(trees.url); useGLTF.preload(flag.url);

function texture(base: string, fleck: string, road = false) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256, y = (i * 137) % 256;
    ctx.globalAlpha = 0.05 + (i % 5) * 0.018; ctx.fillStyle = fleck;
    ctx.fillRect(x, y, road ? 2 + i % 4 : 1 + i % 3, 1 + i % 2);
  }
  if (road) { ctx.globalAlpha = .18; ctx.strokeStyle = fleck; for (let i=0;i<8;i++){ctx.beginPath();ctx.moveTo(0,i*33);ctx.lineTo(256,i*33+8);ctx.stroke();} }
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping; map.repeat.set(7, 7); map.anisotropy = 4;
  return map;
}

function Ground({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  const w = world.current;
  const maps = useMemo(() => [texture(palette.ground, palette.grass), texture(palette.road, palette.line, true)], [palette]);
  useEffect(() => () => maps.forEach((m) => m.dispose()), [maps]);
  const groundMap = maps[0]!, roadMap = maps[1]!;
  return <group>
    <mesh rotation-x={-Math.PI/2} receiveShadow><planeGeometry args={[28,24]} /><meshStandardMaterial map={groundMap} color={palette.ground} roughness={.96} /></mesh>
    {(w.mode === 'fire' ? [{x:0,z:0,w:20,d:12}] : [{x:0,z:-6.7,w:26,d:1.2},{x:0,z:-2.2,w:26,d:1.2},{x:0,z:2.2,w:26,d:1.2},{x:0,z:6.6,w:26,d:1.2}]).map((r,i) => <group key={i}>
      <mesh position={[r.x,.025,r.z]} rotation-x={-Math.PI/2} receiveShadow><planeGeometry args={[r.w,r.d]} /><meshStandardMaterial map={roadMap} color={palette.road} roughness={.88} /></mesh>
      <mesh position={[r.x,.035,r.z]} rotation-x={-Math.PI/2}><planeGeometry args={[r.w,.055]} /><meshStandardMaterial color={palette.roadLine} emissive={palette.roadLine} emissiveIntensity={.15} /></mesh>
    </group>)}
  </group>;
}

function Stepper({ world, keys, paused }: { world: MutableRefObject<World>; keys: MutableRefObject<Set<string>>; paused: MutableRefObject<boolean> }) {
  const { camera } = useThree();
  const look = useMemo(() => new Vector3(), []);
  useFrame((state, delta) => {
    const w = world.current, dt = Math.min(delta, .05);
    if (!paused.current && !document.hidden) {
      const input = { x: Number(keys.current.has('ArrowRight')||keys.current.has('KeyD'))-Number(keys.current.has('ArrowLeft')||keys.current.has('KeyA')), y: Number(keys.current.has('ArrowDown')||keys.current.has('KeyS'))-Number(keys.current.has('ArrowUp')||keys.current.has('KeyW')) };
      stepWorld(w, dt, input);
    }
    const desired = sideCameraPosition(w.player);
    camera.position.x = MathUtils.damp(camera.position.x, desired[0], 5, dt);
    camera.position.y = desired[1]; camera.position.z = desired[2];
    const [px,,pz] = toScenePosition(w.player);
    const shake = isShaking(w) ? Math.sin(w.time*45)*.025 : 0;
    look.set(px + shake, 1.5, pz*.32); camera.lookAt(look);
  }, -2);
  return null;
}

function AssetsReady({ onReady }: { onReady: () => void }) {
  const ready = useRef(false);
  useFrame(() => { if (!ready.current) { ready.current = true; onReady(); } });
  return null;
}

function Player({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  return <group>
    <DynamicModel url={URLS.soldier} animationUrl={URLS.runner} height={1.85} sample={() => { const w=world.current; const [x,y,z]=toScenePosition(w.player,w.inventory.includes('boat')?.3:0); return {position:[x,y,z],rotationY:facingRotation(w.facing),animation:w.cover>0?'CharacterArmature|Duck':w.effect>0?'CharacterArmature|Punch':w.moving?'CharacterArmature|Run_Gun':'CharacterArmature|Idle_Gun'}; }} />
    <DynamicModel url={URLS.boat} height={.42} sample={() => { const w=world.current; return {position:toScenePosition(w.player,.02),visible:w.mode==='flood'&&w.inventory.includes('boat'),rotationY:facingRotation(w.facing)}; }} />
    <pointLight color={palette.window} intensity={2.5} distance={3} position={toScenePosition(world.current.player,1.4)} />
  </group>;
}

function Survivors({ world }: { world: MutableRefObject<World> }) {
  return <>{world.current.people.map((person,index) => <DynamicModel key={person.id} url={URLS.civilian} animationUrl={URLS.runner} height={person.name==='Child'?1.15:1.65} sample={() => { const p=world.current.people[index]!; return {position:toScenePosition(p),visible:p.state!=='safe',rotationY:p.state==='following'?facingRotation(world.current.facing):0,animation:p.state==='following'?'CharacterArmature|Run':'CharacterArmature|Idle'}; }} />)}</>;
}

function Enemies({ world }: { world: MutableRefObject<World> }) {
  return <>{world.current.enemies.map((enemy,index) => <DynamicModel key={index} url={enemy.kind==='snake'?URLS.snake:URLS.bot} height={enemy.kind==='snake'?.38:1.7} sample={() => { const e=world.current.enemies[index]!; const w=world.current; return {position:toScenePosition(e),rotationY:facingRotation(e.x>w.player.x?-1:1),animation:e.kind==='snake'?(e.stunned>0?'SnakeArmature|Snake_Idle':'SnakeArmature|Snake_Walk'):(e.stunned>0?'HitRecieve_1':'Run')}; }} />)}</>;
}

function Buildings({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  const w=world.current;
  return <group>{w.blocks.map((b,i) => {
    const p=toScenePosition({x:b.x+b.w/2,y:b.y+b.h/2});
    if(b.kind==='building') return <group key={i} position={p}>
      <StaticModel url={BUILDINGS[i%BUILDINGS.length]!} height={2.7+(i%3)*.45} position={[0,0,0]} rotationY={(i%2)*Math.PI} />
      <mesh position={[0,3.1+(i%3)*.45,0]}><sphereGeometry args={[.1,8,8]}/><meshStandardMaterial color={palette.danger} emissive={palette.danger} emissiveIntensity={1.4}/></mesh>
    </group>;
    if(b.kind==='wall') return <mesh key={i} position={[p[0],.75,p[2]]} castShadow receiveShadow><boxGeometry args={[b.w*.01,1.5,Math.max(.18,b.h*.01)]}/><meshStandardMaterial color={palette.wall} roughness={.82}/></mesh>;
    if(b.kind==='lift') return <group key={i} position={p}><mesh position-y={1} castShadow><boxGeometry args={[1.1,2,.8]}/><meshStandardMaterial color={palette.metal} metalness={.65} roughness={.35}/></mesh><Html center position={[0,2.3,0]}><span className="whitespace-nowrap rounded bg-destructive px-2 py-1 text-xs font-bold text-destructive-foreground">NO LIFT</span></Html></group>;
    return <group key={i} position={p}><mesh position-y={1.5} castShadow><cylinderGeometry args={[.06,.1,3,8]}/><meshStandardMaterial color={palette.wood}/></mesh><mesh position-y={2.8}><boxGeometry args={[1.3,.08,.08]}/><meshStandardMaterial color={palette.metal}/></mesh><pointLight color={palette.danger} intensity={5} distance={2} position-y={2.4}/></group>;
  })}</group>;
}

function SafeZone({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  const ring=useRef<Group>(null);
  useFrame(()=>{if(ring.current){const s=1+Math.sin(world.current.time*3)*.08;ring.current.scale.setScalar(s);ring.current.rotation.y=world.current.time*.35;}});
  return <group position={toScenePosition(world.current.safe)}>
    <group ref={ring}><mesh rotation-x={-Math.PI/2} position-y={.04}><ringGeometry args={[1.05,1.32,48]}/><meshStandardMaterial color={palette.safe} emissive={palette.safe} emissiveIntensity={1.8} side={DoubleSide}/></mesh></group>
    <pointLight color={palette.safe} intensity={18} distance={6} position-y={1.2}/>
    <StaticModel url={flag.url} height={2.5} position={[0,0,0]}/>
    <Html center position={[0,2.9,0]}><span className="whitespace-nowrap rounded-full bg-primary px-3 py-1 text-xs font-black text-primary-foreground shadow-lg">SAFE ZONE</span></Html>
  </group>;
}

function Gear({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  return <>{world.current.gear.map((g,i)=><group key={i} position={toScenePosition(g)} visible={!g.taken}>
    <StaticModel url={URLS.crate} height={.55} position={[0,0,0]}/>
    {g.kind==='boat'?<StaticModel url={URLS.boat} height={.35} position={[0,.65,0]}/>:g.kind==='shield'?<StaticModel url={URLS.shield} height={.65} position={[0,.65,0]}/>:<mesh position-y={.85} rotation-z={g.kind==='stick'?.5:0}><cylinderGeometry args={[.05,.05,g.kind==='stick'?1.1:.6,8]}/><meshStandardMaterial color={g.kind==='stick'?palette.wood:palette.danger} emissive={g.kind==='extinguisher'?palette.danger:palette.wood} emissiveIntensity={.35}/></mesh>}
    <pointLight color={palette.window} intensity={3} distance={2} position-y={.7}/>
  </group>)}</>;
}

function Water({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  const mesh=useRef<Group>(null);
  useFrame(()=>{const w=world.current;if(!mesh.current)return;const edge=(w.water-900)*.01;const depth=Math.max(0,edge+9);mesh.current.scale.z=Math.max(.001,depth);mesh.current.position.z=-9+depth/2;mesh.current.position.y=.09+Math.sin(w.time*1.5)*.025;});
  return <group><group ref={mesh}><mesh rotation-x={-Math.PI/2}><planeGeometry args={[26,1,32,8]}/><meshStandardMaterial color={palette.water} roughness={.2} metalness={.25} transparent opacity={.72}/></mesh></group>
    <group position={[0,.12,-1.2]}>{Array.from({length:12},(_,i)=><mesh key={i} position={[-1.7+i*.31,0,world.current.bridgeBroken&&i>3&&i<8?-2:0]} rotation-z={world.current.bridgeBroken&&i>3&&i<8?.5:0} castShadow><boxGeometry args={[.27,.12,1.25]}/><meshStandardMaterial color={palette.wood} roughness={.9}/></mesh>)}</group>
  </group>;
}

function Flames({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  const outer=useRef<InstancedMesh>(null),inner=useRef<InstancedMesh>(null); const dummy=useMemo(()=>new Object3D(),[]);
  useFrame(()=>{const w=world.current;for(let i=0;i<36;i++){const f=w.flames[i];const p=f?toScenePosition(f):[0,-20,0] as [number,number,number];const pulse=1+Math.sin(w.time*8+i)*.16;dummy.position.set(p[0],p[1]+.38,p[2]);dummy.scale.set(f ? .45*pulse : 0, f ? .9*pulse : 0, f ? .45*pulse : 0);dummy.rotation.y=w.time+i;dummy.updateMatrix();outer.current?.setMatrixAt(i,dummy.matrix);dummy.position.y+=.12;dummy.scale.multiplyScalar(.55);dummy.updateMatrix();inner.current?.setMatrixAt(i,dummy.matrix);}if(outer.current)outer.current.instanceMatrix.needsUpdate=true;if(inner.current)inner.current.instanceMatrix.needsUpdate=true;});
  return <group><instancedMesh ref={outer} args={[undefined,undefined,36]}><coneGeometry args={[.55,1,9]}/><meshStandardMaterial color={palette.danger} emissive={palette.fire} emissiveIntensity={2.2} roughness={.5}/></instancedMesh><instancedMesh ref={inner} args={[undefined,undefined,36]}><coneGeometry args={[.5,1,8]}/><meshStandardMaterial color={palette.fire} emissive={palette.fire} emissiveIntensity={2.4}/></instancedMesh>{[0,1,2].map(i=><FireLight key={i} index={i} world={world} color={palette.fire}/>)}</group>;
}
function FireLight({world,index,color}:{world:MutableRefObject<World>;index:number;color:string}){const light=useRef<PointLight>(null);useFrame(()=>{const f=world.current.flames[index];if(light.current&&f){light.current.position.set(...toScenePosition(f,.8));light.current.intensity=10+Math.sin(world.current.time*9+index)*3;}});return <pointLight ref={light} color={color} intensity={10} distance={4} decay={2}/>}

function Atmosphere({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  const mesh=useRef<InstancedMesh>(null),dummy=useMemo(()=>new Object3D(),[]); const count=28;
  useFrame(()=>{const w=world.current;for(let i=0;i<count;i++){const f=w.mode==='fire'?w.flames[i%Math.max(1,w.flames.length)]:undefined;const base=f?toScenePosition(f):[((i*89)%2400-1200)*.01,0,((i*137)%1800-900)*.01] as [number,number,number];const rise=(w.time*.16+i*.19)%3;dummy.position.set(base[0]+Math.sin(i*4)*.7,base[1]+.3+rise,base[2]+Math.cos(i)*.4);const s=.22+rise*.25;dummy.scale.set(s*1.4,s,s);dummy.rotation.set(i,w.time*.08+i,0);dummy.updateMatrix();mesh.current?.setMatrixAt(i,dummy.matrix);}if(mesh.current)mesh.current.instanceMatrix.needsUpdate=true;});
  return <instancedMesh ref={mesh} args={[undefined,undefined,count]} frustumCulled={false}><dodecahedronGeometry args={[1,0]}/><meshStandardMaterial color={palette.smoke} transparent opacity={world.current.mode==='fire'?.15:.08} depthWrite={false} roughness={1}/></instancedMesh>;
}

function Hazards({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  return <>{Array.from({length:6},(_,index)=><DynamicModel key={index} url={URLS.bomb} height={.55} sample={()=>{const h=world.current.hazards[index];if(!h)return {position:[0,-20,0],visible:false};const p=toScenePosition(h,Math.max(.25,(2-h.age)*3));return {position:p,visible:h.age<2.1,rotationY:h.age*4};}}/>)}{Array.from({length:6},(_,index)=><HazardRing key={index} index={index} world={world} color={palette.danger}/>)}</>;
}
function HazardRing({world,index,color}:{world:MutableRefObject<World>;index:number;color:string}){const ref=useRef<Group>(null);useFrame(()=>{const h=world.current.hazards[index];if(!ref.current)return;ref.current.visible=!!h;if(h){ref.current.position.set(...toScenePosition(h,.035));const s=1+Math.sin(h.age*9)*.1;ref.current.scale.setScalar(s);}});return <group ref={ref}><mesh rotation-x={-Math.PI/2}><ringGeometry args={[.75,.9,32]}/><meshBasicMaterial color={color} transparent opacity={.8} side={DoubleSide}/></mesh></group>}

function Vehicles({ world }: { world: MutableRefObject<World> }) {
  if(world.current.mode!=='war')return null;
  return <group>{[0,1].map(i=><DynamicModel key={i} url={URLS.tank} height={1.25} sample={()=>{const w=world.current;return {position:toScenePosition({x:550+i*1080,y:255+(w.time*45+i*530)%1100}),rotationY:Math.PI,animation:'TankArmature|Tank_Forward'};}}/>)}<DynamicModel url={URLS.helicopter} height={1.4} sample={()=>{const w=world.current;return {position:[((w.time*100)%2700-1350)*.01,5,-4],rotationY:Math.PI/2};}}/></group>;
}

function TablesAndTrees({ world }: { world: MutableRefObject<World> }) {
  const w=world.current;
  return <group>{w.tables.map((p,i)=><StaticModel key={i} url={URLS.table} height={.8} position={toScenePosition(p)}/>)}{w.mode!=='fire'&&Array.from({length:10},(_,i)=><StaticModel key={i} url={trees.url} height={2.1+(i%3)*.3} position={toScenePosition({x:90+(i*251)%2250,y:i%2?390:1370})}/>)}</group>;
}

function WorldContent({ world, palette }: { world: MutableRefObject<World>; palette: Palette }) {
  return <>
    <Ground world={world} palette={palette}/><Buildings world={world} palette={palette}/><SafeZone world={world} palette={palette}/>
    <TablesAndTrees world={world}/><Gear world={world} palette={palette}/><Survivors world={world}/><Enemies world={world}/><Player world={world} palette={palette}/>
    {world.current.mode==='flood'&&<Water world={world} palette={palette}/>} {world.current.mode==='fire'&&<Flames world={world} palette={palette}/>} <Vehicles world={world}/><Hazards world={world} palette={palette}/><Atmosphere world={world} palette={palette}/>
  </>;
}

export function SurvivalScene({ mode, world, keys, paused, palette, onReady }: { mode: GameMode; world: MutableRefObject<World>; keys: MutableRefObject<Set<string>>; paused: MutableRefObject<boolean>; palette: Palette; onReady: () => void }) {
  const start=sideCameraPosition(world.current.player);
  return <Canvas shadows dpr={[1,1.35]} camera={{position:start,fov:46,near:.1,far:70}} gl={{antialias:true,powerPreference:'high-performance'}}>
    <color attach="background" args={[palette.sky]}/><fogExp2 attach="fog" args={[palette.fog,mode==='fire'?.055:.032]}/>
    <hemisphereLight args={[palette.sky,palette.ground,.85]}/><directionalLight color={palette.paper} intensity={2.3} position={[-4,11,7]} castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-17} shadow-camera-right={17} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-camera-far={40}/>
    <Environment><Lightformer intensity={1.5} color={palette.window} position={[0,6,3]} scale={[12,4,1]}/><Lightformer intensity={.8} color={palette.fire} position={[-7,2,4]} rotation-y={Math.PI/2} scale={[7,2,1]}/></Environment>
    <Suspense fallback={null}><WorldContent world={world} palette={palette}/><AssetsReady onReady={onReady}/></Suspense>
    <Stepper world={world} keys={keys} paused={paused}/>
    <EffectComposer multisampling={0}><Bloom intensity={.42} luminanceThreshold={1.1} luminanceSmoothing={.25} mipmapBlur/><Vignette eskil={false} offset={.18} darkness={.62}/></EffectComposer>
  </Canvas>;
}
