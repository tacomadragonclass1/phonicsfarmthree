import { expect } from 'vitest';
import type { CharacterBody } from '../src/physics/CharacterBody';
import type { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { groundFromSky } from '../src/world/buildScene';
import type { ScenePlan } from '../src/world/scenePlan';
import { explore, playable, type Stand } from './playable';

/** He goes everywhere he can: nowhere may he fall out of the world, or get in and not out again. */
export async function roam(plan: ScenePlan, stones: boolean, options: { cell: number; jumps: boolean }): Promise<{ places: Stand[]; physics: PhysicsWorld; body: CharacterBody }> {
  const { physics, body } = await playable(plan, stones);
  const places = explore(physics, body, [{ ...body.position }], options);
  const show = ({ x, y, z }: Stand): string => `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`;
  const fell = places.filter((p) => p.y < -1).map((p) => show(places[p.from]));
  expect(fell, 'fell out of the world from').toEqual([]);

  const into: number[][] = places.map(() => []);
  places.forEach((p, i) => p.next.forEach((to) => into[to].push(i)));
  const home = new Set([0]);
  // A set visits what is added to it on the way.
  for (const at of home) for (const from of into[at]) home.add(from);
  expect(places.filter((_, i) => !home.has(i)).map(show), 'no way back from').toEqual([]);
  return { places, physics, body };
}

/** Whether he can walk right up to something from one of the spots near it that he got to. */
export function reaches(physics: PhysicsWorld, body: CharacterBody, places: readonly Stand[], x: number, z: number): boolean {
  const away = (p: { x: number; z: number }): number => Math.hypot(p.x - x, p.z - z);
  return [...places].sort((a, b) => away(a) - away(b)).slice(0, 24).some((from) => {
    body.teleport({ x: from.x, y: from.y + 0.02, z: from.z });
    for (let i = 0; i < 60 && away(body.position) > 1.4; i++) {
      const d = away(body.position);
      body.move((x - body.position.x) / d, (z - body.position.z) / d, 1 / 60);
      physics.step(1 / 60);
    }
    return away(body.position) <= 1.45;
  });
}

/** Whether a letter would stand on his side of every fence, where nothing stands yet, and he could walk right up to it from the spots near it that he got to. */
export function roomFor(physics: PhysicsWorld, body: CharacterBody, places: readonly Stand[], x: number, z: number): boolean {
  const away = (p: { x: number; z: number }): number => Math.hypot(p.x - x, p.z - z);
  const y = groundFromSky(physics, x, z);
  const sides = new Set<number>();
  for (const from of [...places].sort((a, b) => away(a) - away(b)).slice(0, 40)) {
    body.teleport({ x: from.x, y: from.y + 0.02, z: from.z });
    for (let i = 0; i < 60 && away(body.position) > 1; i++) {
      const d = away(body.position);
      body.move((x - body.position.x) / d, (z - body.position.z) / d, 1 / 60);
      physics.step(1 / 60);
    }
    const at = body.position;
    // Right beside it, not down below it, and with nothing between.
    if (away(at) > 1.05 || Math.abs(at.y - y) > 0.9 || !physics.canReach({ x: at.x, y: at.y + 0.6, z: at.z }, { x, y: y + 0.7, z })) continue;
    sides.add(Math.floor(((Math.atan2(at.x - x, at.z - z) + Math.PI) / Math.PI) * 4));
  }
  // From one side only, he would have to be lucky.
  return sides.size >= 3;
}
