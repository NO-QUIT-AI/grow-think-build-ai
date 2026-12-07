import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { CanvasTexture, Group, InstancedMesh, Object3D, RepeatWrapping, SRGBColorSpace } from 'three';
import { jumpHeight, stepRunner, type Runner } from '@/lib/survival-runner';
import type { Palette } from './SurvivalScene';
import { DynamicModel, StaticModel } from './Model';
import character from '@/assets/models/survival-soldier.glb.asset.json';
import animation from '@/assets/models/survival-rescue-runner.glb.asset.json';
import buildingA from '@/assets/models/survival-building-a.glb.asset.json';
import buildingB from '@/assets/models/survival-building-b.glb.asset.json';
import crate from '@/assets/models/survival-crate.glb.asset.json';
import helicopter from '@/assets/models/survival-helicopter.glb.asset.json';
import tank from '@/assets/models/survival-tank.glb.asset.json';

type Props = { state: MutableRefObject<Runner>; paused: MutableRefObject<boolean>; palette: Palette; onReady: () => void };
const laneZ = (lane: number) => (lane - 1) * 2;

function Stepper({ state, paused }: Pick<Props, 'state' | 'paused'>) {
  useFrame((_, delta) => { if (!paused.current && !document.hidden) stepRunner(state.current, delta); }, -2);
  return null;
}
function CameraRig({ state }: Pick<Props, 'state'>) {
  useFrame(({ camera }, delta) => {
    const z = laneZ(state.current.visualLane), k = Math.min(1, delta * 6);
    camera.position.x += (-5.2 - camera.position.x) * k; camera.position.y += (3.3 - camera.position.y) * k; camera.position.z += (z * .55 - camera.position.z) * k;
    camera.lookAt(7, 1.1, z * .35);
  }, -1);
  return null;
}
function Road({ state, palette }: Pick<Props, 'state' | 'palette'>) {
  const ref = useRef<Group>(null);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) { ctx.fillStyle = palette.road; ctx.fillRect(0, 0, 256, 256); ctx.fillStyle = palette.line; ctx.globalAlpha = .13;
      for (let i = 0; i < 1700; i++) ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 1);
    }
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping; map.repeat.set(24, 4); return map;
  }, [palette]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => { texture.offset.x = state.current.distance / 100; if (ref.current) ref.current.position.x = -(state.current.distance % 6); });
  return <group>
    <mesh rotation-x={-Math.PI / 2} position={[20, -.03, 0]} receiveShadow><planeGeometry args={[140, 38]}/><meshStandardMaterial color={palette.ground} roughness={1}/></mesh>
    <mesh rotation-x={-Math.PI / 2} position={[20, 0, 0]} receiveShadow><planeGeometry args={[140, 6.5]}/><meshStandardMaterial map={texture} roughness={.95}/></mesh>
    <group ref={ref}>{Array.from({ length: 16 }, (_, i) => [-1, 1].map(z => <mesh key={`${i}-${z}`} rotation-x={-Math.PI / 2} position={[i * 6 - 12, .01, z]}><planeGeometry args={[2, .07]}/><meshBasicMaterial color={palette.roadLine}/></mesh>))}</group>
    {[-3.4, 3.4].map(z => <mesh key={z} position={[20, .1, z]} receiveShadow><boxGeometry args={[140, .2, .4]}/><meshStandardMaterial color={palette.wall} roughness={.9}/></mesh>)}
    {state.current.mode === 'flood' && [-6, 6].map(z => <mesh key={z} rotation-x={-Math.PI / 2} position={[20, .04, z]}><planeGeometry args={[140, 4]}/><meshStandardMaterial color={palette.water} transparent opacity={.8} metalness={.25} roughness={.2}/></mesh>)}
  </group>;
}
function City({ state, palette }: Pick<Props, 'state' | 'palette'>) {
  const groups = useRef<(Group | null)[]>([]);
  useFrame(() => { for (let i = 0; i < 8; i++) { const g = groups.current[i]; if (g) { g.position.x = ((i * 15 - state.current.distance) % 120 + 120) % 120 - 24; g.rotation.z = state.current.mode === 'earthquake' ? Math.sin(state.current.time * 12 + i) * .008 : 0; } } });
  return <>{Array.from({ length: 8 }, (_, i) => <group key={i} ref={g => { groups.current[i] = g; }} position={[i * 15 - 24, 0, i % 2 ? -7 : 8]}>
    <StaticModel url={i % 2 ? buildingA.url : buildingB.url} height={4 + (i % 3)} position={[0, 0, 0]}/>
    {(state.current.mode === 'fire' || state.current.mode === 'war') && <><mesh position={[1, .5, 2]}><coneGeometry args={[.6, 1.7, 7]}/><meshStandardMaterial color={palette.fire} emissive={palette.fire} emissiveIntensity={2}/></mesh><mesh position={[1, 2.5, 2]}><dodecahedronGeometry args={[1, 0]}/><meshStandardMaterial color={palette.smoke} transparent opacity={.4}/></mesh></>}
  </group>)}</>;
}
function Coins({ state, palette }: Pick<Props, 'state' | 'palette'>) {
  const ref = useRef<InstancedMesh>(null), dummy = useMemo(() => new Object3D(), []);
  useFrame(() => {
    let index = 0;
    for (const item of state.current.items) if (item.kind === 'coin' && !item.done && index < 32) {
      dummy.position.set(item.at - state.current.distance, .9 + Math.sin(state.current.time * 3 + item.id) * .1, laneZ(item.lane)); dummy.rotation.set(Math.PI / 2, 0, state.current.time * 2); dummy.scale.setScalar(1); dummy.updateMatrix(); ref.current?.setMatrixAt(index++, dummy.matrix);
    }
    while (index < 32) { dummy.scale.setScalar(0); dummy.updateMatrix(); ref.current?.setMatrixAt(index++, dummy.matrix); }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, 32]} frustumCulled={false}><cylinderGeometry args={[.25, .25, .08, 12]}/><meshStandardMaterial color={palette.roadLine} metalness={.7} roughness={.25} emissive={palette.roadLine} emissiveIntensity={.35}/></instancedMesh>;
}
function Obstacles({ state, palette }: Pick<Props, 'state' | 'palette'>) {
  const groups = useRef<(Group | null)[]>([]);
  useFrame(() => { const items = state.current.items.filter(i => ['barrier', 'beam', 'rubble'].includes(i.kind) && !i.done); for (let n = 0; n < 16; n++) { const g = groups.current[n], item = items[n]; if (!g) continue; g.visible = Boolean(item); if (!item) continue; g.position.set(item.at - state.current.distance, 0, laneZ(item.lane)); g.children.forEach((c, i) => { c.visible = i === (item.kind === 'barrier' ? 0 : item.kind === 'beam' ? 1 : 2); }); } });
  return <>{Array.from({ length: 16 }, (_, n) => <group key={n} ref={g => { groups.current[n] = g; }}>
    <group><mesh position-y={.5} castShadow><boxGeometry args={[.55, 1, 1.5]}/><meshStandardMaterial color={palette.danger}/></mesh><mesh position-y={.65}><boxGeometry args={[.57, .15, 1.52]}/><meshStandardMaterial color={palette.paper}/></mesh></group>
    <group><mesh position-y={1.6} castShadow><boxGeometry args={[1, .55, 1.8]}/><meshStandardMaterial color={palette.metal}/></mesh>{[-.85, .85].map(z => <mesh key={z} position={[0, .85, z]} castShadow><boxGeometry args={[.25, 1.7, .15]}/><meshStandardMaterial color={palette.danger}/></mesh>)}</group>
    <group><StaticModel url={crate.url} height={2.1} position={[0, 0, 0]}/></group>
  </group>)}</>;
}
function People({ state }: Pick<Props, 'state'>) {
  return <>{[0, 1, 2].map(index => <DynamicModel key={index} url={animation.url} height={1.4} sample={() => { const person = state.current.items.filter(i => i.kind === 'person' && !i.done)[index]; return { position: person ? [person.at - state.current.distance, 0, laneZ(person.lane)] : [0, -20, 0], visible: Boolean(person), animation: 'CharacterArmature|Wave', rotationY: -Math.PI / 2 }; }}/>)}</>;
}
function Models({ state, palette, onReady }: Pick<Props, 'state' | 'palette' | 'onReady'>) {
  const ready = useRef(false);
  useFrame(() => { if (!ready.current) { ready.current = true; onReady(); } });
  return <>
    <City state={state} palette={palette}/><Obstacles state={state} palette={palette}/><People state={state}/>
    <DynamicModel url={character.url} height={1.85} sample={() => { const s = state.current; return { position: [0, jumpHeight(s), laneZ(s.visualLane)], rotationY: Math.PI / 2, animation: s.slide > 0 ? 'CharacterArmature|Duck' : jumpHeight(s) > .05 ? 'CharacterArmature|Jump_Idle' : s.status === 'running' ? 'CharacterArmature|Run_Gun' : 'CharacterArmature|Idle_Gun',  visible: s.invincible <= 0 || Math.floor(s.time * 12) % 2 === 0 }; }}/>
    {state.current.mode === 'war' && <><DynamicModel url={helicopter.url} height={1.6} sample={() => ({ position: [14 + Math.sin(state.current.time * .5) * 8, 7, -5], rotationY: Math.PI / 2 })}/><StaticModel url={tank.url} height={1.5} position={[12, 0, -5]}/></>}
  </>;
}
export function RunnerScene(props: Props) {
  const { palette } = props;
  return <Canvas shadows dpr={1} camera={{ position: [-5.2, 3.3, 0], fov: 62, near: .1, far: 120 }} onCreated={({ camera }) => camera.lookAt(7, 1.1, 0)} gl={{ antialias: true }}>
    <color attach="background" args={[palette.sky]}/><fog attach="fog" args={[palette.fog, 28, 95]}/>
    <hemisphereLight args={[palette.paper, palette.ground, 1.4]}/><directionalLight color={palette.paper} intensity={2.5} position={[-4, 12, 5]} castShadow shadow-mapSize={[512, 512]} shadow-camera-left={-14} shadow-camera-right={18} shadow-camera-top={12} shadow-camera-bottom={-12}/>
    <Environment resolution={64}><Lightformer intensity={1.5} color={palette.window} position={[0, 8, 0]} scale={[16, 16, 1]} rotation-x={-Math.PI / 2}/></Environment>
    <Road state={props.state} palette={palette}/><Coins state={props.state} palette={palette}/>
    <Suspense fallback={null}><Models state={props.state} palette={palette} onReady={props.onReady}/></Suspense>
    <Stepper state={props.state} paused={props.paused}/><CameraRig state={props.state}/>
  </Canvas>;
}