import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { BlockState } from '../src/core/contracts';
import { applyGouache, GouacheMaterial, SHADE_ATTRIBUTE } from '../src/assets/look/GouacheMaterial';
import { boxOnScreen, overlaps } from '../src/camera/onScreen';
import { BlockView } from '../src/world/BlockView';
import { CharacterView } from '../src/world/CharacterView';
import { buildRug, scatterTufts } from '../src/world/GrassRug';

const field = (): THREE.BufferGeometry => new THREE.PlaneGeometry(20, 20, 10, 10).rotateX(-Math.PI / 2);

describe('GrassRug', () => {
  it('grows the same rug every time, only on the ground it is given', () => {
    const a = scatterTufts(field());
    expect(a).toEqual(scatterTufts(field()));
    expect(a.length).toBeGreaterThan(3000);
    expect(a.every((t) => Math.abs(t.x) <= 10 && Math.abs(t.z) <= 10 && Math.abs(t.y) < 1e-9)).toBe(true);
  });

  it('takes each tuft\'s colour from the ground it stands on', () => {
    const ground = field();
    const at = ground.getAttribute('position');
    ground.setAttribute('color', new THREE.Float32BufferAttribute(
      Array.from({ length: at.count }, (_, i) => (at.getX(i) < 0 ? [1, 0, 0] : [0, 0, 1])).flat(), 3));
    const tufts = scatterTufts(ground);
    expect(tufts.filter((t) => t.x < -2).every((t) => t.colour[0] > 0.9 && t.colour[2] === 0)).toBe(true);
    expect(tufts.filter((t) => t.x > 0).every((t) => t.colour[2] > 0.9 && t.colour[0] === 0)).toBe(true);
  });

  it('leaves covered ground bare', () => {
    const tufts = scatterTufts(field(), (x, z) => Math.hypot(x, z) < 3);
    expect(tufts.some((t) => Math.hypot(t.x, t.z) < 3)).toBe(false);
  });

  it('draws every tuft once, in tiles that can be skipped when out of view', () => {
    const tufts = scatterTufts(field());
    const rug = buildRug(new THREE.BufferGeometry(), new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), tufts);
    const tiles = rug.children as THREE.InstancedMesh[];
    expect(tiles.length).toBeGreaterThan(4);
    expect(tiles.reduce((n, mesh) => n + mesh.count, 0)).toBe(tufts.length);
  });
});

describe('applyGouache', () => {
  it('refuses a model without shade colours, naming it', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry());
    mesh.name = 'oldModel';
    expect(() => applyGouache(mesh)).toThrow(/oldModel/);
    mesh.geometry.setAttribute(SHADE_ATTRIBUTE, mesh.geometry.getAttribute('position').clone());
    expect(applyGouache(mesh)).toBe(mesh.material);
  });
});

describe('BlockView', () => {
  const state = (): BlockState => ({
    id: 'b', letter: 'm', position: { x: 1, y: 0, z: 2 }, carried: false, pedestalId: null, silentDrops: false,
  });

  it('glows while focused and stops after', () => {
    const material = new GouacheMaterial();
    const view = new BlockView({ state: state(), model: new THREE.Group(), material });
    view.setFocused(true);
    for (let i = 0; i < 60; i++) view.update(1 / 60);
    expect(material.glow).toBeGreaterThan(0.15);
    expect(material.glow).toBeLessThan(0.3); // more would fade the letter
    view.setFocused(false);
    for (let i = 0; i < 120; i++) view.update(1 / 60);
    expect(material.glow).toBeLessThan(0.01);
  });

  it('is drawn smaller in his arms and full size where it is put down', () => {
    const scene = new THREE.Scene();
    const s = state();
    const view = new BlockView({ state: s, model: new THREE.Group(), material: new GouacheMaterial() });
    scene.add(view.root);
    const drawn = (): number => {
      for (let i = 0; i < 120; i++) view.update(1 / 60);
      return view.root.children[0].children[0].scale.x;
    };
    const hands = new THREE.Object3D();
    view.attachTo(hands);
    expect(view.root.parent).toBe(hands);
    expect(drawn()).toBeCloseTo(0.68, 2);
    s.position = { x: 4, y: 0.1, z: -1 };
    view.attachTo(null);
    expect(view.root.parent).toBe(scene);
    expect(view.root.position.toArray()).toEqual([4, 0.1, -1]);
    expect(drawn()).toBeCloseTo(1, 2);
  });
});

