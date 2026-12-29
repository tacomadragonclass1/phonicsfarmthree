import * as THREE from 'three';

/** Rings run out over the water from this many places. */
export const STIR_SPOTS = 6;

/** Shared by the water and what sleeps in it: how strongly it is stirring, 0..1, and how far the churning has got. */
export const STIR = {
  uStir: { value: 0 },
  uChurn: { value: 0 },
  uSpots: { value: Array.from({ length: STIR_SPOTS }, () => new THREE.Vector2()) },
};
