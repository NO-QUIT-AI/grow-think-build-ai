import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import { Box3, Group, Vector3, type AnimationAction, type Object3D } from 'three';
import { SkeletonUtils } from 'three-stdlib';
import type { ScenePosition } from '@/lib/survival-scene';

export type ModelSample = {
  position: ScenePosition;
  rotationY?: number;
  animation?: string;
  visible?: boolean;
  scale?: number;
};

function normalizedClone(source: Object3D, height: number) {
  const object = SkeletonUtils.clone(source);
  object.traverse((child) => {
    if ('isMesh' in child && child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  object.updateMatrixWorld(true);
  const box = new Box3().setFromObject(object);
  const size = box.getSize(new Vector3());
  const scale = height / Math.max(size.y, 0.001);
  object.scale.setScalar(scale);
  object.updateMatrixWorld(true);
  box.setFromObject(object);
  const center = box.getCenter(new Vector3());
  object.position.set(-center.x, -box.min.y, -center.z);
  return object;
}

export function StaticModel({ url, height, position, rotationY = 0, scale = 1 }: {
  url: string; height: number; position: ScenePosition; rotationY?: number; scale?: number;
}) {
  const { scene } = useGLTF(url);
  const object = useMemo(() => normalizedClone(scene, height), [scene, height]);
  return <group position={position} rotation={[0, rotationY, 0]} scale={scale}><primitive object={object} /></group>;
}

export function DynamicModel({ url, height, sample, animationUrl }: {
  url: string; height: number; sample: () => ModelSample; animationUrl?: string;
}) {
  const group = useRef<Group>(null);
  const { scene, animations } = useGLTF(url);
  const animationSource = useGLTF(animationUrl ?? url);
  const object = useMemo(() => normalizedClone(scene, height), [scene, height]);
  const clips = useMemo(() => {
    const names = new Set<string>();
    object.traverse(node => names.add(node.name));
    return (animationUrl ? animationSource.animations : animations).map(clip => {
      const copy = clip.clone();
      copy.tracks = copy.tracks.filter(track => names.has(track.name.slice(0, track.name.lastIndexOf('.'))));
      return copy;
    });
  }, [object, animationUrl, animationSource.animations, animations]);
  const { actions } = useAnimations(clips, group);
  const current = useRef<AnimationAction | null>(null);
  const name = useRef('');
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const state = sample();
    g.position.set(...state.position);
    g.rotation.y = state.rotationY ?? 0;
    g.visible = state.visible ?? true;
    g.scale.setScalar(state.scale ?? 1);
    if (state.animation && state.animation !== name.current) {
      const next = actions[state.animation];
      if (next) {
        current.current?.fadeOut(0.14);
        next.reset().fadeIn(0.14).play();
        current.current = next;
        name.current = state.animation;
      }
    }
  });
  return <group ref={group}><primitive object={object} /></group>;
}
