import { beforeAll, describe, it } from 'vitest';
import type { PhysicsWorld } from '../src/physics/PhysicsWorld';
import lake from '../src/world/lake.json';
import { dry, shoreWorld, wander } from './shoreWorld';

const { dais, crossing } = lake;

describe('the lake shore', () => {
  let world: PhysicsWorld;
  beforeAll(async () => { world = await shoreWorld(); });

  it('keeps him on the stones, the steps and the front of the dais once they are up', () => {
    world.setEnabled('barrier', false);
    const body = world.createCharacter({ x: 0, y: 0.3, z: 8 });
    for (let seed = 1; seed <= 12; seed++) {
      body.teleport({ x: 0, y: 0.3, z: seed % 2 ? 10 : -3 });
      wander(world, body, seed + 40, 25, () => {
        const { x, y, z } = body.position;
        const over = Math.abs(x) < crossing.halfWidth + 0.1 && z > -3.2 && z < crossing.from + 0.1;
        const on = Math.hypot(x - dais.x, z - dais.z) < dais.radius;
        if (!(over || on || dry(x, z)) || y < -1) throw new Error(`seed ${seed}: off the way at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
      });
    }
  }, 300_000);
});
