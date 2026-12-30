import { describe, expect, it } from 'vitest';
import { SafeGround } from '../src/game/SafeGround';

const DT = 1 / 60;
const start = { x: 0, y: 0, z: 0 };

describe('SafeGround', () => {
  it('leaves him alone while he walks and hops', () => {
    const safe = new SafeGround(start, -1);
    for (let t = 0; t < 20; t += DT) expect(safe.step(DT, { x: t, y: 0, z: 0 }, t % 1 > 0.7)).toBeNull();
  });

  it('brings him back to where he stood firmly a moment before he fell', () => {
    const safe = new SafeGround(start, -1);
    let x = 0, y = 0;
    for (let t = 0; t < 5; t += DT) safe.step(DT, { x: (x += 0.05), y, z: 0 }, true);
    let back = null;
    for (let i = 0; i < 120 && !back; i++) back = safe.step(DT, { x, y: (y -= 0.05), z: 0 }, false);
    expect(back?.y).toBe(0);
    expect(x - (back?.x ?? 0)).toBeGreaterThan(1.4);
    expect(x - (back?.x ?? 0)).toBeLessThan(3.2);
  });

  it('brings him back when he hangs somewhere without ever landing', () => {
    const safe = new SafeGround(start, -1);
    let back = null;
    for (let t = 0; t < 3 && !back; t += DT) back = safe.step(DT, { x: 4, y: 3, z: 0 }, false);
    expect(back).toEqual(start);
  });
});
