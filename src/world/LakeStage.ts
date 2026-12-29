import * as THREE from 'three';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { applyGouache, GouacheMaterial } from '../assets/look/GouacheMaterial';
import { Layer, type Vec3 } from '../core/contracts';
import { damp } from '../core/math';
import type { Stage } from '../game/LakeTrip';
import type { WordRow } from '../game/trickyWords';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { CrossingPlan } from './scenePlan';
import { STIR } from '../assets/look/stir';
import { Splash, Whisk } from './Bursts';
import { BEAT } from '../game/finale';
import { BACK, HEAD } from './dragonPath';
import { Fireworks } from './Fireworks';
import { beamShape, type ScrollKeepers } from './ScrollKeepers';
import { StoneGiant } from './StoneGiant';
import { SleepingDragon } from './SleepingDragon';
import { WaterDragon } from './WaterDragon';
import { wordShapes } from './wordShapes';

/** How far a stone lies under its place: out of sight, or sunk because it was the wrong one. */
const HIDDEN = -2.0;
const SUNK = -1.3;
const RISE_RATE = 2.6;
const SINK_RATE = 9;
/** The scrolls set off when the camera has nearly got there, one after another, and each brings up a row of stones. */
const FLY_WAIT = 1.2;
const FLY_SECONDS = 1.5;
const ROW_WAIT = 0.5;
const FLY_HEIGHT = 5;
const LIT = 0.2;
/** How far the word on a stone he need not read any more has worn away. */
const FADED = 0.72;
const LOCK_SECONDS = 1.6;
/** Big enough for the giant's fingers. */
const LOCK_SIZE = 1.7;
/** The lever's arm to either side, radians, and how it goes over. */
const LEVER_TURN = 0.75;
const LEVER_RATE = 7;
/** Closes the way out to the stones, from water to water: a shorter one could be walked round along the shore. */
const BARRIER = 'crossing-barrier';
export const BARRIER_Z = 15.1;
export const BARRIER_HALF = 6.5;

interface Stone { root: THREE.Object3D; word: THREE.Mesh; y: number; level: number; wait: number; pop: number }

/** The stones, locks, giant and dragon of the lake, doing as LakeTrip says. */
export class LakeStage implements Stage {
  private readonly rows: { stones: Stone[]; paint: GouacheMaterial; ink: GouacheMaterial; done: boolean }[];
  private readonly splashes = new Splash();
  private readonly whisks = Array.from({ length: 4 }, () => new Whisk());
  private whisked = 0;
  private readonly ink: Map<string, THREE.BufferGeometry>;
  private readonly locks: { model: THREE.Object3D; heart: THREE.Object3D; chain: THREE.Object3D; time: number | null }[];
  private readonly giant: StoneGiant;
  private readonly giantPaint = new GouacheMaterial({ ramp: [-0.1, 0.45], weathered: true });
  private readonly lever: { arm: THREE.Object3D; paint: GouacheMaterial; beam: THREE.Mesh; ready: boolean };
  private readonly sleeper: SleepingDragon;
  private stirring = { time: Infinity, seconds: 0 };
  /** Water thrown up along his back while he stirs. */
  private readonly heaves = [new Splash(), new Splash(), new Splash(), new Splash()];
  private heaved = 0;
  private readonly dragon: WaterDragon;
  readonly fireworks: Fireworks;
  /** Seconds since the band struck up; null when nobody dances. */
  private danced: number | null = null;
  /** Annette is on the island. */
  guest = false;
  private readonly halo: THREE.Object3D | undefined;
  private readonly haloPaint = new GouacheMaterial({ keep: 0.25 });
  private readonly scrolls: { root: THREE.Object3D; time: number | null }[];
  private lit: number | null = null;
  private clock = 0;

  constructor(private readonly options: { plan: CrossingPlan; scene: THREE.Scene; library: AssetLibrary; physics: PhysicsWorld; keepers: ScrollKeepers | null; onBurst: (side: number) => void }) {
    const { plan, scene, library, physics } = options;
    this.ink = wordShapes(library);
    const blank = new THREE.BufferGeometry();
    this.rows = plan.rows.map((z, r) => {
      const paint = new GouacheMaterial({ keep: 0.75 });
      const ink = new GouacheMaterial({ keep: 0.9 });
      const stones = plan.columns.map((x, k) => {
        const root = library.instantiate('wordStone');
        applyGouache(root, {}, paint);
        root.position.set(x, plan.y + HIDDEN, z);
        root.rotation.y = 0;
        const word = new THREE.Mesh(blank, ink);
        word.position.y = 0.012;
        root.add(word);
        root.name = `word stone ${r}.${k}`;
        scene.add(root);
        return { root, word, y: HIDDEN, level: HIDDEN, wait: 0, pop: 0 };
      });
      return { stones, paint, ink, done: false };
    });
    const lockPaint = new GouacheMaterial();
    this.locks = plan.locks.map(([x, z]) => {
      const model = library.instantiate('lockPost');
      applyGouache(model, {}, lockPaint);
      model.position.set(x, plan.water, z);
      model.scale.setScalar(LOCK_SIZE);
      scene.add(model);
      return { model, heart: part(model, 'heart'), chain: part(model, 'chain'), time: null };
    });
    this.dragon = new WaterDragon(library, plan.water);
    this.fireworks = new Fireworks(options.onBurst);
    scene.add(this.dragon.root, this.fireworks.root);
    this.giant = this.wakeable(lockPaint);
    this.lever = this.placeLever();
    this.sleeper = new SleepingDragon(plan.water);
    scene.add(this.sleeper.mesh, ...this.heaves.map((heave) => heave.root));
    for (const heave of this.heaves) heave.root.scale.setScalar(HEAVE);
    STIR.uStir.value = 0;
    [[HEAD.x, HEAD.z], ...plan.locks].forEach(([x, z], i) => STIR.uSpots.value[i].set(x, z));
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
    scene.add(this.splashes.root, ...this.whisks.map((whisk) => whisk.points));
    physics.addStatic({
      id: BARRIER, layer: Layer.World, shape: { kind: 'box', halfExtents: [BARRIER_HALF, 2, 0.15] }, position: { x: 0, y: 1, z: BARRIER_Z },
    });
  }

