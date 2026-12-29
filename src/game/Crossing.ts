import type { WordRow } from './trickyWords';

export interface CrossingSpots {
  /** Middle of each row, z, nearest the shore first. */
  rows: readonly number[];
  /** Middle of each stone in a row, x. */
  columns: readonly number[];
}

export interface Step { row: number; column: number; right: boolean }

/** He is on a stone when this near its middle. */
const ON = 0.78;
/** A wrong stone counts once he has been on it this long: going slantwise to the right one he may well cross its neighbour. */
const STAY = 0.3;
/** This far beyond the middle of a row he has gone past it, and is taken to have used whichever stone is nearest. */
const PAST = 0.9;

/** Which stone of the next row he has stepped on. One row at a time; no drawing and no sound. */
export class Crossing {
  row = 0;
  private under: number | null = null;
  private stayed = 0;

  constructor(readonly words: readonly WordRow[], private readonly spots: CrossingSpots) {}

  get done(): boolean {
    return this.row >= this.words.length;
  }

  /** The word he must stand on next, or null once he is over. */
  get wanted(): string | null {
    const row = this.words[this.row];
    return row ? row.words[row.answer] : null;
  }

  /** The last right stone, to go back to; null for the shore. */
  get safe(): { x: number; z: number } | null {
    const last = this.words[this.row - 1];
    return last ? { x: this.spots.columns[last.answer], z: this.spots.rows[this.row - 1] } : null;
  }

  step(at: { x: number; z: number }, dt: number): Step | null {
    const row = this.words[this.row];
    if (!row) return null;
    const z = this.spots.rows[this.row];
    const gaps = this.spots.columns.map((x) => Math.abs(at.x - x));
    const column = gaps.indexOf(Math.min(...gaps));
    const right = column === row.answer;
    if (at.z > z - PAST) {
      const on = Math.hypot(gaps[column], at.z - z) <= ON ? column : null;
      this.stayed = on !== null && on === this.under ? this.stayed + dt : 0;
      this.under = on;
      if (on === null || (!right && this.stayed < STAY)) return null;
    }
    this.under = null;
    this.stayed = 0;
    const step = { row: this.row, column, right };
    if (step.right) this.row += 1;
    return step;
  }
}
