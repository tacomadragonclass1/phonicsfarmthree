import type { Vec3 } from '../core/contracts';

/** Seconds between the spots he is remembered at. */
const EVERY = 0.5;
/** Falling longer than this, he is not coming down on anything: the longest hop is well under a second. */
const TOO_LONG = 2.5;

/** Remembers where he last stood firmly, to bring him back if he ever slips out of the world. */
export class SafeGround {
  /** The last spot and the one before it: the last may be the very edge he slipped from. */
  private readonly spots: Vec3[];
  private since = 0;
  private falling = 0;

  /** `lowest`: no ground anywhere is under this. */
  constructor(start: Vec3, private readonly lowest: number) {
    this.spots = [{ ...start }, { ...start }];
  }

  /** Where to put him back, or null while all is well. */
  step(dt: number, at: Vec3, grounded: boolean): Vec3 | null {
    this.since += dt;
    this.falling = grounded ? 0 : this.falling + dt;
    if (at.y < this.lowest || this.falling > TOO_LONG) {
      this.falling = 0;
      this.since = 0;
      // Back to the older spot, and to it again should that one fail too.
      this.spots[0] = this.spots[1];
      return { ...this.spots[1] };
    }
    if (grounded && this.since >= EVERY) {
      this.since = 0;
      this.spots[1] = this.spots[0];
      this.spots[0] = { ...at };
    }
    return null;
  }
}
