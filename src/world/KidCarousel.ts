import type * as THREE from 'three';
import type { Vec3 } from '../core/contracts';
import { damp } from '../core/math';
import type { CharacterView } from './CharacterView';

/** Metres from the middle of the turntable to each child. */
const RADIUS = 1.5;
/** How high its deck stands above the ground. */
const DECK = 0.42;
/** The ring is seen a little from one side, so the child at the back shows past the one in front. */
const ASKEW = 0.42;
const TURN_RATE = 5;
const LEAVE_RATE = 13;
/** Those at the sides look a little outwards, as on a real one. */
const TURNED_OUT = 0.55;

/** Where child `i` of `n` stands when the ring has turned by `turn`: 0 is the front, -1 and 1 either side of it. */
export function placeInRing(i: number, turn: number, n: number): number {
  const steps = (((i - turn) % n) + n) % n;
  return steps >= n / 2 ? steps - n : steps;
}

/** The children on a turntable; the one in front, on the player's own spot, is the one he will be. */
export class KidCarousel {
  private chosen: number;
  /** Runs on past the last child rather than winding back, so the ring always turns the way he pushed. */
  private turn: number;
  private readonly wanted: { turn: number };
  private present = 1;
  private leaving = false;

  constructor(private readonly kids: readonly CharacterView[], private readonly table: THREE.Object3D | null, first = 0) {
    this.chosen = first;
    this.turn = first;
    this.wanted = { turn: first };
  }

  get index(): number {
    return this.chosen;
  }

  /** 1 brings the next child to the front, -1 the one before. */
  step(by: number): void {
    if (this.leaving) return;
    this.wanted.turn += by;
    this.chosen = ((this.wanted.turn % this.kids.length) + this.kids.length) % this.kids.length;
    this.kids[this.chosen].cheer();
  }

  /** The one in front stays to play; the others slip away. */
  choose(): CharacterView {
    this.leaving = true;
    this.kids[this.chosen].root.scale.setScalar(1);
    return this.kids[this.chosen];
  }

  /** How far the deck lifts whoever stands on it. */
  get lift(): number {
    return DECK * this.present;
  }

  /** The middle of the ring when its front is at `at`. */
  middle(at: Vec3): Vec3 {
    return { x: at.x - RADIUS * Math.sin(ASKEW), y: at.y, z: at.z - RADIUS * Math.cos(ASKEW) };
  }

  /** False once only the chosen child is left. */
  update(dt: number, at: Vec3): boolean {
    this.turn = damp(this.turn, this.wanted.turn, TURN_RATE, dt);
    if (this.leaving) this.present = damp(this.present, 0, LEAVE_RATE, dt);
    const here = this.present > 0.12;
    const step = (2 * Math.PI) / this.kids.length;
    const middle = this.middle(at);
    this.kids.forEach((kid, i) => {
      if (this.leaving && i === this.chosen) return;
      kid.root.visible = here;
      const round = placeInRing(i, this.turn, this.kids.length) * step;
      const angle = ASKEW + round;
      const spot = { x: middle.x + RADIUS * Math.sin(angle), y: at.y + this.lift, z: middle.z + RADIUS * Math.cos(angle) };
      kid.root.scale.setScalar(this.present);
      kid.setPose(spot, spot, 1);
      kid.setFacing(TURNED_OUT * Math.sin(round));
      kid.update(dt);
    });
    if (this.table) {
      this.table.visible = here;
      this.table.position.set(middle.x, at.y + this.lift, middle.z);
      this.table.scale.setScalar(this.present);
      this.table.rotation.y = ASKEW - this.turn * step;
    }
    return here;
  }
}