  restore(locks: number, free: boolean): void {
    this.locks.forEach((lock, i) => { if (free || i < locks) lock.time = LOCK_SECONDS; });
    this.giant.restore(locks, free);
    if (!free) return;
    this.wake();
    this.dragon.settle();
    this.refloat();
  }

  raise(rows: readonly WordRow[]): void {
    for (const row of this.rows) row.done = false;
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

  clear(row: number, column: number): void {
    this.rows[row].done = true;
    this.rows[row].stones[column].pop = 1;
  }

  splash(at: Vec3): void {
    this.splashes.start(at);
  }

  whisk(at: Vec3): void {
    this.whisks[this.whisked++ % this.whisks.length].start(at);
  }

  sink(row: number, column: number): void {
    this.rows[row].stones[column].level = SUNK;
  }

  refloat(): void {
    for (const { stones } of this.rows) for (const stone of stones) stone.level = 0;
  }

  readyLever(ready: boolean): void {
    this.lever.ready = ready;
  }

  reach(lock: number): void {
    const { heart } = this.locks[lock];
    heart.updateWorldMatrix(true, false);
    this.giant.reach(lock, heart.getWorldPosition(new THREE.Vector3()));
  }

  openLock(index: number): void {
    this.locks[index].time = 0;
  }

  stir(seconds: number): void {
    this.stirring = { time: 0, seconds };
    this.heaved = 0;
  }

  /** 0..1, how hard the lake shakes now. */
  get shaking(): number {
    return STIR.uStir.value;
  }

  dispose(): void {
    STIR.uStir.value = 0;
    this.sleeper.dispose();
  }

  wake(): void {
    this.giant.wake();
  }

  release(): void {
    // No scroll left to look for, and no light over one.
    const { keepers } = this.options;
    keepers?.deal(Array.from({ length: keepers.count }, () => null));
    this.dragon.start();
  }

  celebrate(on: boolean): void {
    this.fireworks.lit = on;
  }

  /** By her magic, beside him. */
  inviteAnnette(): void {
    const { y, annette: [x, z] } = this.options.plan.dance;
    this.guest = true;
    this.whisk({ x, y, z });
  }

  /** One of the little keepers comes over; false once they are all here. */
  inviteKeeper(index: number): boolean {
    const { keepers, plan: { dance } } = this.options;
    const spot = dance.keepers[index];
    if (!keepers || !spot || index >= keepers.count) return false;
    const at = { x: spot[0], y: dance.y, z: spot[1] };
    keepers.bringTo(index, at);
    this.whisk(at);
    return true;
  }

  dance(on: boolean): void {
    this.danced = on ? 0 : null;
  }

  /** Beats since the band struck up; null when nobody dances. */
  get beat(): number | null {
    return this.danced === null ? null : this.danced / BEAT;
  }

  /** `chuck` is whom the giant looks at. */
  update(dt: number, chuck: Vec3): void {
    this.clock += dt;
    if (this.danced !== null) this.danced += dt;
    this.giant.update(dt, chuck, this.beat);
    this.dragon.update(dt, this.beat);
    this.sleeper.shown = 1 - this.dragon.out;
    this.fireworks.update(dt);
    this.stepLever(dt);
    this.rows.forEach(({ stones, paint, ink, done }, r) => {
      paint.dark = damp(paint.dark, done ? 1 : 0, 6, dt);
      ink.faded = FADED * paint.dark;
      const glow = r === this.lit ? LIT * (0.6 + 0.4 * Math.sin(this.clock * 3.2)) : 0;
      paint.glow = damp(paint.glow, glow, 6, dt);
      for (const stone of stones) {
        stone.wait -= dt;
        if (stone.wait <= 0) stone.y = damp(stone.y, stone.level, stone.level === SUNK ? SINK_RATE : RISE_RATE, dt);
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
    this.splashes.update(dt);
    for (const whisk of this.whisks) whisk.update(dt);
    this.stepStir(dt);
    // With every heart the wheel behind his head turns faster and shines more, and his colours climb.
    const { restored } = this.giant;
    this.haloPaint.glow = 0.45 * restored;
    if (this.halo) this.halo.rotation.z -= dt * 0.14 * restored;
    this.giantPaint.renewed = restored < 0.01 ? -10 : RISE.from + (RISE.to - RISE.from) * restored;
    this.locks.forEach((lock, i) => {
      // Something pulls at the chains: the whole post trembles, and the heart rattles on it.
      const pull = this.shaking * (1 + 0.5 * Math.sin(this.clock * 5 + i * 2));
      lock.model.rotation.set(0.05 * pull * Math.sin(this.clock * 41 + i), 0, 0.07 * pull * Math.sin(this.clock * 37 + i * 1.7));
      lock.heart.rotation.z = 0.3 * pull * Math.sin(this.clock * 29 + i);
      if (lock.time === null) return;
      lock.time = Math.min(LOCK_SECONDS, lock.time + dt);
      const t = lock.time / LOCK_SECONDS;
      // The heart itself is in the giant's hand by now.
      lock.chain.position.y = -2.4 * t * t;
      lock.heart.visible = false;
      lock.chain.visible = t < 1;
    });
  }

  /** The statue with its two paints: what the weather wore, and what it did not. */
  private wakeable(lockPaint: GouacheMaterial): StoneGiant {
    const { scene, library, plan } = this.options;
    const statue = scene.getObjectByName('torso')?.parent;
    if (!statue) throw new Error('The lake has no giant');
    statue.traverse((node) => { if (node instanceof THREE.Mesh && node.geometry.getAttribute('_fresh')) node.material = this.giantPaint; });
    const heart = (): THREE.Object3D => {
      const own = part(library.instantiate('lockPost'), 'heart');
      applyGouache(own, {}, lockPaint);
      own.position.set(0, 0, 0);
      own.scale.setScalar(LOCK_SIZE);
      return new THREE.Group().add(own);
    };
    return new StoneGiant(statue, heart, scene.getObjectByName(plan.giantTree));
  }

  private placeLever(): LakeStage['lever'] {
    const { scene, library, physics, plan: { lever } } = this.options;
    const root = library.instantiate('lever');
    const paint = applyGouache(root, { keep: 0.6 });
    root.position.set(lever.x, lever.y, lever.z);
    root.scale.setScalar(1.3);
    const beam = new THREE.Mesh(beamShape(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    beam.name = 'lever beam';
    beam.position.copy(root.position);
    beam.renderOrder = 5;
    beam.visible = false;
    scene.add(root, beam);
    physics.addStatic({ id: 'lever', layer: Layer.World, shape: { kind: 'box', halfExtents: [0.5, 0.8, 0.5] }, position: { x: lever.x, y: lever.y + 0.8, z: lever.z } });
    const arm = part(root, 'arm');
    arm.rotation.z = -LEVER_TURN;
    return { arm, paint, beam, ready: false };
  }

  private stepLever(dt: number): void {
    const { arm, paint, beam, ready } = this.lever;
    arm.rotation.z = damp(arm.rotation.z, ready ? LEVER_TURN : -LEVER_TURN, LEVER_RATE, dt);
    paint.glow = damp(paint.glow, ready ? 0.22 + 0.16 * Math.sin(this.clock * 4) : 0, 6, dt);
    const wide = damp(beam.scale.x, ready ? 1 : 0.001, 4, dt);
    beam.scale.set(wide, 1, wide);
    beam.visible = wide > 0.02;
  }

  private stepStir(dt: number): void {
    const { stirring } = this;
    stirring.time += dt;
    const { time, seconds } = stirring;
    const strength = Math.max(0, Math.min(1, time / SWELL, (seconds - time) / CALM));
    STIR.uStir.value = strength;
    STIR.uChurn.value += dt * (DRIFT + CHURN * strength);
    for (const heave of this.heaves) heave.update(dt);
    if (strength < 0.5 || time < this.heaved * HEAVE_EVERY) return;
    // Up and down his length by leaps, never twice in one place.
    const { x, z, r } = BACK[25 + ((this.heaved * 47) % (BACK.length - 25))];
    this.heaves[this.heaved % this.heaves.length].start({ x: x + (this.heaved % 2 ? r : -r), y: this.options.plan.water, z });
    this.heaved += 1;
  }
}

/** Swelling, holding and dying away, seconds; and how the churning quickens. */
const SWELL = 0.5;
const CALM = 1.2;
const DRIFT = 0.5;
const CHURN = 6.5;
/** Splashes along his back: their size, and seconds between them. */
const HEAVE = 0.75;
const HEAVE_EVERY = 0.34;

/** Between these heights, metres, the giant's first colours come back: from under his knees to over his head. */
const RISE = { from: 0.6, to: 23 } as const;

function part(root: THREE.Object3D, name: string): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`lock_post.glb has no "${name}"`);
  return node;
}
