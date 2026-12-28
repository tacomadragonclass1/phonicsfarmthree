import type { Vec3 } from '../core/contracts';
import { clamp, lerp } from '../core/math';

/** Somewhere worth showing: where the camera stands and what it looks at. Same way round as the game's own view. */
export interface CutawayShot { eye: readonly [number, number, number]; at: readonly [number, number, number] }

/** Seconds to fly there, and to fly back. */
export const FLIGHT = 2.4;
/** How far the flight rises on the way, so it goes over the trees and not through them. */
const ARC = 6;

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Flies the camera off to show something far from Chuck, waits there, and brings it back. */
export class Cutaway {
  private shot: CutawayShot | null = null;
  private time = 0;
  private hold = 0;

  /** `hold` is how many seconds it stays. */
  start(shot: CutawayShot, hold: number): void {
    this.shot = shot;
    this.hold = hold;
    this.time = 0;
  }

  get active(): boolean {
    return this.shot !== null;
  }

  /** It is there, looking. */
  get arrived(): boolean {
    return this.shot !== null && this.time >= FLIGHT;
  }

  /** 0 with Chuck, 1 at the far place. */
  get share(): number {
    if (!this.shot) return 0;
    const out = this.time / FLIGHT;
    const back = (2 * FLIGHT + this.hold - this.time) / FLIGHT;
    return smooth(clamp(Math.min(out, back), 0, 1));
  }

  update(dt: number): void {
    if (!this.shot) return;
    this.time += dt;
    if (this.time >= 2 * FLIGHT + this.hold) this.shot = null;
  }

  /** Moves the game's own view towards the shot; `eye` and `at` are changed in place. */
  apply(eye: Vec3, at: Vec3): void {
    const { shot, share } = this;
    if (!shot || share === 0) return;
    const rise = ARC * Math.sin(Math.PI * share);
    eye.x = lerp(eye.x, shot.eye[0], share);
    eye.y = lerp(eye.y, shot.eye[1], share) + rise;
    eye.z = lerp(eye.z, shot.eye[2], share);
    at.x = lerp(at.x, shot.at[0], share);
    at.y = lerp(at.y, shot.at[1], share) + rise * 0.4;
    at.z = lerp(at.z, shot.at[2], share);
  }
}
