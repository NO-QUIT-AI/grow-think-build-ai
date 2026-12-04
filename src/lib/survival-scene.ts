import type { Point } from './survival-world';

export const SCENE_SCALE = 0.01;
export type ScenePosition = [number, number, number];

export function toScenePosition(point: Point, height = 0): ScenePosition {
  return [(point.x - 1200) * SCENE_SCALE, height, (point.y - 900) * SCENE_SCALE];
}

export function sideCameraPosition(player: Point): ScenePosition {
  return [(player.x - 1200) * SCENE_SCALE, 4.2, 11.5];
}

export function facingRotation(facing: number): number {
  return facing < 0 ? -Math.PI / 2 : Math.PI / 2;
}
