/**
 * What happens when he pulls the lever, seconds from the pull: the giant wakes and looks (LOOK), reaches down (REACH),
 * has the lock in his hand (GRAB), pulls its heart off (PULL), sets the heart in his necklace (SET) and is at rest again (DONE).
 * The game's story, the statue and the camera's flight all keep to it.
 */
export const GIANT = { look: 1.1, reach: 3.5, grab: 6.1, pull: 6.9, set: 9.7, done: 11.8 } as const;

/** How wide his eyes stay open when this many locks are off: a little more each time. */
export const EYES: readonly number[] = [0, 0.25, 0.38, 0.5, 0.62, 0.74];

/** Which setting of the necklace each heart goes to: the middle first, then outwards. */
export const SETTINGS: readonly number[] = [2, 1, 3, 0, 4];
