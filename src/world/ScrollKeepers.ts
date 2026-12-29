import * as THREE from 'three';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { applyGouache, GouacheMaterial } from '../assets/look/GouacheMaterial';
import { damp } from '../core/math';
import type { Scrolls } from '../game/ScrollHunt';
import type { KeeperSpot } from './scenePlan';
import { wordShapes } from './wordShapes';

const DEG = Math.PI / 180;
/** The open scroll stands in its keeper's lap between its two fists, leaning back to be read. */
const HELD = { y: 0.68, z: 0.62, lean: -0.3, scale: 0.68 } as const;
const PAPER_WIDTH = 1.75;
const ROLLED = 0.02;
const WORD_SIZE = 0.86;
/** Light standing over a scroll nobody has claimed yet. */
const BEAM_HEIGHT = 6;
const BEAM_CLOSE = 5;
/** The right scroll rolls up, then goes under his arm; later from there to Annette. */
const ROLL_UP = 0.45;
const FLY = 0.4;
const ARC = 0.5;
/** The rolled one under his arm, beside the size it has in the model. */
const TUCKED = 1.2;

interface Keeper {
  root: THREE.Object3D; holding: THREE.Object3D; resting: THREE.Object3D;
  scroll: THREE.Object3D; paper: THREE.Object3D; rods: readonly THREE.Object3D[]; ink: THREE.Mesh;
  beam: THREE.Mesh; word: string | null; hop: number; yaw: number; size: number; lift: number;
}

/** The little stone keepers with their open scrolls, and the one scroll that is on its way to Annette. */
export class ScrollKeepers implements Scrolls {
  private readonly keepers: Keeper[];
  private readonly roll = new THREE.Group();
  private readonly shapes: Map<string, THREE.BufferGeometry>;
  private readonly light: THREE.MeshBasicMaterial;
  /** The scroll being taken: from this keeper, for this long. */
  private taking: { keeper: number; time: number } | null = null;
  private handing: number | null = null;
  private readonly from = new THREE.Vector3();
  private readonly near = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly turned = new THREE.Quaternion();
  private clock = 0;

  constructor(options: { spots: readonly KeeperSpot[]; heights: readonly number[]; scene: THREE.Scene; library: AssetLibrary }) {
    const { spots, heights, scene, library } = options;
    const stone = new GouacheMaterial();
    const parchment = new GouacheMaterial({ keep: 0.9 });
    const inkPaint = new GouacheMaterial({ keep: 0.95 });
    this.shapes = wordShapes(library);
    this.light = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const beam = beamShape();
    this.keepers = spots.map((spot, i) => {
      const root = library.instantiate('keeper');
      applyGouache(root, {}, stone);
      root.position.set(spot.x, heights[i], spot.z);
      root.rotation.y = spot.yaw * DEG;
      for (let hat = 0; hat < 4; hat++) {
        const node = root.getObjectByName(`hat${hat}`);
        if (node) node.visible = hat === i % 4;
      }
      const rolled = part(root, 'scroll');
      rolled.visible = false;
      if (i === 0) {
        const own = rolled.clone();
        own.visible = true;
        // As modelled it lies across a lap; under an arm it lies fore and aft.
        own.position.set(0, 0, 0);
        own.rotation.y = Math.PI / 2;
        applyGouache(own, {}, parchment);
        this.roll.add(own);
      }
      const scroll = library.instantiate('scroll');
      applyGouache(scroll, {}, parchment);
      scroll.position.set(0, HELD.y, HELD.z);
      scroll.rotation.x = HELD.lean;
      scroll.scale.setScalar(HELD.scale);
      const ink = new THREE.Mesh(new THREE.BufferGeometry(), inkPaint);
      ink.rotation.x = Math.PI / 2;
      ink.position.set(0, -0.02, 0.03);
      scroll.add(ink);
      root.add(scroll);
      const glow = new THREE.Mesh(beam, this.light);
      glow.name = 'mist beam';
      glow.position.set(spot.x, heights[i] + 0.1, spot.z);
      glow.renderOrder = 5;
      scene.add(root, glow);
      return {
        root, holding: part(root, 'holding'), resting: part(root, 'resting'), scroll, paper: part(scroll, 'paper'), rods: [part(scroll, 'left'), part(scroll, 'right')], ink,
        beam: glow, word: null, hop: 0, yaw: spot.yaw * DEG, size: 1, lift: 0,
      };
    });
    this.roll.name = 'taken scroll';
    this.roll.visible = false;
    scene.add(this.roll);
    this.deal(spots.map(() => null));
  }

  deal(words: readonly (string | null)[]): void {
    this.taking = null;
    this.handing = null;
    this.roll.visible = false;
    this.keepers.forEach((keeper, i) => {
      keeper.word = words[i];
      if (keeper.word !== null) keeper.ink.geometry = this.shapes.get(keeper.word) ?? keeper.ink.geometry;
      this.hold(keeper, keeper.word !== null);
      this.unrolled(keeper, 1);
    });
  }

  /** Off to the party: it stands here from now on, facing the same way as the guests. */
  bringTo(index: number, at: { x: number; y: number; z: number }): void {
    const keeper = this.keepers[index];
    keeper.root.position.set(at.x, at.y, at.z);
    keeper.yaw = Math.atan2(-at.x * 0.4, 6);
    keeper.size = 0.01;
    // Hands free for dancing.
    keeper.word = null;
    this.hold(keeper, false);
    keeper.lift = 0;
  }

