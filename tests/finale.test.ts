import { describe, expect, it } from 'vitest';
import { Cutaway } from '../src/camera/Cutaway';
import { ASLEEP, HEAD, LENGTH, ROUND_FROM, wayAt } from '../src/world/dragonPath';
import { BREACHES, FINALE, finaleFlight, swumBy } from '../src/game/finale';
import lake from '../src/world/lake.json';

const at = (metres: number) => wayAt(metres, { x: 0, y: 0, z: 0 });

describe('the dragon\'s way through the lake', () => {
  it('starts with all of him where he slept', () => {
    expect(Math.hypot(at(ASLEEP).x - HEAD.x, at(ASLEEP).z - HEAD.z)).toBeLessThan(0.3);
    expect(ASLEEP).toBeGreaterThanOrEqual(LENGTH);
  });

  it('has no jump or sharp corner anywhere, nor where the round begins and closes', () => {
    for (let m = 0; m < ROUND_FROM + 200; m += 0.5) {
      const a = at(m), b = at(m + 0.5), c = at(m + 1);
      const [ux, uy, uz, vx, vy, vz] = [b.x - a.x, b.y - a.y, b.z - a.z, c.x - b.x, c.y - b.y, c.z - b.z];
      const long = Math.hypot(ux, uy, uz);
      // Half a metre, and at the join what is left of a step.
      expect(long).toBeLessThan(0.8);
      expect((ux * vx + uy * vy + uz * vz) / (long * Math.hypot(vx, vy, vz))).toBeGreaterThan(0.85);
    }
  });

  it('leaps three times, each higher than the last', () => {
    expect(BREACHES.map(({ up }) => up)).toEqual([true, false, true, false, true, false]);
    const tops = [0, 2, 4].map((i) => {
      let top = -9;
      for (let t = BREACHES[i].at; t < BREACHES[i + 1].at; t += 0.05) top = Math.max(top, at(swumBy(t)).y);
      return top;
    });
    expect(tops[1]).toBeGreaterThan(tops[0] + 1);
    expect(tops[2]).toBeGreaterThan(tops[1] + 1);
  });

  it('goes round for ever over the head of anyone on the stones, and clear of the locks, the pier and the island', () => {
    const { halfWidth } = lake.crossing;
    for (let m = ROUND_FROM; m < ROUND_FROM + 70; m += 0.25) {
      const { x, y, z } = at(m);
      if (Math.abs(x) < halfWidth + 0.3) expect(y - 1.3).toBeGreaterThan(2);
      for (const [lx, lz] of lake.locks) expect(Math.hypot(x - lx, z - lz)).toBeGreaterThan(2);
      expect(Math.hypot(x - lake.dais.x, z - lake.dais.z)).toBeGreaterThan(lake.dais.radius + 1);
      if (x > lake.dock.west && x < lake.dock.end) expect(z).toBeLessThan(lake.dock.z - lake.dock.endHalf - 1);
    }
  });

  it('is filmed for exactly as long as it takes, the camera never under water', () => {
    const flight = finaleFlight();
    expect(flight.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(FINALE.done - 2.4, 5);
    for (const { eye, seconds } of flight) { expect(eye[1]).toBeGreaterThan(2.5); expect(seconds).toBeGreaterThan(0.2); }
  });
});

describe('the camera among the dancers', () => {
  it('keeps out of the dragon, and out of the dancers\' faces', () => {
    const cut = new Cutaway();
    cut.fly(finaleFlight(), { cut: true });
    for (let t = 0; t < FINALE.done - 2.5; t += 0.05) {
      const eye = { x: 0, y: 0, z: 0 };
      cut.apply(eye, { x: 0, y: 0, z: 0 });
      cut.update(0.05);
      expect(eye.z).toBeGreaterThan(1);
      if (t < FINALE.round) continue;
      for (let behind = 0; behind < LENGTH; behind += 0.5) {
        const body = at(swumBy(t - FINALE.swim) - behind);
        expect(Math.hypot(eye.x - body.x, eye.y - body.y, eye.z - body.z), `at ${t.toFixed(1)} s`).toBeGreaterThan(t > FINALE.annette && t < FINALE.music + 5 ? 2.3 : 1.4);
      }
    }
  });
});
