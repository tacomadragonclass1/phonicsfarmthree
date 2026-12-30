import type { ModelId } from '../assets/manifest';
import type { Placement, ScenePlan } from './scenePlan';

/** Metres past the unseen fence: he stops with the leaves right in front of him. */
const BEHIND = 0.75;
const APART = 3.1;
const KINDS: readonly { model: ModelId; scale: number }[] = [
  { model: 'lightBush', scale: 0.8 }, { model: 'lightGold', scale: 0.75 }, { model: 'lightBush', scale: 0.62 }, { model: 'lightBush', scale: 0.9 }, { model: 'lightGold', scale: 0.6 },
];

/**
 * Low bushes along the edges of a place, so that he sees where it ends instead of bumping into nothing.
 * Low, because the south ones stand between him and the camera. `free` says where one may grow.
 */
export function hedge({ west, east, south }: ScenePlan['bounds'], sideFrom: number, free: (x: number, z: number) => boolean): Placement[] {
  const spots: [number, number][] = [];
  for (let x = west; x <= east; x += APART) spots.push([x, south + BEHIND]);
  for (let z = sideFrom; z < south - 1; z += APART) spots.push([west - BEHIND, z + 1], [east + BEHIND, z]);
  return spots.map(([x, z], i) => {
    const { model, scale } = KINDS[(i * 7) % KINDS.length];
    // Not in a ruled line; only outwards, or he would be held further in.
    const out = 0.45 * ((i * 0.618) % 1);
    return { id: `hedge ${i}`, model, scale, x: x < west ? x - out : x > east ? x + out : x + out, z: z > south ? z + out : z, yaw: (i * 137) % 360 };
  }).filter((at) => free(at.x, at.z));
}
