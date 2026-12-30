import type { Vec3 } from '../core/contracts';
import { horizontalDistance } from '../core/math';

/** Close enough to be bumping into it: a letter stops him about 0.7 m off, 1 m at a corner, a stone keeper 0.9 m. */
const TOUCH = 1.2;
/** Past the reach of the button, so a thing that has gone dark is a thing he may walk into again. */
const AWAY = 1.9;

export interface Touchable {
  readonly id: string;
  readonly position: Vec3;
}

/**
 * Letters and scrolls are taken by walking into them. What he has just put down, or just had read to him, waits until he
 * has stepped away, or it would leap back into his hands; so does everything beside it, or a pile could never be left.
 */
export class TouchTake {
  private readonly waiting = new Set<string>();
  private wasFull = false;

  /** True when he should take `nearest` now. `full`: his hands are. `allowed`: false while it would interrupt something. */
  step(at: Vec3, things: readonly Touchable[], nearest: Touchable | null, full: boolean, allowed: boolean): boolean {
    const emptied = this.wasFull && !full;
    this.wasFull = full;
    for (const { id, position } of things) {
      if (horizontalDistance(at, position) > AWAY) this.waiting.delete(id);
      else if (emptied) this.waiting.add(id);
    }
    if (full || !allowed || nearest === null || this.waiting.has(nearest.id) || horizontalDistance(at, nearest.position) > TOUCH) return false;
    this.waiting.add(nearest.id);
    return true;
  }
}
