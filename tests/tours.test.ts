import { describe, expect, it } from 'vitest';
import { Cutaway } from '../src/camera/Cutaway';
import { GORGE } from '../src/world/gorgeScene';
import { LAKE } from '../src/world/lakeScene';

/** How tall a thing stands and how far it spreads, metres, at scale 1; low ones the camera never comes down to are left out. */
const SIZE: Partial<Record<string, readonly [number, number]>> = {
  roundTree: [6.5, 2.6], blossomTree: [6, 2.6], bamboo: [7.5, 1.7], wishingTree: [8.5, 3.6], bellHouse: [6, 3.2],
  teaHouse: [7.5, 3.4], whiteHouse: [6, 3.4], stiltHouse: [5.5, 3.2], roundHouse: [5.5, 3], crystalCave: [5, 3],
};

const TO_FALLS = { ...GORGE, tour: GORGE.beyond?.flight };

describe.each([['the gorge', GORGE, 16], ['the way to the falls', TO_FALLS, 24], ['the lake', LAKE, 16]] as const)('the flight over %s', (_, plan, longest) => {
  it('goes round or over every tree and house, up to its last stop', () => {
    const cut = new Cutaway();
    const tour = plan.tour ?? [];
    cut.fly(tour, { cut: true });
    const seconds = tour.reduce((sum, stop) => sum + stop.seconds, 0);
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(longest);
    for (let t = 0; t < seconds; t += 0.05) {
      const eye = { x: 0, y: 0, z: 0 };
      cut.apply(eye, { x: 0, y: 0, z: 0 });
      for (const { id, model, x, z, y = 0, scale = 1 } of plan.placements) {
        const size = SIZE[model];
        if (!size || y > 1) continue;
        if (Math.hypot(eye.x - x, eye.z - z) < size[1] * scale && eye.y < size[0] * scale) throw new Error(`through ${id} at ${t.toFixed(2)} s, ${eye.x.toFixed(1)}, ${eye.y.toFixed(1)}, ${eye.z.toFixed(1)}`);
      }
      cut.update(0.05);
    }
  });
});