describe('CharacterView', () => {
  it('raises both arms in front while carrying and lowers them after', () => {
    const model = new THREE.Group();
    const arms = ['armL', 'armR'].map((name) => Object.assign(new THREE.Object3D(), { name }));
    model.add(...arms);
    const still = (name: string): THREE.AnimationClip => new THREE.AnimationClip(name, 1, arms.map((arm) =>
      new THREE.QuaternionKeyframeTrack(`${arm.name}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])));
    const view = new CharacterView({ model, clips: new Map([['idle', still('idle')], ['walk', still('walk')]]) });
    const hand = (arm: THREE.Object3D): THREE.Vector3 => new THREE.Vector3(0, -1, 0).applyQuaternion(arm.quaternion);
    const settle = (): void => { for (let i = 0; i < 120; i++) view.update(1 / 60); };

    view.setCarrying(true);
    settle();
    for (const arm of arms) expect(hand(arm).z).toBeGreaterThan(0.9);
    view.setCarrying(false);
    settle();
    for (const arm of arms) expect(hand(arm).y).toBeLessThan(-0.99);
  });
});

describe('a carried letter', () => {
  it('goes above his hat when his back is to the camera, and to his chest otherwise', () => {
    const clip = (name: string): THREE.AnimationClip => new THREE.AnimationClip(name, 1, []);
    const view = new CharacterView({
      model: new THREE.Group(), clips: new Map([['idle', clip('idle')], ['walk', clip('walk')]]),
      carryOffset: [0, 0.3, 0.5], holdUpOffset: [0, 1.5, 0],
    });
    const heightFacing = (yaw: number): number => {
      view.setFacing(yaw);
      for (let i = 0; i < 240; i += 1) view.update(1 / 60);
      return view.carryAnchor.position.y;
    };
    view.setCameraYaw(Math.PI);
    view.setFacing(Math.PI);
    expect(heightFacing(Math.PI)).toBeCloseTo(0.3, 6); // empty hands stay down
    view.setCarrying(true);
    expect(heightFacing(Math.PI)).toBeCloseTo(1.5, 3);
    expect(heightFacing(0)).toBeCloseTo(0.3, 3);
    expect(heightFacing(Math.PI / 2)).toBeCloseTo(0.3, 3);
  });
});

describe('boxOnScreen', () => {
  const camera = new THREE.PerspectiveCamera(45, 2, 0.1, 100);
  camera.position.set(0, 0.5, 10);
  camera.updateMatrixWorld();

  it('finds the pixels a block covers', () => {
    const rect = boxOnScreen(new THREE.Matrix4(), 1, camera, 200, 100);
    if (!rect) throw new Error('the block is in view');
    expect(rect.left + rect.right).toBeCloseTo(200, 6);
    expect(rect.top + rect.bottom).toBeCloseTo(100, 6);
    expect(rect.right - rect.left).toBeCloseTo(100 / (2 * Math.tan(Math.PI / 8) * 9.5), 6);
    expect(overlaps(rect, { left: 100, top: 50, right: 200, bottom: 100 })).toBe(true);
    expect(overlaps(rect, { left: 150, top: 50, right: 200, bottom: 100 })).toBe(false);
  });

  it('says nothing about a block behind the camera', () => {
    expect(boxOnScreen(new THREE.Matrix4().makeTranslation(0, 0, 20), 1, camera, 200, 100)).toBeNull();
  });
});
