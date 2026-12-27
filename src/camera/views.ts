import type { FollowCameraOptions, CloseUpShot } from './FollowCameraRig';

const DEG = Math.PI / 180;

/** Vertical, degrees. The same in every view: a view changes where the camera is, never the lens. */
export const FIELD_OF_VIEW = 45;

/** Walking about. The tilt leaves a strip of hazy sky along the top. */
export const WALKING_VIEW = {
  homeYaw: Math.PI,
  distance: 6.2,
  pitch: 22 * DEG,
  lookHeight: 1.4,
  yawRange: Math.PI,
  yawSpeed: 2.2,
  pitchMin: 10 * DEG,
  pitchMax: 50 * DEG,
  pitchSpeed: 1.2,
  distanceMin: 4,
  distanceMax: 10,
} as const satisfies FollowCameraOptions;

/** Chuck with a letter, or two people talking. */
export const CLOSE_UP: CloseUpShot = { distance: 4.4, pitch: 30 * DEG, lookHeight: 0.95 };
