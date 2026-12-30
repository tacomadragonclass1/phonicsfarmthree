import { beforeAll, describe, it } from 'vitest';
import type { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { dry, shoreWorld, wander } from './shoreWorld';

describe('the lake shore', () => {
  let world: PhysicsWorld;
  beforeAll(async () => { world = await shoreWorld(); });

  it('never lets him out on the water however he runs and jumps', () => {
    const body = world.createCharacter({ x: 0, y: 0.3, z: 20 });
    for (let seed = 1; seed <= 12; seed++) {
      body.teleport({ x: (seed % 5) * 3 - 6, y: 0.4, z: 17.5 });
      wander(world, body, seed, 25, () => {
        const { x, y, z } = body.position;
        if (!dry(x, z) || y < -1) throw new Error(`seed ${seed}: on the water at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
      });
    }
  }, 300_000);
});
