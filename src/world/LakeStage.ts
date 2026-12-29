import * as THREE from 'three';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { applyGouache, GouacheMaterial } from '../assets/look/GouacheMaterial';
import { Layer } from '../core/contracts';
import { damp } from '../core/math';
import type { Stage } from '../game/LakeTrip';
import type { WordRow } from '../game/trickyWords';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { CrossingPlan } from './scenePlan';
import { wordShapes } from './wordShapes';

/** How far a stone lies under its place: out of sight, or sunk because it was the wrong one. */
const HIDDEN = -2.0;
const SUNK = -0.95;
const RISE_RATE = 2.6;
/** The scrolls set off when the camera has nearly got there, one after another, and each brings up a row of stones. */
const FLY_WAIT = 1.2;
const FLY_SECONDS = 1.5;
const ROW_WAIT = 0.5;
const FLY_HEIGHT = 5;
const LIT = 0.2;
const LOCK_SECONDS = 1.6;
const DRAGON_DEEP = -8;
const DRAGON_SECONDS = 3.4;
/** Closes the way out to the stones, from water to water: a shorter one could be walked round along the shore. */
const BARRIER = 'crossing-barrier';
export const BARRIER_Z = 15.1;
export const BARRIER_HALF = 6.5;

interface Stone { root: THREE.Object3D; word: THREE.Mesh; y: number; level: number; wait: number; pop: number }

/** The stones, locks, giant and dragon of the lake, doing as LakeTrip says. */
export class LakeStage implements Stage {
  private readonly rows: { stones: Stone[]; paint: GouacheMaterial }[];
  private readonly ink: Map<string, THREE.BufferGeometry>;
  private readonly locks: { heart: THREE.Object3D; chain: THREE.Object3D; time: number | null }[];
  private readonly asleep: THREE.Object3D | undefined;
  private readonly awake: THREE.Object3D | undefined;
  private readonly sleeper: THREE.Object3D | undefined;
  private readonly dragon: THREE.Object3D;
  private dragonTime: number | null = null;
  private readonly halo: THREE.Object3D | undefined;
  private readonly haloPaint = new GouacheMaterial({ keep: 0.25 });
  private bright = 0;
  private readonly scrolls: { root: THREE.Object3D; time: number | null }[];
  private lit: number | null = null;
  private clock = 0;

  constructor(private readonly options: { plan: CrossingPlan; scene: THREE.Scene; library: AssetLibrary; physics: PhysicsWorld }) {
    const { plan, scene, library, physics } = options;
    this.ink = wordShapes(library);
    const inkPaint = new GouacheMaterial({ keep: 0.9 });
    const blank = new THREE.BufferGeometry();
    this.rows = plan.rows.map((z, r) => {
      const paint = new GouacheMaterial({ keep: 0.75 });
      const stones = plan.columns.map((x, k) => {
        const root = library.instantiate('wordStone');
        applyGouache(root, {}, paint);
        root.position.set(x, plan.y + HIDDEN, z);
        root.rotation.y = 0;
        const word = new THREE.Mesh(blank, inkPaint);
        word.position.y = 0.012;
        root.add(word);
        root.name = `word stone ${r}.${k}`;
        scene.add(root);
        return { root, word, y: HIDDEN, level: HIDDEN, wait: 0, pop: 0 };
      });
      return { stones, paint };
    });
    const lockPaint = new GouacheMaterial();
    this.locks = plan.locks.map(([x, z]) => {
      const model = library.instantiate('lockPost');
      applyGouache(model, {}, lockPaint);
      model.position.set(x, plan.water, z);
      scene.add(model);
      return { heart: part(model, 'heart'), chain: part(model, 'chain'), time: null };
    });
    this.dragon = library.instantiate('lakeDragon');
    applyGouache(this.dragon, { keep: 0.5 });
    this.dragon.visible = false;
    scene.add(this.dragon);
    this.asleep = scene.getObjectByName('asleep');
    this.awake = scene.getObjectByName('awake');
    this.sleeper = scene.getObjectByName('sleeper');
    this.halo = scene.getObjectByName('halo');
    if (this.halo instanceof THREE.Mesh) this.halo.material = this.haloPaint;
    const paper = new GouacheMaterial({ keep: 0.9 });
    this.scrolls = plan.rows.map(() => {
      const root = new THREE.Group();
      const roll = library.instantiate('keeper').getObjectByName('scroll');
      if (roll) {
        roll.position.set(0, 0, 0);
        applyGouache(roll, {}, paper);
        root.add(roll);
      }
      root.scale.setScalar(2.2);
      root.visible = false;
      scene.add(root);
      return { root, time: null };
    });
    if (this.awake) this.awake.visible = false;
    physics.addStatic({
      id: BARRIER, layer: Layer.World, shape: { kind: 'box', halfExtents: [BARRIER_HALF, 2, 0.15] }, position: { x: 0, y: 1, z: BARRIER_Z },
    });
  }

