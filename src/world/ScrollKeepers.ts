import * as THREE from 'three';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { applyGouache, GouacheMaterial } from '../assets/look/GouacheMaterial';
import { damp } from '../core/math';
import type { Scrolls } from '../game/ScrollHunt';
import type { KeeperSpot } from './scenePlan';
import { wordShapes } from './wordShapes';

const DEG = Math.PI / 180;
/** The open scroll hangs in the air over its keeper's head, this high at its middle. */
const SCROLL_HEIGHT = 2.35;
const PAPER_WIDTH = 1.75;
const ROLLED = 0.02;
const WORD_SIZE = 0.86;
/** Light standing over a scroll nobody has claimed yet. */
const BEAM_HEIGHT = 6;
const GONE_SECONDS = 1.1;

interface Keeper { root: THREE.Object3D; roll: THREE.Object3D; beam: THREE.Mesh; word: string | null; hop: number; gone: number; lapY: number }

/** The little stone keepers: what each has in its lap, and the one scroll that is open. */
export class ScrollKeepers implements Scrolls {
  private readonly keepers: Keeper[];
  private readonly scroll: THREE.Object3D;
  private readonly paper: THREE.Object3D;
  private readonly rods: readonly THREE.Object3D[];
  private readonly ink: THREE.Mesh;
  private readonly shapes: Map<string, THREE.BufferGeometry>;
  private readonly light: THREE.MeshBasicMaterial;
  private reader: number | null = null;
  private openTo = 0;
  private open = 0;
  private clock = 0;

  constructor(options: { spots: readonly KeeperSpot[]; heights: readonly number[]; scene: THREE.Scene; library: AssetLibrary }) {
    const { spots, heights, scene, library } = options;
    const stone = new GouacheMaterial();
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
      const roll = root.getObjectByName('scroll');
      if (!roll) throw new Error('keeper.glb has no "scroll"');
      const glow = new THREE.Mesh(beam, this.light);
      glow.name = 'mist beam';
      glow.position.set(spot.x, heights[i] + 0.1, spot.z);
      glow.renderOrder = 5;
      scene.add(root, glow);
      return { root, roll, beam: glow, word: null, hop: 0, gone: 0, lapY: roll.position.y };
    });
    this.scroll = library.instantiate('scroll');
    applyGouache(this.scroll, { keep: 0.9 });
    const [paper, left, right] = ['paper', 'left', 'right'].map((name) => {
      const node = this.scroll.getObjectByName(name);
      if (!node) throw new Error(`scroll.glb has no "${name}"`);
      return node;
    });
    this.paper = paper;
    this.rods = [left, right];
    this.shapes = wordShapes(library);
    this.ink = new THREE.Mesh(new THREE.BufferGeometry(), new GouacheMaterial({ keep: 0.95 }));
    this.ink.rotation.x = Math.PI / 2;
    this.ink.position.set(0, -0.02, 0.03);
    this.scroll.add(this.ink);
    this.scroll.visible = false;
    scene.add(this.scroll);
  }

  deal(words: readonly (string | null)[]): void {
    this.reader = null;
    this.openTo = 0;
    this.keepers.forEach((keeper, i) => {
      keeper.word = words[i];
      keeper.gone = 0;
      keeper.roll.visible = keeper.word !== null;
      keeper.roll.position.y = keeper.lapY;
      keeper.roll.scale.setScalar(1);
    });
  }

  unroll(index: number): void {
    const keeper = this.keepers[index];
    this.reader = index;
    this.open = 0;
    this.openTo = 1;
    keeper.roll.visible = false;
    keeper.hop = 1;
    this.ink.geometry = this.shapes.get(keeper.word ?? '') ?? this.ink.geometry;
    this.scroll.visible = true;
  }

  roll(index: number): void {
    this.openTo = 0;
    this.keepers[index].hop = 1;
  }

  give(index: number): void {
    const keeper = this.keepers[index];
    keeper.word = null;
    keeper.gone = GONE_SECONDS;
    keeper.hop = 1;
  }

  /** `yaw` is the way the camera looks: an open scroll is turned to be read. */
  update(dt: number, yaw: number): void {
    this.clock += dt;
    this.keepers.forEach((keeper, i) => {
      const { root, beam } = keeper;
      keeper.hop = Math.max(0, keeper.hop - dt * 1.7);
      const bounce = Math.sin(keeper.hop * Math.PI * 2) * keeper.hop;
      root.scale.set(1 + 0.06 * bounce, 1 - 0.09 * bounce, 1 + 0.06 * bounce);
      const wide = keeper.word !== null && this.reader !== i ? 1 + 0.12 * Math.sin(this.clock * 1.6 + i) : 0;
      const now = damp(beam.scale.x, wide, 4, dt);
      beam.visible = now > 0.01;
      beam.scale.set(Math.max(now, 0.001), 1, Math.max(now, 0.001));
    });
    if (this.reader === null) return;
    const keeper = this.keepers[this.reader];
    this.open = damp(this.open, this.openTo, this.openTo ? 5 : 8, dt);
    // Out of the keeper's lap and up; after the right word it goes on up, to Annette's notebook.
    const rise = Math.min(1, this.open * 1.5);
    const gone = keeper.gone > 0 ? 1 - (keeper.gone = Math.max(0.0001, keeper.gone - dt)) / GONE_SECONDS : 0;
    const width = Math.max(ROLLED, PAPER_WIDTH * this.open * (1 - gone));
    this.paper.scale.x = width;
    this.rods.forEach((rod, k) => { rod.position.x = (k ? 1 : -1) * (width / 2 + 0.05); });
    this.ink.scale.set(WORD_SIZE * Math.min(1, width / PAPER_WIDTH), WORD_SIZE, WORD_SIZE);
    this.ink.visible = width > 0.5;
    this.scroll.position.copy(keeper.root.position);
    this.scroll.position.y += 0.7 + (SCROLL_HEIGHT - 0.7) * rise + 0.03 * Math.sin(this.clock * 2) + 4 * gone * gone;
    this.scroll.rotation.set(0, yaw + Math.PI, 0);
    this.scroll.scale.setScalar((0.35 + 0.65 * rise) * (1 - 0.7 * gone));
    if (gone >= 0.99 || (this.openTo === 0 && this.open < 0.03)) {
      this.scroll.visible = false;
      keeper.roll.visible = keeper.word !== null;
      keeper.gone = 0;
      this.reader = null;
    }
  }
}

/** A tall cone of light, bright at its foot and nothing at its top. */
function beamShape(): THREE.BufferGeometry {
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
