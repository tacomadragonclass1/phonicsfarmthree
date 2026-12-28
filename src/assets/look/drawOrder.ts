import type * as THREE from 'three';

/** Near and small things first, wide things behind them last: a pixel already covered is not painted again. */
export const DRAW = { things: 0, grass: 1, rocks: 2, land: 3, water: 4, far: 5, sky: 6 } as const;

export function drawAt(root: THREE.Object3D, order: number): void {
  root.traverse((node) => { node.renderOrder = order; });
}

type Item = { groupOrder: number; renderOrder: number; z: number; id: number };

/** three sorts by material before distance; this puts the nearest first. */
export function nearestFirst(a: Item, b: Item): number {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id;
}