  restore(locks: number, free: boolean): void {
    this.locks.forEach((lock, i) => { if (free || i < locks) lock.time = LOCK_SECONDS; });
    if (!free) return;
    this.wake();
    this.release();
    this.dragonTime = DRAGON_SECONDS;
    this.refloat();
  }

  raise(rows: readonly WordRow[]): void {
    rows.forEach(({ words }, r) => words.forEach((word, k) => {
      const stone = this.rows[r].stones[k];
      stone.word.geometry = this.ink.get(word) ?? stone.word.geometry;
      stone.level = 0;
      stone.wait = FLY_WAIT + FLY_SECONDS + r * ROW_WAIT + k * 0.07;
    }));
    this.scrolls.forEach((scroll, r) => { scroll.time = -FLY_WAIT - r * ROW_WAIT; });
  }

  setOpen(open: boolean): void {
    this.options.physics.setEnabled(BARRIER, !open);
  }

  lower(): void {
    this.lit = null;
    this.rows.forEach(({ stones }, r) => stones.forEach((stone) => {
      stone.level = HIDDEN;
      stone.wait = (this.rows.length - 1 - r) * 0.15;
    }));
  }

  light(row: number | null): void {
    this.lit = row;
  }

  right(row: number, column: number): void {
    const { stones } = this.rows[row];
    stones[column].pop = 1;
    // Those tried and wrong come up again: they are only words after all.
    for (const stone of stones) stone.level = 0;
  }

  sink(row: number, column: number): void {
    this.rows[row].stones[column].level = SUNK;
  }

  refloat(): void {
    for (const { stones } of this.rows) for (const stone of stones) stone.level = 0;
  }

  openLock(index: number): void {
    this.locks[index].time = 0;
  }

  wake(): void {
    if (this.asleep) this.asleep.visible = false;
    if (this.awake) this.awake.visible = true;
    this.bright = 1;
  }

  release(): void {
    if (this.sleeper) this.sleeper.visible = false;
    this.dragon.visible = true;
    this.dragon.position.y = DRAGON_DEEP;
    this.dragonTime = 0;
  }

  update(dt: number): void {
    this.clock += dt;
    this.rows.forEach(({ stones, paint }, r) => {
      const glow = r === this.lit ? LIT * (0.6 + 0.4 * Math.sin(this.clock * 3.2)) : 0;
      paint.glow = damp(paint.glow, glow, 6, dt);
      for (const stone of stones) {
        stone.wait -= dt;
        if (stone.wait <= 0) stone.y = damp(stone.y, stone.level, RISE_RATE, dt);
        stone.pop = Math.max(0, stone.pop - dt * 2);
        // A stone that is up floats a little, but never so much that the words swim.
        stone.root.position.y = this.options.plan.y + stone.y - 0.10 * Math.sin(Math.PI * stone.pop) + 0.012 * Math.sin(this.clock * 1.3 + stone.root.position.x + r);
        stone.root.visible = stone.y > HIDDEN + 0.05;
      }
    });
    this.scrolls.forEach((scroll, r) => {
      if (scroll.time === null) return;
      scroll.time += dt;
      const t = scroll.time / FLY_SECONDS;
      scroll.root.visible = t > 0 && t < 1;
      if (t >= 1) scroll.time = null;
      if (!scroll.root.visible) return;
      const { rows, y, from } = this.options.plan;
      scroll.root.position.set(from.x * (1 - t), from.y + (y - from.y) * t + FLY_HEIGHT * Math.sin(Math.PI * t), from.z + (rows[r] - from.z) * t);
      scroll.root.rotation.set(t * 9, 0.6, t * 4);
    });
    // The wheel behind his head turns, and shines, once he is awake.
    this.haloPaint.glow = damp(this.haloPaint.glow, 0.45 * this.bright, 1.2, dt);
    if (this.halo) this.halo.rotation.z -= dt * 0.12 * this.haloPaint.glow / 0.45;
    for (const lock of this.locks) {
      if (lock.time === null) continue;
      lock.time = Math.min(LOCK_SECONDS, lock.time + dt);
      const t = lock.time / LOCK_SECONDS;
      lock.heart.position.y = HEART_HEIGHT + 1.1 * t;
      lock.heart.rotation.y = t * Math.PI * 3;
      lock.heart.scale.setScalar(Math.max(0.001, t < 0.35 ? 1 + 1.6 * t : 1.56 * (1 - (t - 0.35) / 0.65)));
      lock.chain.position.y = -2.4 * t * t;
      lock.heart.visible = lock.chain.visible = t < 1;
    }
    if (this.dragonTime !== null) {
      this.dragonTime += dt;
      const t = Math.min(1, this.dragonTime / DRAGON_SECONDS);
      this.dragon.position.y = DRAGON_DEEP * (1 - t) ** 3 + 0.12 * t * Math.sin(this.clock * 1.1);
      this.dragon.position.x = 0.25 * t * Math.sin(this.clock * 0.6);
    }
  }
}

/** Where the heart hangs on its post, as modelled. */
const HEART_HEIGHT = 1.05;

function part(root: THREE.Object3D, name: string): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`lock_post.glb has no "${name}"`);
  return node;
}
