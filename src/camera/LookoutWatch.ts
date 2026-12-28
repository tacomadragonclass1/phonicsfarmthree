import type { Lookout } from '../world/scenePlan';

/** Decides which view, if any, the camera should be showing as Chuck walks about. */
export class LookoutWatch {
  private current: Lookout | null = null;
  /** Seconds a timed view still has to run; it plays out even if he walks on. */
  private left = 0;
  /** Seconds until each view may be shown again. */
  private readonly resting = new Map<string, number>();
  /** Timed views already played that he has not walked out of yet: standing still must not replay them. */
  private readonly played = new Set<string>();

  constructor(private readonly lookouts: readonly Lookout[]) {}

  /** `busy` while something more important, a letter, has the camera. */
  update(x: number, z: number, dt: number, busy: boolean): Lookout | null {
    for (const [name, seconds] of this.resting) this.resting.set(name, seconds - dt);
    this.left -= dt;
    const inside = (l: Lookout): boolean => x > l.west && x < l.east && z > l.north && z < l.south;
    for (const l of this.lookouts) if (l !== this.current && !inside(l)) this.played.delete(l.name);
    if (busy) this.finish(inside);
    else {
      const now = this.current;
      if (now && (now.seconds === undefined ? !inside(now) : this.left <= 0)) this.finish(inside);
      const next = this.lookouts.find((l) => inside(l) && l !== this.current && !this.played.has(l.name) && (this.resting.get(l.name) ?? 0) <= 0);
      if (next && (!this.current || this.current.seconds !== undefined)) {
        this.finish(inside);
        this.current = next;
        this.left = next.seconds ?? 0;
      }
    }
    return this.current;
  }

  private finish(inside: (l: Lookout) => boolean): void {
    if (this.current) {
      this.resting.set(this.current.name, this.current.rest ?? 0);
      if (this.current.seconds !== undefined && inside(this.current)) this.played.add(this.current.name);
    }
    this.current = null;
  }
}
