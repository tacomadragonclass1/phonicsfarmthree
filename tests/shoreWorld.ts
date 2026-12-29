import { readFileSync } from 'node:fs';
import { Layer } from '../src/core/contracts';
import type { CharacterBody } from '../src/physics/CharacterBody';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import lake from '../src/world/lake.json';
import { BARRIER_HALF, BARRIER_Z } from '../src/world/LakeStage';
import { seededRandom } from '../src/world/GrassRug';

/** One mesh of an exported model, straight from the file. */
function mesh(url: string, name: string): { vertices: Float32Array; indices: Uint32Array } {
  const file = readFileSync(url);
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + length)) as {
    nodes: { name: string; mesh?: number }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
    accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[]; bufferViews: { byteOffset?: number; byteStride?: number }[];
  };
  const [{ attributes, indices }] = json.meshes[json.nodes.find((node) => node.name === name)?.mesh ?? -1].primitives;
  const at = (index: number) => { const a = json.accessors[index]; const v = json.bufferViews[a.bufferView]; return { a, start: 28 + length + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? 12 }; };
  const p = at(attributes.POSITION), q = at(indices);
  return {
    vertices: Float32Array.from({ length: p.a.count * 3 }, (_, i) => file.readFloatLE(p.start + Math.floor(i / 3) * p.stride + (i % 3) * 4)),
    indices: Uint32Array.from({ length: q.a.count }, (_, i) => (q.a.componentType === 5125 ? file.readUInt32LE(q.start + i * 4) : file.readUInt16LE(q.start + i * 2))),
  };
}

const { dock } = lake;
/** Where there is something under his feet while the stones are down. A little over the edge of the bank is still the bank. */
export function dry(x: number, z: number): boolean {
  const k = lake.lake;
  const shore = (Math.hypot((x - k.x) / k.halfWidth, (z - k.z) / k.halfDepth) - 1) * k.halfDepth;
  const onDock = x > dock.west - 0.4 && x < dock.east + 0.4 && Math.abs(z - dock.z) < (x < dock.end + 0.4 ? dock.endHalf : dock.half) + 0.4;
  // The bank has small bays, up to about two metres deep, away from the crossing.
  return onDock || shore > (Math.abs(x) < 5 ? -0.45 : -2.4);
}

/** The lake's real ground and walls, with the way out to the stones closed. */
export async function shoreWorld(): Promise<PhysicsWorld> {
  const world = await PhysicsWorld.create();
  for (const id of ['floor', 'walls']) world.addStatic({ id: `terrain-${id}`, layer: Layer.World, shape: { kind: 'trimesh', ...mesh('public/assets/models/lake_land.glb', id) }, position: { x: 0, y: 0, z: 0 } });
  world.addStatic({ id: 'barrier', layer: Layer.World, shape: { kind: 'box', halfExtents: [BARRIER_HALF, 2, 0.15] }, position: { x: 0, y: 1, z: BARRIER_Z } });
  return world;
}

/** Pushes and jumps about at random; every push lasts long enough to slide along a wall. */
export const wander = (world: PhysicsWorld, body: CharacterBody, seed: number, seconds: number, each: () => void): void => {
  const random = seededRandom(seed);
  let turn = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (t % 0.7 < 1 / 60) turn = random() * Math.PI * 2;
    if (random() < 0.03) body.jump();
    body.move(Math.cos(turn), Math.sin(turn), 1 / 60);
    world.step(1 / 60);
    each();
  }
};
