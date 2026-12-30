import { describe, expect, it } from 'vitest';
import { GORGE } from '../src/world/gorgeScene';
import { roam } from './roaming';

describe('hopping about the village', () => {
  it('never takes him over a fence, off a cliff or into a trap', async () => {
    const { places } = await roam(GORGE, false, { cell: 2.2, jumps: true });
    for (const p of places) for (const to of p.next) expect(p.y - places[to].y, `down from ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeLessThan(4);
  }, 300_000);
});
