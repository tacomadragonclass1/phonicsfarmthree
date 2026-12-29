import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GIANT, SETTINGS } from '../src/game/giantMoves';
import lake from '../src/world/lake.json';
import { StoneGiant, STRETCH } from '../src/world/StoneGiant';

interface Joint { name: string; translation?: [number, number, number] }
function joints(): Joint[] {
  const file = readFileSync('public/assets/models/lake_giant.glb');
  return (JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as { nodes: Joint[] }).nodes;
}

/** The real joints of the model, without their stone. */
function giant(): StoneGiant {
  const root = new THREE.Group();
  for (const { name, translation = [0, 0, 0] } of joints()) {
    const node = new THREE.Group();
    node.name = name;
    node.position.fromArray(translation);
    root.add(node);
  }
  return new StoneGiant(root, () => new THREE.Group());
}
const heartOf = (lock: number): THREE.Vector3 => new THREE.Vector3(lake.locks[lock][0], lake.water + 1.8, lake.locks[lock][1] + 1.05);

describe('the stone giant', () => {
  it.each(lake.locks.map((_, i) => i))('gets his fingers round lock %i and its heart into his necklace, with no jump on the way', (lock) => {
    const statue = giant(), heart = heartOf(lock), side = heart.x < 0 ? -1 : 1;
    statue.restore(lock, false);
    const at = new THREE.Vector3(), before = statue.grip(side, new THREE.Vector3());
    for (let i = 0; i < 60; i++) statue.update(1 / 60, null);
    statue.grip(side, before);
    statue.reach(lock, heart);
    let longest = 1, fastest = 0;
    for (let t = 1 / 60; t < GIANT.done + 1; t += 1 / 60) {
      statue.update(1 / 60, null);
      statue.grip(side, at);
      fastest = Math.max(fastest, at.distanceTo(before) * 60);
      before.copy(at);
      longest = Math.max(longest, statue.stretch);
      if (Math.abs(t - GIANT.grab - 0.1) < 1 / 120) expect(at.distanceTo(heart)).toBeLessThan(0.3);
      expect(statue.held.visible).toBe(t >= GIANT.pull && t < GIANT.set);
      if (t < GIANT.set && t > GIANT.set - 1 / 50) expect(statue.held.position.distanceTo(statue.slotAt(lock, at))).toBeLessThan(0.5);
    }
    expect(longest).toBeLessThan(STRETCH);
    expect(fastest).toBeLessThan(26);
    expect(statue.busy).toBe(false);
    for (let i = 0; i < 240; i++) statue.update(1 / 60, null);
    expect(statue.restored).toBeCloseTo((lock + 1) / SETTINGS.length, 1);
  });
});
