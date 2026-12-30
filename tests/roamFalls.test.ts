import type { BlockState } from '../src/core/contracts';
import { CarryRules } from '../src/game/CarryRules';
import { describe, expect, it } from 'vitest';
import { GORGE } from '../src/world/gorgeScene';
import { roam, roomFor } from './roaming';

describe('roaming the great falls', () => {
  it('reaches every letter, and never falls or gets stuck', async () => {
    const { places, physics, body } = await roam({ ...GORGE, start: GORGE.beyond?.start ?? GORGE.start }, false, { cell: 1.0, jumps: false });
    expect((GORGE.laterPlaces ?? []).flat().filter(({ x, z }) => !roomFor(physics, body, places, x, z)), 'letters out of reach').toEqual([]);
    // Only the stairs, planks and bridges lead down.
    for (const p of places) for (const to of p.next) expect(p.y - places[to].y, `down from ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeLessThan(2);

    // Wherever he puts a letter down, he can pick it up again.
    const letter: BlockState = { id: 'letter', letter: 'p', position: { x: 0, y: 0, z: 0 }, carried: false, pedestalId: null, silentDrops: false };
    const rules = new CarryRules({ world: physics, blocks: [letter], pedestals: [], activatables: [] });
    const stuck = new Map<(typeof places)[number], number>();
    for (const at of places) for (let k = 0; k < 8; k++) {
      const heading = { x: Math.sin((k * Math.PI) / 4), z: Math.cos((k * Math.PI) / 4) };
      letter.position = { x: at.x + heading.x * 0.2, y: at.y + 0.02, z: at.z + heading.z * 0.2 };
      rules.step(at, heading, true);
      expect(rules.carried).toBe(letter);
      rules.step(at, heading, true);
      if (rules.carried) { rules.releaseCarried(); stuck.set(at, (stuck.get(at) ?? 0) + 1); continue; }
      const { x, y, z } = letter.position;
      expect(Math.abs(y - at.y), `put down from ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(1);
    }
    // And nearly everywhere he can put it down, whichever way he looks.
    const nowhere = [...stuck].filter(([, ways]) => ways === 8);
    expect(nowhere.length / places.length, nowhere.map(([{ x, y, z }]) => `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`).join('; ')).toBeLessThan(0.03);
  }, 300_000);
});
