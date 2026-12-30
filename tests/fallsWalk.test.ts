import { describe, expect, it } from 'vitest';
import type { CharacterBody } from '../src/physics/CharacterBody';
import type { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { groundFromSky } from '../src/world/buildScene';
import { GORGE } from '../src/world/gorgeScene';
import north from '../src/world/north.json';
import { playable } from './playable';

/** Walks from spot to spot as a child would, and says where he got stuck. */
function walk(physics: PhysicsWorld, body: CharacterBody, spots: readonly (readonly number[])[]): string | null {
  const [x0, z0] = spots[0];
  body.teleport({ x: x0, y: groundFromSky(physics, x0, z0) + 0.1, z: z0 });
  for (const [x, z] of spots.slice(1)) {
    const left = (): number => Math.hypot(x - body.position.x, z - body.position.z);
    for (let i = 0; left() > 0.3; i++) {
      if (i > 1500) return `towards ${x}, ${z} at ${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)}, ${body.position.z.toFixed(1)}`;
      body.move((x - body.position.x) / left(), (z - body.position.z) / left(), 1 / 60);
      physics.step(1 / 60);
    }
  }
  return null;
}
const { ways } = north;
const [keyhole, first, second] = north.mesas.map((mesa) => mesa.path);

describe('the way to the great falls', () => {
  it('is shut at the red gate until it opens, then leads all the way down to Annette', async () => {
    const { physics, body } = await playable(GORGE, false);
    const way = [[-9.3, -12.4], ...ways.bridge.points, ...keyhole, ...ways['stair 1'].points, ...first, ...ways['stair 2'].points, ...second, ...ways['stair 3'].points, [-10.2, -70.2]];
    expect(walk(physics, body, way)).toMatch(/at -9\.\d, 10\.\d, -1[34]/);
    physics.setEnabled('red-gate', false);
    expect(walk(physics, body, way)).toBeNull();
    expect(walk(physics, body, [...way].reverse()), 'and back').toBeNull();
  }, 60_000);

  it('goes over the water everywhere, up to the tree and the pagoda, and behind the falls once they part', async () => {
    const { physics, body } = await playable(GORGE, false);
    const from = [-10.2, -70.2];
    expect(walk(physics, body, [from, [-8.9, -67.4], [-9, -65], [-11.8, -61], [-11.6, -57.6], ...ways.trail.points, [15, -53], [13, -46], [7.6, -42]]), 'the stones').toBeNull();
    expect(walk(physics, body, [from, ...ways.hops.points, ...ways.planks.points, ...ways['sky bridge'].points, [16.6, -62], [18.4, -60.4]]), 'the tree and the pagoda').toBeNull();
    const last = [from, [-11, -76.6], ...ways['falls stones'].points, [0, -85.4]];
    expect(walk(physics, body, last)).toMatch(/at -?0\.\d, 4\.\d, -80/);
    physics.setEnabled('falls', false);
    physics.setEnabled('gate-doors', false);
    expect(walk(physics, body, last), 'the moon gate').toBeNull();
  }, 60_000);
});
