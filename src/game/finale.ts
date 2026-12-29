import type { FlightStop } from '../camera/Cutaway';
import { ASLEEP, ROUND_FROM, wayAt } from '../world/dragonPath';
import lake from '../world/lake.json';

/** Metres a second: tearing about the lake, and going round it at his ease. */
const FAST = 11.5;
const EASY = 5;
/** Seconds to get up to speed, and to slow down again. */
const SPURT = 1.4;

/**
 * The end of the lake, seconds from the last heart going home. His eyes open (EYES), he sets off (SWIM); once he is going round at his ease (`ROUND`)
 * everybody comes to the island and dances.
 */
const EYES = 2.6;
const SWIM = 3.6;
/** From his start until he slows down. */
const TEARING = (ROUND_FROM - ASLEEP) / FAST + SPURT / 2;
const ROUND = SWIM + TEARING;
export const FINALE = {
  stir: 0.4, eyes: EYES, swim: SWIM, round: ROUND, place: ROUND - 1.5, annette: ROUND + 5.0, keepers: ROUND + 7.4, music: ROUND + 7.8, done: ROUND + 26,
} as const;
/** The party goes on this long after the music starts, seconds. */
export const PARTY = 66;
/** Seconds to a beat: the band, and everybody dancing, keep to it. */
export const BEAT = 60 / 118;

/** Metres along his way, this long after he sets off. */
export function swumBy(time: number): number {
  if (time <= 0) return ASLEEP;
  const gone = time < SPURT ? (FAST * time * time) / (2 * SPURT) : FAST * (time - SPURT / 2);
  const past = time - TEARING;
  // From fast to easy over SPURT, then on for ever.
  const lost = past <= 0 ? 0 : past < SPURT ? ((FAST - EASY) * past * past) / (2 * SPURT) : (FAST - EASY) * (past - SPURT / 2);
  return ASLEEP + gone - lost;
}

/** Each time his head breaks the water before the round, up or down, seconds from his start. */
export const BREACHES: readonly { at: number; up: boolean }[] = (() => {
  const out: { at: number; up: boolean }[] = [];
  let over = false;
  for (let t = 0; t < TEARING - 0.2; t += 0.02) {
    const now = wayAt(swumBy(t), { x: 0, y: 0, z: 0 }).y > lake.water;
    if (now !== over) out.push({ at: t, up: now });
    over = now;
  }
  return out;
})();

/** Seconds between the places a chasing camera is given. */
const CHASE = 0.8;

/** From the giant's chest down to the eyes in the water, after him through every leap, back for all of it at once, then in among the dancers. */
export function finaleFlight(): FlightStop[] {
  const stops: FlightStop[] = [
    { eye: [3, 14, 16], at: [2.5, -0.5, 3.4], seconds: 1.5 },
    { eye: [6.6, 6.2, 9.6], at: [8.4, -0.5, 0.9], seconds: EYES - 1.5 + 0.4 },
  ];
  let last = EYES + 0.4;
  for (let t = SWIM + CHASE; t < ROUND - 0.3; t += CHASE) {
    const { x, y, z } = wayAt(swumBy(t - SWIM) - 1.0, { x: 0, y: 0, z: 0 });
    const high = Math.max(0, y - lake.water);
    stops.push({ eye: [x * 0.62, 4.6 + 0.25 * high, z + 15.5], at: [x, 0.8 + 0.72 * high, z], seconds: t - last });
    last = t;
  }
  const then = (at: number, eye: FlightStop['eye'], look: FlightStop['at'], still = false): void => { stops.push({ eye, at: look, seconds: at - last, still }); last = at; };
  then(ROUND + 1.6, [0, 14, 31], [0, 11, -12]);
  then(ROUND + 3.0, [0, 13, 29], [0, 11, -12], true);
  // In front of the dragon, who goes by behind the camera from now on; then up over his back.
  then(FINALE.annette - 0.2, [0, 3.0, 1.2], [0, 2.1, -5], true);
  then(FINALE.keepers + 0.4, [0, 3.4, 1.7], [0, 2.0, -5], true);
  then(FINALE.music + 5.2, [-0.5, 3.6, 1.7], [0, 2.1, -5], true);
  then(FINALE.music + 7.0, [-1.4, 11, 4], [0, 9.5, -13]);
  then(FINALE.music + 8.4, [-2.4, 12.5, 14], [0, 11.4, -13], true);
  then(FINALE.music + 11.6, [2.4, 12.5, 15], [0, 11.4, -13], true);
  then(FINALE.done - 2.4, [0, 15, 32], [0, 10.5, -10]);
  return stops;
}
