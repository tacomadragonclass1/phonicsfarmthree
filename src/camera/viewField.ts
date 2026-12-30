import { clamp } from '../core/math';

const DEG = Math.PI / 180;

/** How the camera likes to stand while he is about here. Between several of these it stands in between. */
export interface PlaceView {
  x: number;
  z: number;
  /** Degrees it is turned to the right of north. */
  turn: number;
  distance: number;
  /** Degrees down. */
  tilt: number;
  lookHeight?: number;
  /** Metres east and south of him that it looks at, to have more of the place in the picture than of the rock beside it. */
  aside?: readonly [number, number];
}

/** The rig's own terms for it. */
export interface HomeView {
  yaw: number;
  distance: number;
  pitch: number;
  lookHeight: number;
  asideX: number;
  asideZ: number;
}

/** Closer than this to a view's own spot, metres, it is that view and nearly nothing else. */
const NEAR = 1;

/** The nearest views, mixed: walking from one to the next, nothing ever jumps. */
export function viewAt(views: readonly PlaceView[], x: number, z: number, lookHeight: number): HomeView {
  const mix: HomeView = { yaw: 0, distance: 0, pitch: 0, lookHeight: 0, asideX: 0, asideZ: 0 };
  let sum = 0;
  for (const view of views) {
    const weight = 1 / ((view.x - x) ** 2 + (view.z - z) ** 2 + NEAR) ** 2;
    sum += weight;
    mix.yaw += weight * view.turn;
    mix.distance += weight * view.distance;
    mix.pitch += weight * view.tilt;
    mix.lookHeight += weight * (view.lookHeight ?? lookHeight);
    mix.asideX += weight * (view.aside?.[0] ?? 0);
    mix.asideZ += weight * (view.aside?.[1] ?? 0);
  }
  return {
    // North is -Z, half a turn.
    yaw: Math.PI - (mix.yaw / sum) * DEG,
    distance: mix.distance / sum,
    pitch: clamp((mix.pitch / sum) * DEG, 0.05, 1.4),
    lookHeight: mix.lookHeight / sum,
    asideX: mix.asideX / sum,
    asideZ: mix.asideZ / sum,
  };
}
