import { describe, expect, it } from 'vitest';
import hill from '../src/world/hill.json';
import { HILL } from '../src/world/hill';

/** Distance from a point to the edge of the nearest road; negative is on it. */
function toRoad(x: number, z: number): number {
  let nearest = Infinity;
  for (const road of hill.roads) {
    for (let i = 1; i < road.points.length; i += 1) {
      const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t) - road.width / 2);
    }
  }
  return nearest;
}

describe('the hillside plan', () => {
  it('climbs a level at every bank and never steeper than 18 degrees on a road', () => {
    const top = hill.banks.reduce((sum, bank) => sum + bank.rise, 0);
    expect(Math.max(...hill.roads[0].points.map((p) => p[2]))).toBe(top);
    for (const road of hill.roads) {
      for (let i = 1; i < road.points.length; i += 1) {
        const [ax, az, ay] = road.points[i - 1], [bx, bz, by] = road.points[i];
        const slope = (Math.atan2(Math.abs(by - ay), Math.hypot(bx - ax, bz - az)) * 180) / Math.PI;
        expect(slope, `${road.name}, piece ${i}`).toBeLessThan(18);
      }
    }
  });

  it('starts every side road on the main road, at the same height', () => {
    const main = hill.roads[0].points.map((p) => p.join());
    for (const road of hill.roads.slice(1)) expect(main, road.name).toContain(road.points[0].join());
  });

  it('keeps everything solid off the roads and inside the bounds, with its own name', () => {
    const { west, east, north, south } = HILL.bounds;
    for (const p of HILL.placements) {
      const reach = p.model === 'cottage' ? 1.9 : 0.5;
      expect(toRoad(p.x, p.z), p.id).toBeGreaterThan(reach * (p.scale ?? 1));
      expect(p.x >= west && p.x <= east && p.z >= north && p.z <= south, p.id).toBe(true);
    }
    expect(new Set(HILL.placements.map((p) => p.id)).size).toBe(HILL.placements.length);
  });
});
