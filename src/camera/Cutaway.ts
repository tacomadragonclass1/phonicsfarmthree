import type { Vec3 } from '../core/contracts';
import { clamp, lerp } from '../core/math';

type Point = readonly [number, number, number];
/** Somewhere worth showing: where the camera stands and what it looks at. Same way round as the game's own view. */
export interface CutawayShot { eye: Point; at: Point }
/** One place on a longer flight, and the seconds taken to get there from the one before. */
export interface FlightStop extends CutawayShot {
  seconds: number;
  /** Comes to rest here, instead of sweeping through. */
  still?: boolean;
}

export interface FlightOptions {
  /** Seconds it stays at the last stop. */
  hold?: number;
  /** Begins at the first stop outright, for a picture that was hidden until now, instead of flying there from Chuck. */
  cut?: boolean;
  /** Ends outright after the last stop instead of flying home, for a place too far away. Warns through `ending` this many seconds before. */
  veil?: number;
}

/** Seconds to fly there, and to fly back. */
export const FLIGHT = 2.4;
/** How far the flight rises on the way, so it goes over the trees and not through them. */
const ARC = 6;

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Flies the camera off to show something far from Chuck, or a whole string of things, and brings it back. */
export class Cutaway {
  private stops: readonly FlightStop[] = [];
  private time = 0;
  /** Seconds before the first stop, along the stops with the wait at the end, and the moment it turns for home. */
  private out = 0;
  private home = 0;
  private flying = false;
  private veil: number | null = null;

  /** `hold` is how many seconds it stays. */
  start(shot: CutawayShot, hold: number): void {
    this.fly([{ ...shot, seconds: 0 }], { hold });
  }

  fly(stops: readonly FlightStop[], { hold = 0, cut = false, veil }: FlightOptions = {}): void {
    this.stops = stops;
    this.out = cut ? 0 : FLIGHT;
    this.home = this.out + stops.slice(1).reduce((sum, stop) => sum + stop.seconds, 0) + hold;
    this.time = 0;
    this.flying = stops.length > 0;
    this.veil = veil ?? null;
  }

  /** Straight home from wherever it is; one still on its way out arrives first. */
  skip(): void {
    if (this.flying) this.home = Math.min(this.home, Math.max(this.out, this.time) + (this.veil ?? 0));
  }

  get active(): boolean {
    return this.flying;
  }

  /** It is there, looking. */
  get arrived(): boolean {
    return this.flying && this.time >= this.out;
  }

  /** It is about to end outright: time to hide the jump. */
  get ending(): boolean {
    return this.flying && this.veil !== null && this.time >= this.home - this.veil;
  }

  /** 0 with Chuck, 1 at the far place. */
  get share(): number {
    if (!this.flying) return 0;
    const out = this.out > 0 ? this.time / this.out : 1;
    const back = this.veil !== null ? 1 : (this.home + FLIGHT - this.time) / FLIGHT;
    return smooth(clamp(Math.min(out, back), 0, 1));
  }

  update(dt: number): void {
    if (!this.flying) return;
    this.time += dt;
    if (this.time >= this.home + (this.veil !== null ? 0 : FLIGHT)) this.flying = false;
  }

  /** Moves the game's own view towards the shot; `eye` and `at` are changed in place. */
  apply(eye: Vec3, at: Vec3): void {
    const { share } = this;
    if (share === 0) return;
    const rise = ARC * Math.sin(Math.PI * share);
    // Turned for home, it lets go of the stops where it was.
    const along = clamp(Math.min(this.time, this.home) - this.out, 0, Infinity);
    eye.x = lerp(eye.x, this.between('eye', 0, along), share);
    eye.y = lerp(eye.y, this.between('eye', 1, along), share) + rise;
    eye.z = lerp(eye.z, this.between('eye', 2, along), share);
    at.x = lerp(at.x, this.between('at', 0, along), share);
    at.y = lerp(at.y, this.between('at', 1, along), share) + rise * 0.4;
    at.z = lerp(at.z, this.between('at', 2, along), share);
  }

  /** A smooth line through every stop, slowing down only at the still ones. */
  private between(which: 'eye' | 'at', axis: 0 | 1 | 2, along: number): number {
    const { stops } = this;
    let from = 0, begun = 0;
    while (from < stops.length - 1 && along >= begun + stops[from + 1].seconds) begun += stops[++from].seconds;
    const value = (i: number): number => stops[i][which][axis];
    if (from >= stops.length - 1) return value(stops.length - 1);
    /** Units a second as it passes a stop; still at both ends. */
    const speed = (i: number): number => (i === 0 || i === stops.length - 1 || stops[i].still ? 0 : (value(i + 1) - value(i - 1)) / (stops[i].seconds + stops[i + 1].seconds));
    const { seconds } = stops[from + 1];
    const t = (along - begun) / seconds;
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * value(from) + (t3 - 2 * t2 + t) * seconds * speed(from) + (3 * t2 - 2 * t3) * value(from + 1) + (t3 - t2) * seconds * speed(from + 1);
  }
}
