import { describe, expect, it } from 'vitest';
import { Cutaway, FLIGHT } from '../src/camera/Cutaway';

describe('Cutaway', () => {
  it('flies there without a jump, waits, and comes back to where it began', () => {
    const cut = new Cutaway();
    cut.start({ eye: [30, 3, -20], at: [30, 1, -30] }, 2);
    let last = { x: 0, y: 5, z: 10 };
    let reached = 0;
    for (let t = 0; t < 2 * FLIGHT + 2.2; t += 1 / 60) {
      cut.update(1 / 60);
      const eye = { x: 0, y: 5, z: 10 };
      cut.apply(eye, { x: 0, y: 0, z: 0 });
      expect(Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z)).toBeLessThan(0.8);
      if (cut.arrived && eye.x === 30) reached += 1 / 60;
      last = eye;
    }
    expect(reached).toBeGreaterThan(1.8);
    expect(cut.active).toBe(false);
    expect(last).toEqual({ x: 0, y: 5, z: 10 });
  });
});
