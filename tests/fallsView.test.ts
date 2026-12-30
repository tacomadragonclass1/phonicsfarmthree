import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { viewAt, type PlaceView } from '../src/camera/viewField';
import { WALKING_VIEW } from '../src/camera/views';
import { Layer } from '../src/core/contracts';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { groundFromSky } from '../src/world/buildScene';
import { worldTriangles } from '../src/world/colliders';
import { GORGE } from '../src/world/gorgeScene';
import north from '../src/world/north.json';
import { playable } from './playable';

const views = GORGE.beyond?.views.places ?? [];
const view = (x: number, z: number, places: readonly PlaceView[] = views) => viewAt(places, x, z, WALKING_VIEW.lookHeight);

/** Something that nothing but the camera's own view can run into. */
async function screen(...models: string[]): Promise<PhysicsWorld> {
  const physics = await PhysicsWorld.create();
  for (const id of models) {
    const file = readFileSync(`public/assets/models/${id}.glb`);
    const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
    for (const unseen of ['walls', 'floor']) scene.getObjectByName(unseen)?.removeFromParent();
    // The arch melts away over him.
    scene.getObjectByName('rock_keyhole')?.removeFromParent();
    physics.addStatic({ id, layer: Layer.World, shape: { kind: 'trimesh', ...worldTriangles(scene) }, position: { x: 0, y: 0, z: 0 }, blocksCamera: true });
  }
  return physics;
}

/** Every half metre along all the ways, and each hiding place. */
function spots(): [number, number][] {
  const lines = [...Object.values(north.ways).map((way) => way.points), ...north.mesas.map((mesa) => mesa.path), ...north.paths.map((path) => path.points)];
  const found: [number, number][] = (GORGE.laterPlaces ?? []).flat().map(({ x, z }) => [x, z]);
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
    for (let k = 0; k <= steps; k++) found.push([ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps]);
  }
  return found;
}

function eyeFrom(x: number, y: number, z: number, { yaw, distance, pitch, lookHeight, asideX, asideZ }: ReturnType<typeof viewAt>): THREE.Vector3 {
  const flat = Math.cos(pitch) * distance;
  return new THREE.Vector3(x + asideX - Math.sin(yaw) * flat, y + lookHeight + Math.sin(pitch) * distance, z + asideZ - Math.cos(yaw) * flat);
}

describe('the camera at the falls', () => {
  it('sees him everywhere he goes, past land that cannot open and with little rock that must', async () => {
    const { physics } = await playable(GORGE, false);
    const land = await screen('north_land', 'gorge_land');
    const rocks = await screen('north_rocks');
    const hidden: string[] = [], behindRock: string[] = [];
    const all = spots();
    for (const [x, z] of all) {
      // Between two stepping stones there is only the bed of the pool.
      const y = Math.max(groundFromSky(physics, x, z), z < -37 && z > -90 ? 0.8 : 0);
      const chest = { x, y: y + 0.8, z };
      const eye = eyeFrom(x, y, z, view(x, z));
      const name = `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`;
      if (land.sweep(chest, eye, 0.1) < 1) hidden.push(name);
      else if (rocks.sweep(chest, eye, 0.1) < 1) behindRock.push(name);
    }
    expect(hidden).toEqual([]);
    expect(behindRock.length, behindRock.join(' | ')).toBeLessThan(all.length * 0.08);
  }, 60_000);

  it('never leaps from one view to the next', () => {
    for (const [x, z] of spots()) {
      const [a, b] = [view(x, z), view(x + 0.1, z)];
      expect(Math.abs(a.yaw - b.yaw)).toBeLessThan(0.05);
      expect(Math.abs(a.distance - b.distance)).toBeLessThan(0.3);
    }
  });

  it('is the view of a place where that place is alone, and half way between two', () => {
    const pair: PlaceView[] = [{ x: 0, z: 0, turn: 0, distance: 12, tilt: 40 }, { x: 10, z: 0, turn: 30, distance: 18, tilt: 20 }];
    expect(view(5, 0, pair).distance).toBeCloseTo(15);
    expect(view(5, 0, pair).pitch).toBeCloseTo(Math.PI / 6);
    expect(view(0, 0, pair).yaw).toBeCloseTo(Math.PI, 1);
  });
});

it('knows when a rock at the falls hides him', async () => {
  const { physics } = await playable(GORGE, false);
  const behind = { x: -13.5, y: 6, z: -55 }, beyond = { x: -13.5, y: 6, z: -30 };
  expect(physics.blocksWay('northRocks', behind, beyond, 0.3)).toBe(true);
  expect(physics.blocksWay('northRocks', behind, { ...behind, y: 40 }, 0.3)).toBe(false);
  expect(physics.blocksWay('gorgeRocks', behind, beyond, 0.3)).toBe(false);
});