  get count(): number {
    return this.keepers.length;
  }

  nod(index: number): void {
    this.keepers[index].hop = 1;
  }

  take(index: number): void {
    this.keepers[index].word = null;
    this.taking = { keeper: index, time: 0 };
  }

  handOver(): void {
    this.taking = null;
    this.handing = 0;
    this.from.copy(this.roll.position);
  }

  /** `arm` is where he carries a scroll, `annette` where she takes it. */
  update(dt: number, arm: THREE.Object3D, annette: THREE.Vector3, beat: number | null = null): void {
    this.clock += dt;
    arm.updateWorldMatrix(true, false);
    arm.getWorldPosition(this.near);
    this.keepers.forEach((keeper, i) => {
      const { root, beam } = keeper;
      keeper.hop = Math.max(0, keeper.hop - dt * 1.7);
      const bounce = Math.sin(keeper.hop * Math.PI * 2) * keeper.hop;
      keeper.size = damp(keeper.size, 1, 9, dt);
      // Stone, but round: squashed on the beat, up off it, every other one the other way about.
      const way = i % 2 ? 1 : -1, swing = beat === null ? 0 : Math.sin(Math.PI * beat), squash = beat === null ? 0 : 0.10 * Math.cos(2 * Math.PI * beat);
      root.rotation.set(0, keeper.yaw + (beat === null ? 0 : way * 0.55 * Math.sin(Math.PI * 0.5 * beat)), way * 0.20 * swing);
      const stand = keeper.lift;
      keeper.lift = beat === null ? 0 : 0.30 * Math.abs(swing);
      root.position.y += keeper.lift - stand;
      root.scale.set(1 + 0.06 * bounce + squash, 1 - 0.09 * bounce - squash, 1 + 0.06 * bounce + squash).multiplyScalar(keeper.size);
      // Only to be seen from afar: beside him it would hang over the word like a veil.
      const wide = keeper.word !== null && this.near.distanceToSquared(root.position) > BEAM_CLOSE ** 2 ? 1 + 0.12 * Math.sin(this.clock * 1.6 + i) : 0;
      const now = damp(beam.scale.x, wide, 4, dt);
      beam.visible = now > 0.01;
      beam.scale.set(Math.max(now, 0.001), 1, Math.max(now, 0.001));
    });
    if (this.handing !== null) this.stepHanding(dt, annette);
    else if (this.taking) this.stepTaking(dt, arm);
  }

  private stepTaking(dt: number, arm: THREE.Object3D): void {
    if (!this.taking) return;
    const { keeper: index } = this.taking;
    const keeper = this.keepers[index];
    const time = (this.taking.time += dt);
    if (time < ROLL_UP) {
      this.unrolled(keeper, 1 - time / ROLL_UP);
      return;
    }
    if (keeper.scroll.visible) {
      this.hold(keeper, false);
      keeper.hop = 1;
      keeper.scroll.getWorldPosition(this.from);
    }
    this.to.copy(this.near);
    arm.getWorldQuaternion(this.turned);
    const t = Math.min(1, (time - ROLL_UP) / FLY);
    this.roll.visible = true;
    this.roll.position.lerpVectors(this.from, this.to, t);
    this.roll.position.y += ARC * Math.sin(Math.PI * t);
    this.roll.quaternion.copy(this.turned);
    this.roll.scale.setScalar(1.3 + (TUCKED - 1.3) * t);
  }

  private stepHanding(dt: number, annette: THREE.Vector3): void {
    this.handing = (this.handing ?? 0) + dt;
    const t = Math.min(1, this.handing / FLY);
    this.roll.position.lerpVectors(this.from, this.to.set(annette.x, annette.y + 0.8, annette.z), t);
    this.roll.position.y += ARC * Math.sin(Math.PI * t);
    this.roll.scale.setScalar(Math.max(0.01, TUCKED * (1 - 0.6 * t)));
    if (t < 1) return;
    this.roll.visible = false;
    this.handing = null;
  }

  /** With a scroll its fists are up on the rods; without, its hands lie in its lap. */
  private hold(keeper: Keeper, holding: boolean): void {
    keeper.scroll.visible = keeper.holding.visible = holding;
    keeper.resting.visible = !holding;
  }

  /** 1 is wide open, 0 rolled up. */
  private unrolled(keeper: Keeper, open: number): void {
    const width = Math.max(ROLLED, PAPER_WIDTH * open);
    keeper.paper.scale.x = width;
    keeper.rods.forEach((rod, k) => { rod.position.x = (k ? 1 : -1) * (width / 2 + 0.05); });
    keeper.ink.scale.set(WORD_SIZE * open, WORD_SIZE, WORD_SIZE);
    keeper.ink.visible = width > 0.5;
  }
}

function part(root: THREE.Object3D, name: string): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`The keeper or its scroll has no "${name}"`);
  return node;
}

/** A tall cone of light, bright at its foot and nothing at its top. */
export function beamShape(): THREE.BufferGeometry {
  const shape = new THREE.CylinderGeometry(1.0, 0.8, BEAM_HEIGHT, 14, 12, true);
  shape.translate(0, BEAM_HEIGHT / 2, 0);
  const { position } = shape.attributes;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    // Nothing at the foot either, or it would wash out the keeper sitting in it.
    const up = position.getY(i) / BEAM_HEIGHT;
    const k = Math.min(1, up / 0.32) * (1 - up) ** 1.2 * 0.17;
    colours.set([1.0 * k, 0.62 * k, 0.12 * k], i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return shape;
}
