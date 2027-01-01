import { describe, expect, it } from 'vitest';
import gorge from '../src/world/gorge.json';
import north from '../src/world/north.json';
import { GORGE } from '../src/world/gorgeScene';
import { modelsOf } from '../src/world/scenePlan';
import { SlideRide } from '../src/world/SlideRide';

function toLine(x: number, z: number, [ax, az]: number[], [bx, bz]: number[]): number {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
const solid = GORGE.placements.filter((p) => p.y === undefined);
const reach = (model: string): number => (/House$/.test(model) ? 1.7 : model === 'windmill' ? 1.75 : 0.4);

describe('the gorge plan', () => {
  it('climbs all the way to Mill Rock, never steeper than 30 degrees', () => {
    const points = gorge.walk.points;
    for (let i = 1; i < points.length; i++) {
      const [ax, az, ay] = points[i - 1], [bx, bz, by] = points[i];
      expect((Math.atan2(Math.abs(by - ay), Math.hypot(bx - ax, bz - az)) * 180) / Math.PI, `piece ${i}`).toBeLessThan(30);
    }
    expect(points[points.length - 1][2]).toBeCloseTo(gorge.towers[0].height, 0);
  });

  it('makes both ends of every ramp level, so no landing is a step', () => {
    const points = gorge.walk.points;
    for (let i = 2; i < points.length - 1; i++) {
      const turn = Math.abs(points[i][0] - points[i - 1][0]) < 1 || Math.abs(points[i + 1][0] - points[i][0]) < 1;
      if (turn && i > 2) expect(Math.abs(points[i][2] - points[i - 1][2]), `corner ${i}`).toBeLessThan(0.1);
    }
  });

  it('joins the two tops with the rope bridge', () => {
    const [mill, cottage] = gorge.towers;
    const { from, to } = gorge.highBridge;
    expect(Math.hypot(from[0] - mill.top[0], from[1] - mill.top[1])).toBeLessThan(mill.top[2]);
    expect(Math.hypot(to[0] - cottage.top[0], to[1] - cottage.top[1])).toBeLessThan(cottage.top[2]);
  });

  it('keeps solid things off the paths, with a name each', () => {
    for (const p of solid) {
      for (const path of gorge.paths) {
        for (let i = 1; i < path.points.length; i++) {
          expect(toLine(p.x, p.z, path.points[i - 1], path.points[i]), p.id).toBeGreaterThan(reach(p.model) * (p.scale ?? 1) + 0.35);
        }
      }
    }
    expect(new Set(GORGE.placements.map((p) => p.id)).size).toBe(GORGE.placements.length);
  });

  it('gives every letter its own spot, clear of anything solid', () => {
    expect(new Set(GORGE.letters.map((l) => l.letter)).size).toBe(GORGE.letters.length);
    for (const l of GORGE.letters) {
      for (const p of solid) expect(Math.hypot(p.x - l.x, p.z - l.z), `${l.letter} and ${p.id}`).toBeGreaterThan(reach(p.model) * (p.scale ?? 1) + 0.6);
    }
  });

  it('hides each round\'s letters in places of its own, clear of anything solid and of each other', () => {
    const rounds = [GORGE.letters, ...(GORGE.laterPlaces ?? [])];
    expect(rounds).toHaveLength(GORGE.rounds?.length ?? 0);
    rounds.forEach((places, i) => expect(places).toHaveLength(GORGE.rounds?.[i].letters.length ?? 0));
    const all = rounds.flat();
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.x},${a.z} and ${b.x},${b.z}`).toBeGreaterThan(2.5);
      for (const p of solid) expect(Math.hypot(p.x - a.x, p.z - a.z), `${a.x},${a.z} and ${p.id}`).toBeGreaterThan(reach(p.model) * (p.scale ?? 1) + 0.6);
    });
  });

  it('never lets a letter block one of the narrow ways at the falls', () => {
    for (const { x, z } of (GORGE.laterPlaces ?? []).flat()) {
      if (north.discs.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) continue;
      for (const [name, { half, points }] of Object.entries(north.ways)) for (let i = 1; i < points.length; i++) {
        expect(toLine(x, z, points[i - 1], points[i]), `${x},${z} on ${name}`).toBeGreaterThan(half + 0.75);
      }
    }
  });

  it('loads what it uses and nothing from the test scene', () => {
    const ids = modelsOf(GORGE);
    expect(ids).toEqual(expect.arrayContaining(['chuck', 'gorgeLand', 'gorgeRocks', 'gorgeWater', 'northLand', 'northWater', 'redGate', 'hut', 'windmill', 'shrub', 'blockP', 'blockE', 'communityBoard']));
    expect(ids).not.toContain('ground');
    expect(ids).not.toContain('dressing');
  });
});

describe('SlideRide', () => {
  it.each([['the cottage', gorge.slide, 5], ['the pagoda', north.slide, 6]] as const)('from %s only starts at the top, carries him down and lets go at the bottom', (_, points, longest) => {
    const slide = new SlideRide(points);
    const [x, z, y] = points[0];
    expect(slide.tryStart({ x, y: 0, z })).toBe(false);
    expect(slide.tryStart({ x: x + 3, y, z })).toBe(false);
    expect(slide.tryStart({ x, y, z })).toBe(true);
    let last = y, seconds = 0;
    while (slide.riding && seconds < 10) {
      const { position } = slide.step(1 / 60);
      expect(position.y).toBeLessThanOrEqual(last + 0.02);
      last = position.y;
      seconds += 1 / 60;
    }
    expect(last).toBeCloseTo(points[points.length - 1][2], 1);
    expect(seconds).toBeGreaterThan(1.5);
    expect(seconds).toBeLessThan(longest);
  });
});
