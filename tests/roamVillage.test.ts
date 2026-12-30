import { describe, expect, it } from 'vitest';
import gorge from '../src/world/gorge.json';
import { GORGE } from '../src/world/gorgeScene';
import { reaches, roam } from './roaming';

describe('roaming the village', () => {
  it('reaches every letter, and never falls or gets stuck', async () => {
    const { places, physics, body } = await roam(GORGE, false, { cell: 1.1, jumps: false });
    for (const { x, z } of [...GORGE.letters, ...(GORGE.laterPlaces ?? []).flat()]) expect(reaches(physics, body, places, x, z), `letter at ${x}, ${z}`).toBe(true);
    // Off the cliffs there is only the slide and the boardwalk: no long way down in one step.
    for (const p of places) for (const to of p.next) expect(p.y - places[to].y, `down from ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeLessThan(1.5);
    expect(Math.max(...places.map((p) => p.z))).toBeGreaterThan(gorge.bounds.south - 1);
  }, 300_000);
});
