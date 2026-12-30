import { describe, expect, it } from 'vitest';
import { LAKE } from '../src/world/lakeScene';
import { reaches, roam } from './roaming';

describe('roaming the lake', () => {
  it('reaches every keeper and the lever, and never falls or gets stuck', async () => {
    const { places, physics, body } = await roam(LAKE, true, { cell: 1.2, jumps: false });
    for (const { x, z } of LAKE.tricky?.keepers ?? []) expect(reaches(physics, body, places, x, z), `keeper at ${x}, ${z}`).toBe(true);
    const lever = LAKE.crossing?.lever ?? { x: 0, z: 0 };
    expect(reaches(physics, body, places, lever.x, lever.z)).toBe(true);
  }, 300_000);
});
