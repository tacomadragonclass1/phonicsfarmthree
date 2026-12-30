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

  const tour = [{ eye: [0, 20, 40], at: [0, 0, 0], seconds: 0 }, { eye: [-20, 9, 6], at: [-28, 5, -9], seconds: 3 }, { eye: [20, 6, 4], at: [27, 2, -11], seconds: 3 }] as const;
  const fly = (cut: Cutaway, seconds: number) => {
    const eyes = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      const eye = { x: 0, y: 5, z: 10 };
      cut.apply(eye, { x: 0, y: 0, z: 0 });
      eyes.push(eye);
      cut.update(1 / 60);
    }
    return eyes;
  };

  it('flies a tour from its first stop through all the others and home, without a jump', () => {
    const cut = new Cutaway();
    cut.fly(tour, { cut: true });
    const eyes = fly(cut, 6 + FLIGHT + 0.1);
    expect(eyes[0]).toEqual({ x: 0, y: 20, z: 40 });
    for (const { eye } of tour) expect(Math.min(...eyes.map(({ x, y, z }) => Math.hypot(x - eye[0], y - eye[1], z - eye[2])))).toBeLessThan(0.4);
    eyes.slice(1).forEach((eye, i) => expect(Math.hypot(eye.x - eyes[i].x, eye.y - eyes[i].y, eye.z - eyes[i].z)).toBeLessThan(0.8));
    expect(cut.active).toBe(false);
  });

  it('can be cut short, and still comes home smoothly', () => {
    const cut = new Cutaway();
    cut.fly(tour, { cut: true });
    const before = fly(cut, 2);
    cut.skip();
    const after = fly(cut, FLIGHT + 0.1);
    expect(Math.hypot(after[0].x - before[before.length - 1].x, after[0].z - before[before.length - 1].z)).toBeLessThan(0.6);
    expect(cut.active).toBe(false);
  });

  it('ends outright at a place too far away to fly home from, and warns before it does', () => {
    const cut = new Cutaway();
    cut.fly(tour, { cut: true, veil: 0.5 });
    fly(cut, 5.4);
    expect(cut.ending).toBe(false);
    fly(cut, 0.3);
    expect(cut.ending && cut.active && cut.share === 1).toBe(true);
    fly(cut, 0.4);
    expect(cut.active || cut.ending).toBe(false);
    cut.fly(tour, { cut: true, veil: 0.5 });
    fly(cut, 2);
    cut.skip();
    expect(cut.ending).toBe(true);
    fly(cut, 0.6);
    expect(cut.active).toBe(false);
  });
});
