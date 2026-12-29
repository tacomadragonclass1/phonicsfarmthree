import { beforeAll, describe, expect, it } from 'vitest';
import type { PhysicsWorld } from '../src/physics/PhysicsWorld';
import lake from '../src/world/lake.json';
import { LAKE } from '../src/world/lakeScene';
import { dry, shoreWorld } from './shoreWorld';

const { dock } = lake;

describe('the lake shore', () => {
  let world: PhysicsWorld;
  beforeAll(async () => { world = await shoreWorld(); });

  it('never lets him out on the water while the stones are down', () => {
    world.setEnabled('barrier', true);
    const body = world.createCharacter({ x: 0, y: 0.3, z: 20 });
    // From every metre of the south shore, straight at the lake and slanting both ways, then about at random.
    for (let x = -14; x <= 14; x += 1) for (const slant of [-1, -0.4, 0, 0.4, 1]) {
      body.teleport({ x, y: 0.4, z: 18.5 });
      for (let i = 0; i < 100; i++) {
        body.move(slant, -1, 1 / 60);
        world.step(1 / 60);
      }
      expect(dry(body.position.x, body.position.z), `from ${x} slanting ${slant}: ${body.position.x.toFixed(1)}, ${body.position.z.toFixed(1)}`).toBe(true);
    }
  }, 60_000);

  it('reaches the end of the pier', () => {
    const body = world.createCharacter({ x: 17, y: 0.6, z: 14.5 });
    for (const [x, z] of [[14.6, dock.z], [8.2, dock.z]]) for (let i = 0; i < 200; i++) {
      const dx = x - body.position.x, dz = z - body.position.z, d = Math.hypot(dx, dz) || 1;
      body.move(dx / d * Math.min(1, d), dz / d * Math.min(1, d), 1 / 60);
      world.step(1 / 60);
    }
    expect(Math.hypot(body.position.x - 8.2, body.position.z - dock.z)).toBeLessThan(0.5);
    expect(LAKE.tricky?.keepers.some(({ x, z }) => Math.hypot(x - 7.3, z - dock.z) < 1)).toBe(true);
  });
});
