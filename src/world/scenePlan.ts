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

/** One playable place, as plain data. */
export interface ScenePlan {
  ground: ModelId;
  /** Flowers and pebbles modelled for this ground, if there are any. */
  dressing?: ModelId;
  placements: readonly Placement[];
  /** Pines far off in the haze. Nobody can walk to these, so they have no colliders. */
  distantTrees: readonly { x: number; z: number; yaw: number; scale: number }[];
  start: { x: number; z: number; yaw: number };
  letter: { letter: string; x: number; z: number };
  /** Chuck is kept inside this. */
  bounds: { west: number; east: number; north: number; south: number };
  /** Grass rings are measured from the origin unless the plan covers a wide area evenly. */
  evenGrass?: boolean;
}
