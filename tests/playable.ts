import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AssetLibrary } from '../src/assets/AssetLibrary';
import { Layer } from '../src/core/contracts';
import type { CharacterBody } from '../src/physics/CharacterBody';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { buildScene } from '../src/world/buildScene';
import { BARRIER_HALF, BARRIER_Z } from '../src/world/LakeStage';
import { modelsOf, type ScenePlan } from '../src/world/scenePlan';

/** A place just as the game builds it, with everything he can bump into. */
export async function playable(plan: ScenePlan, stones: boolean): Promise<{ physics: PhysicsWorld; body: CharacterBody }> {
  const library = new AssetLibrary({
    baseUrl: '/',
    loader: {
      loadAsync: async (url) => {
        const file = readFileSync(`public${url}`);
        return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
      },
    },
  });
  await library.load(modelsOf(plan), () => undefined);
  const physics = await PhysicsWorld.create();
  const { player } = buildScene({ plan, scene: new THREE.Scene(), library, physics });
  if (plan.crossing) {
    const { lever } = plan.crossing;
    physics.addStatic({ id: 'lever', layer: Layer.World, shape: { kind: 'box', halfExtents: [0.5, 0.8, 0.5] }, position: { x: lever.x, y: lever.y + 0.8, z: lever.z } });
    if (!stones) physics.addStatic({ id: 'barrier', layer: Layer.World, shape: { kind: 'box', halfExtents: [BARRIER_HALF, 2, 0.15] }, position: { x: 0, y: 1, z: BARRIER_Z } });
  }
  return { physics, body: player.body };
}

export interface Stand { x: number; y: number; z: number; from: number; jumped: boolean; next: Set<number> }

/** Everywhere he can get to by walking and hopping: from each new place, a push and a hop in every direction. */
export function explore(physics: PhysicsWorld, body: CharacterBody, starts: readonly { x: number; y: number; z: number }[], options: { cell: number; jumps: boolean }): Stand[] {
  // Further than one cell, or he would stay in it and call that a dead end.
  const push = Math.ceil(options.cell * 12) + 6;
  const found: Stand[] = [];
  const seen = new Map<string, number>();
  const visit = (from: number, jumped: boolean): number => {
    const { x, y, z } = body.position;
    const key = y < -1 ? `fell ${from}` : `${Math.round(x / options.cell)},${Math.round(y / 0.6)},${Math.round(z / options.cell)}`;
    let at = seen.get(key);
    if (at === undefined) {
      at = found.length;
      seen.set(key, at);
      found.push({ x, y, z, from, jumped, next: new Set() });
    }
    if (from >= 0) found[from].next.add(at);
    return at;
  };
  const step = (x: number, z: number): void => { body.move(x, z, 1 / 60); physics.step(1 / 60); };
  const settle = (): void => { for (let i = 0; i < 200 && (i < 2 || !body.grounded); i++) step(0, 0); };
  for (const start of starts) { body.teleport(start); settle(); visit(-1, false); }
  for (let i = 0; i < found.length; i++) {
    if (found[i].y < -1) continue;
    const here = { x: found[i].x, y: found[i].y + 0.02, z: found[i].z };
    for (const jump of options.jumps ? [false, true] : [false]) for (let k = 0; k < 8; k++) {
      const dx = Math.sin((k * Math.PI) / 4), dz = Math.cos((k * Math.PI) / 4);
      body.teleport(here);
      step(0, 0); step(0, 0);
      if (jump) body.jump();
      for (let n = jump ? Math.max(40, push) : push; n > 0; n--) step(dx, dz);
      settle();
      visit(i, jump);
    }
  }
  return found;
}
