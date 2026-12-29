import type { FollowCameraOptions, CloseUpShot } from './FollowCameraRig';

const DEG = Math.PI / 180;

/** Vertical, degrees. The same in every view: a view changes where the camera is, never the lens. */
export const FIELD_OF_VIEW = 45;

/** Walking about: high and far back, so a child sees where to go. Chuck is about a seventh of the picture's height. */
export const WALKING_VIEW = {
  homeYaw: Math.PI,
  distance: 12,
  pitch: 40 * DEG,
  lookHeight: 0.8,
  yawRange: Math.PI,
  yawSpeed: 2.2,
  pitchMin: 10 * DEG,
  pitchMax: 50 * DEG,
  pitchSpeed: 1.2,
  distanceMin: 3.5,
  distanceMax: 16,
} as const satisfies FollowCameraOptions;

/** Chuck with a letter, or two people talking: he fills nearly half the picture's height. */
export const CLOSE_UP: CloseUpShot = { distance: 3.9, pitch: 24 * DEG, lookHeight: 0.8 };

/** Chuck with a word held over his head: further off, to have both in the picture. */
export const SIGN_UP: CloseUpShot = { distance: 5.4, pitch: 20 * DEG, lookHeight: 1.25 };

/** The whole turntable from above its rim, so it reads as a circle, with room below for the play button. */
export const CHOOSE_VIEW: CloseUpShot = { distance: 6.2, pitch: 24 * DEG, lookHeight: 0.35 };

/** Annette and Chuck, both in the picture, while she speaks. */
export const TALK: CloseUpShot = { distance: 5.4, pitch: 13 * DEG, lookHeight: 0.95 };

/** The two of them beside the open book. */
export const BOOK_VIEW: CloseUpShot = { distance: 5.8, pitch: 12 * DEG, lookHeight: 1.0 };

/** Low in front of the slide, so he comes rushing down at the child. */
export const SLIDE_VIEW: CloseUpShot = { distance: 7, pitch: 7 * DEG, lookHeight: 1.3 };

/** Seconds a letter is shown close up, even to a child who never stops walking. */
export const LETTER_HOLD = 2;
