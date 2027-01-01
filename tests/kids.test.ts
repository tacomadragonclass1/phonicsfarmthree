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

  it('stands them in a circle, the chosen one on the player\'s spot', () => {
    expect([0, 1, 2, 3].map((i) => placeInRing(i, 0, 4))).toEqual([0, 1, -2, -1]);
    const kids = [kid(), kid(), kid(), kid()];
    new KidCarousel(kids, null).update(FRAME, at);
    const spots = kids.map((k) => k.root.position);
    expect(spots[0].x).toBeCloseTo(3);
    expect(spots[0].z).toBeCloseTo(5);
    const middle = spots[0].clone().add(spots[2]).multiplyScalar(0.5);
    for (const spot of spots) expect(spot.distanceTo(middle)).toBeCloseTo(1.5);
    expect(spots[1].x).toBeGreaterThan(middle.x);
    expect(spots[3].x).toBeLessThan(middle.x);
  });

  it('goes all the way round both ways', () => {
    const ring = new KidCarousel([kid(), kid(), kid(), kid()], null);
    const seen = [1, 1, 1, 1, -1].map((by) => { ring.step(by); return ring.index; });
    expect(seen).toEqual([1, 2, 3, 0, 3]);
  });

  it('keeps the chosen one and sends the others away', () => {
    const kids = [kid(), kid(), kid(), kid()];
    const ring = new KidCarousel(kids, null);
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

describe('sitting on the slide', () => {
  it('drops the hips, puts the legs out in front, tips with the slope, and stands up again', () => {
    const model = new THREE.Group();
    const leg = new THREE.Object3D();
    leg.name = 'legL';
    leg.position.y = 0.4;
    model.add(leg);
    const still = (name: string): [string, THREE.AnimationClip] => [name, new THREE.AnimationClip(name, 1, [])];
    const view = new CharacterView({ model, clips: new Map([still('idle'), still('walk')]) });
    const held = view.carryAnchor.position.y;
    view.setSitting(true, 0.5);
    run(1, () => view.update(FRAME));
    expect(model.position.y).toBeCloseTo(-0.3, 2);
    expect(leg.rotation.x).toBeCloseTo(-1.15, 2);
    // What he holds comes down at least as far, or it would be in his face.
    expect(view.carryAnchor.position.y).toBeLessThan(held - 0.3);
    expect(view.root.rotation.x).toBeCloseTo(0.15, 2);
    view.setSitting(false);
    run(1, () => view.update(FRAME));
    expect(model.position.y).toBeCloseTo(0, 2);
    expect(leg.rotation.x).toBeCloseTo(0, 2);
    expect(view.carryAnchor.position.y).toBeCloseTo(held, 2);
    expect(view.root.rotation.x).toBeCloseTo(0, 2);
  });
});
