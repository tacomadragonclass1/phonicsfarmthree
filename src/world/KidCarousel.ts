import type { Vec3 } from '../core/contracts';
import { clamp, damp } from '../core/math';
import type { CharacterView } from './CharacterView';

/** Metres between neighbours, and how far each stands behind the one in front. */
const APART = 1.5;
const BEHIND = 0.45;
const TURN_RATE = 7;
const LEAVE_RATE = 9;
/** They face the camera, turned in a little towards the middle. */
const TURNED_IN = 0.3;

/** Where child `i` of `n` stands when the ring has turned by `turn`: 0 is the front, -1 and 1 either side of it. */
export function placeInRing(i: number, turn: number, n: number): number {
  const steps = (((i - turn) % n) + n) % n;
  return steps >= n / 2 ? steps - n : steps;
}

/** The children side by side at the opening; the one in front, on the player's own spot, is the one he will be. */
export class KidCarousel {
  private chosen: number;
  /** Runs on past the last child rather than winding back, so the ring always turns the way he pushed. */
  private turn: number;
  private readonly wanted: { turn: number };
  private present = 1;
  private leaving = false;

  constructor(private readonly kids: readonly CharacterView[], private readonly groundY: (x: number, z: number) => number, first = 0) {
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

  /** False once only the chosen child is left. */
  update(dt: number, at: Vec3): boolean {
    this.turn = damp(this.turn, this.wanted.turn, TURN_RATE, dt);
    if (this.leaving) this.present = damp(this.present, 0, LEAVE_RATE, dt);
    this.kids.forEach((kid, i) => {
      if (this.leaving && i === this.chosen) return;
      const place = placeInRing(i, this.turn, this.kids.length);
      const away = Math.abs(place);
      const size = this.present * clamp((1.8 - away) / 0.6, 0, 1);
      kid.root.visible = size > 0.02;
      if (!kid.root.visible) return;
      const x = at.x + APART * place;
      const z = at.z - BEHIND * away;
      const spot = { x, y: away < 0.05 ? at.y : this.groundY(x, z), z };
      kid.root.scale.setScalar(size);
      kid.setPose(spot, spot, 1);
      kid.setFacing(-TURNED_IN * place);
      kid.update(dt);
    });
    return this.present > 0.02;
  }
}
