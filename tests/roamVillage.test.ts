import { describe, expect, it } from 'vitest';
import gorge from '../src/world/gorge.json';
import north from '../src/world/north.json';
import { GORGE } from '../src/world/gorgeScene';
import { reaches, roam } from './roaming';

describe('roaming the village', () => {
  it('reaches every letter, never falls or gets stuck, and stays this side of the red gate', async () => {
    const { places, physics, body } = await roam(GORGE, false, { cell: 1.1, jumps: false });
    expect(GORGE.letters.filter(({ x, z }) => !reaches(physics, body, places, x, z)), 'letters out of reach').toEqual([]);
    // Off the cliffs there is only the slide and the boardwalk: no long way down in one step.
    for (const p of places) for (const to of p.next) expect(p.y - places[to].y, `down from ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} to ${places[to].x.toFixed(1)}, ${places[to].y.toFixed(1)}, ${places[to].z.toFixed(1)}`).toBeLessThan(1.5);
    // The other hill reaches further north, but has no gate.
    expect(Math.min(...places.filter((p) => p.x < 0).map((p) => p.z))).toBeGreaterThan(north.redGate.z);
    expect(Math.max(...places.map((p) => p.z))).toBeGreaterThan(gorge.bounds.south - 1);
  }, 300_000);
});
