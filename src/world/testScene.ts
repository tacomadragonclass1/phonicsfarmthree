import type { ModelId } from '../assets/manifest';

export interface Placement {
  id: string;
  model: ModelId;
  x: number;
  z: number;
  /** World yaw in degrees; 0 faces +Z, towards the home camera. */
  yaw: number;
  scale?: number;
}

/** The one test scene. The path itself is shaped in tools/blender/newlook/make_models.py. */
export const PLACEMENTS: readonly Placement[] = [
  { id: 'cottage', model: 'cottage', x: -4.7, z: -9.4, yaw: 18 },
  { id: 'tree', model: 'tree', x: 4.6, z: -7.8, yaw: 0 },
  { id: 'bush', model: 'bush', x: -1.0, z: -7.2, yaw: 20, scale: 1.15 },
  { id: 'bushYellow', model: 'bushYellow', x: -5.7, z: -3.3, yaw: 10 },
  { id: 'rock', model: 'rock', x: 3.25, z: 0.75, yaw: 8, scale: 1.12 },
];

/** The same pine, far off in the haze. Nobody can walk to these, so they have no colliders. */
export const DISTANT_TREES: readonly { x: number; z: number; yaw: number; scale: number }[] = [
  { x: -14.5, z: -20, yaw: 40, scale: 0.95 },
  { x: -10.5, z: -27, yaw: 150, scale: 1.15 },
  { x: 0.2, z: -24, yaw: 80, scale: 0.9 },
  { x: 2.6, z: -29, yaw: 200, scale: 1.2 },
  { x: 12.5, z: -23, yaw: 10, scale: 1.05 },
  { x: 16.5, z: -30, yaw: 270, scale: 1.25 },
];

export const PLAYER_START = { x: -0.5, z: 0.9, yaw: 24 } as const;
export const LETTER_BLOCK = { letter: 'm', x: 1.25, z: 0.5 } as const;

/** Chuck is kept inside this square; past it the grass thins out into the haze. */
export const WALK_LIMIT = 13;
