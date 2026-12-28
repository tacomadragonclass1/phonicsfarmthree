import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterView } from '../src/world/CharacterView';
import { KidCarousel, placeInRing } from '../src/world/KidCarousel';

const FRAME = 1 / 60;
function kid(): CharacterView {
  const model = new THREE.Group();
  const head = new THREE.Object3D();
  head.name = 'head';
  model.add(head);
  const still = (name: string): [string, THREE.AnimationClip] => [name, new THREE.AnimationClip(name, 1, [])];
  return new CharacterView({ model, clips: new Map([still('idle'), still('walk')]) });
}
const run = (seconds: number, frame: () => void): void => { for (let t = 0; t < seconds; t += FRAME) frame(); };

describe('a glance up', () => {
  it('tips the head back and is over within a second and a half', () => {
    const view = kid();
    const head = view.root.getObjectByName('head') as THREE.Object3D;
    view.glanceUp();
    run(0.5, () => view.update(FRAME));
    expect(head.rotation.x).toBeLessThan(-0.4);
    run(1, () => view.update(FRAME));
    expect(Math.abs(head.rotation.x)).toBeLessThan(0.02);
  });
});

describe('KidCarousel', () => {
  const at = { x: 3, y: 1, z: 5 };

  it('puts one in front, one either side, and the fourth out of sight', () => {
    expect([0, 1, 2, 3].map((i) => placeInRing(i, 0, 4))).toEqual([0, 1, -2, -1]);
    const kids = [kid(), kid(), kid(), kid()];
    new KidCarousel(kids, () => 0).update(FRAME, at);
    expect(kids.map((k) => k.root.visible)).toEqual([true, true, false, true]);
    expect(kids[0].root.position.toArray()).toEqual([3, 1, 5]);
  });

  it('goes all the way round both ways', () => {
    const ring = new KidCarousel([kid(), kid(), kid(), kid()], () => 0);
    const seen = [1, 1, 1, 1, -1].map((by) => { ring.step(by); return ring.index; });
    expect(seen).toEqual([1, 2, 3, 0, 3]);
  });

  it('keeps the chosen one and sends the others away', () => {
    const kids = [kid(), kid(), kid(), kid()];
    const ring = new KidCarousel(kids, () => 0);
    ring.step(1);
    run(1, () => ring.update(FRAME, at));
    expect(ring.choose()).toBe(kids[1]);
    let left = true;
    run(1, () => { left = ring.update(FRAME, at); });
    expect(left).toBe(false);
    expect(kids.map((k) => k.root.visible)).toEqual([false, true, false, false]);
    ring.step(1);
    expect(ring.index).toBe(1);
  });
});
