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
  { id: 'cottage', model: 'cottage', x: -4.0, z: -7.6, yaw: 16 },
  { id: 'tree', model: 'tree', x: 4.6, z: -5.4, yaw: 0 },
  { id: 'bush', model: 'bush', x: -0.7, z: -5.3, yaw: 20, scale: 1.15 },
  { id: 'rock', model: 'rock', x: 3.5, z: 1.6, yaw: -25 },
];

export const PLAYER_START = { x: -0.5, z: 0.9, yaw: 24 } as const;
export const LETTER_BLOCK = { letter: 'm', x: 1.25, z: 0.5 } as const;

/** Chuck is kept inside this square; past it the grass thins out into the haze. */
export const WALK_LIMIT = 13;
