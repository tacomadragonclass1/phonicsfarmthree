import type { SoundPlayer, Vec3 } from '../core/contracts';
import type { CutawayShot } from '../camera/Cutaway';
import { Crossing, type CrossingSpots } from './Crossing';
import { wordKey } from './letterRounds';
import { Script } from './Script';
import { openNotebook, type NoteLine, type Notebook } from './Notebook';
import { crossingRows, mark, nextRound, type TripProgress, type WordRow } from './trickyWords';

export interface LakeLines {
  intro: string; story: string; how: string; stones: string; lock: string; free: string;
  /** Over the notebook: opening it, every word right, some to do again; and back to the shore with no lock opened. */
  check: string; all: string; some: string; back: string;
  step: readonly string[]; oops: readonly string[];
}

/** What the lake does, for the drawing side to carry out. */
export interface Stage {
  /** As it was left: this many locks open, and the dragon out or not. */
  restore(locks: number, free: boolean): void;
  /** The scrolls fly out over the lake and come up again as stones with these words on them. */
  raise(rows: readonly WordRow[]): void;
  /** Whether he may walk out on the stones. */
  setOpen(open: boolean): void;
  lower(): void;
  /** Light the row he must choose from; null for none. */
  light(row: number | null): void;
  right(row: number, column: number): void;
  sink(row: number, column: number): void;
  /** Every stone back up, for the walk home. */
  refloat(): void;
  openLock(index: number): void;
  wake(): void;
  release(): void;
}

export interface LakeTripOptions {
  progress: TripProgress;
  sound: SoundPlayer;
  lines: LakeLines;
  stage: Stage;
  camera: { start(shot: CutawayShot, hold: number): void; readonly active: boolean; readonly arrived: boolean };
  shots: { stones: CutawayShot; locks: readonly CutawayShot[]; giant: CutawayShot; dragon: CutawayShot };
  spots: CrossingSpots;
  /** Where he is put back when the first stone was wrong; further from the water than this he is ashore. */
  shore: { x: number; z: number };
  groundY: (x: number, z: number) => number;
  notebook: Notebook;
  /** Give the keepers these words to hold, and have Annette ask for the first. */
  startHunt: (words: readonly string[]) => void;
  /** Something went well: a sound and a cheer. */
  onCheer: () => void;
  /** A check goes in: a smaller sound. */
  onCheck: () => void;
  random?: () => number;
}

type Phase = 'telling' | 'hunting' | 'rising' | 'crossing' | 'hopping' | 'checking' | 'showing' | 'returning' | 'free';
interface Show { shot: CutawayShot; hold: number; onArrive: () => void }

const SINK_SECONDS = 0.45;
const HOP_SECONDS = 0.6;
const HOP_HEIGHT = 1.0;
/** Quiet this long on the stones, and she says the word again. */
const IDLE = 9;

/**
 * The tricky words, round by round: Annette's hunt for the scrolls, the same words called out over the stepping stones,
 * then the notebook, where each word stepped on at once gets its check. Words missed lead the next round.
 * Locks open as the checks add up; with the last word the giant wakes and the dragon is free.
 */
export class LakeTrip {
  phase: Phase = 'telling';
  crossing: Crossing | null = null;
  /** Where he is while the lake puts him back on dry stone; null when he moves himself. */
  hop: Vec3 | null = null;
  private script: Script | null = null;
  private shows: Show[] = [];
  private showing: 'waiting' | 'flying' | 'there' = 'waiting';
  private afterShows: () => void = () => undefined;
  private hopTime = 0;
  private hopFrom: Vec3 = { x: 0, y: 0, z: 0 };
  private idle = 0;
  private round: readonly string[] = [];
  /** Rows he stepped wrong in. */
  private readonly missed = new Set<number>();
  private stepLine = 0;
  private oopsLine = 0;

  constructor(private readonly options: LakeTripOptions) {}

  /** He may not walk while he is being put back or shown something. */
  get holding(): boolean {
    return this.phase === 'hopping' || this.phase === 'checking' || this.options.camera.active;
  }

  begin(): void {
    const { progress, stage, lines, sound, camera, shots } = this.options;
    stage.restore(progress.locks, progress.free);
    if (progress.free) {
      this.phase = 'free';
      stage.setOpen(true);
      return;
    }
    if (progress.told) {
      this.hunt();
      return;
    }
    this.phase = 'telling';
    this.script = new Script(() => this.quiet, [
      { run: () => sound.playSequence([lines.intro]), pause: 0.5 },
      { run: () => { camera.start(shots.giant, 5); sound.playSequence([lines.story]); }, pause: 0.5 },
      { run: () => sound.playSequence([lines.how]), pause: 0.6 },
      { run: () => { progress.told = true; this.hunt(); }, pause: 0 },
    ]);
  }

  /** Every word of the round is in the notebook. */
  huntDone(): void {
    const { progress, stage, lines, sound, camera, shots, spots, random } = this.options;
    this.phase = 'rising';
    const rows = crossingRows(this.round, progress.known, spots.rows.length, spots.columns.length, random);
    this.crossing = new Crossing(rows, spots);
    this.missed.clear();
    this.script = new Script(() => this.quiet, [
      { run: () => { stage.raise(rows); camera.start(shots.stones, 3.4); sound.playSequence([lines.stones]); }, pause: 0.3 },
      { run: () => { this.phase = 'crossing'; stage.setOpen(true); stage.light(0); this.ask(); }, pause: 0 },
    ]);
  }

  /** He pressed the button on the stones: the word again. */
  again(): void {
    if (this.phase === 'crossing' && !this.options.sound.busy) this.ask();
  }

  step(dt: number, at: Vec3): void {
    if (this.phase === 'telling' || this.phase === 'rising' || this.phase === 'checking') this.script?.step(dt);
    else if (this.phase === 'crossing') this.cross(dt, at);
    else if (this.phase === 'hopping') this.stepHop(dt);
    else if (this.phase === 'showing') this.stepShows();
    else if (this.phase === 'returning' && !this.options.sound.busy && at.z > this.options.shore.z) {
      this.options.stage.setOpen(false);
      this.options.stage.lower();
      this.hunt();
    }
  }

  private get quiet(): boolean {
    return !this.options.sound.busy && !this.options.camera.active;
  }

  private hunt(): void {
    this.phase = 'hunting';
    this.crossing = null;
    this.round = nextRound(this.options.progress);
    this.options.startHunt(this.round);
  }

  private ask(...before: string[]): void {
    const { sound, lines } = this.options;
    const wanted = this.crossing?.wanted;
    if (!wanted) return;
    this.idle = 0;
    const lead = before.length > 0 ? [] : [lines.step[this.stepLine++ % lines.step.length]];
    sound.playSequence([...before, ...lead, wordKey(wanted)]);
  }

  private cross(dt: number, at: Vec3): void {
    const { crossing, options: { stage, sound, onCheer, lines } } = this;
    if (!crossing) return;
    const step = crossing.step(at, dt);
    if (step?.right) {
      stage.right(step.row, step.column);
      onCheer();
      if (crossing.done) this.arrive();
      else {
        stage.light(crossing.row);
        this.ask();
      }
    } else if (step) {
      stage.sink(step.row, step.column);
      this.missed.add(step.row);
      this.phase = 'hopping';
      this.hopTime = 0;
      this.hopFrom = { ...at };
      this.hop = { ...at };
      this.ask(lines.oops[this.oopsLine++ % lines.oops.length]);
    } else if (!sound.busy) {
      this.idle += dt;
      if (this.idle > IDLE) this.ask();
    }
  }

  /** Down with the stone a little, then a hop back to where he last stood right. */
  private stepHop(dt: number): void {
    const { shore, groundY } = this.options;
    const to = this.crossing?.safe ?? shore;
    const from = this.hopFrom;
    // One whole step on the spot itself before he moves again, or he would land a little short.
    if (this.hopTime >= SINK_SECONDS + HOP_SECONDS) {
      this.hop = null;
      this.phase = 'crossing';
      return;
    }
    this.hopTime += dt;
    const t = Math.min(1, Math.max(0, (this.hopTime - SINK_SECONDS) / HOP_SECONDS));
    const dip = 0.35 * Math.min(1, this.hopTime / SINK_SECONDS) * (1 - t);
    this.hop = {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (groundY(to.x, to.z) + 0.02 - from.y) * t - dip + HOP_HEIGHT * Math.sin(Math.PI * t),
      z: from.z + (to.z - from.z) * t,
    };
  }

  /** Over the lake: Annette opens the notebook and they look at each word he was called to. */
  private arrive(): void {
    const { progress, stage, sound, lines, notebook, onCheer, onCheck } = this.options;
    stage.light(null);
    stage.refloat();
    const results = (this.crossing?.words ?? []).map(({ words, answer }, row) => ({ word: words[answer], right: !this.missed.has(row) }));
    // Marked at once, so that going home now loses nothing.
    const opened = mark(progress, results);
    const perfect = results.every(({ right }) => right);
    const page = (upTo: number): void => openNotebook(notebook,
      results.map(({ word, right }, i): NoteLine => ({ word, state: i >= upTo ? 'written' : right ? 'right' : 'again' })), progress);
    this.phase = 'checking';
    this.script = new Script(() => this.quiet, [
      { run: () => undefined, pause: 0.7 },
      { run: () => { page(0); sound.playSequence([lines.check]); }, pause: 0.3 },
      ...results.map(({ word, right }, i) => ({ run: () => { page(i + 1); if (right) onCheck(); sound.playSequence([wordKey(word)]); }, pause: 0.35 })),
      { run: () => { if (perfect) onCheer(); sound.playSequence([perfect ? lines.all : lines.some]); }, pause: 1.4 },
      { run: () => notebook.close(), pause: 0.6 },
      { run: () => this.reward(opened), pause: 0 },
    ]);
  }

  /** The locks that are due, and after the last word so much more. */
  private reward(opened: readonly number[]): void {
    const { progress, stage, shots, sound, lines, onCheer } = this.options;
    this.shows = opened.map((lock) => ({ shot: shots.locks[lock], hold: 2.4, onArrive: () => { stage.openLock(lock); onCheer(); } }));
    if (progress.free) {
      this.shows.push(
        { shot: shots.giant, hold: 4, onArrive: () => { stage.wake(); onCheer(); } },
        { shot: shots.dragon, hold: 6.5, onArrive: () => { stage.release(); sound.playSequence([lines.free]); } },
      );
    }
    this.afterShows = () => {
      this.phase = progress.free ? 'free' : 'returning';
      if (!progress.free) sound.playSequence([opened.length > 0 ? lines.lock : lines.back]);
      else onCheer();
    };
    this.showing = 'waiting';
    this.phase = 'showing';
  }

  private stepShows(): void {
    const { camera } = this.options;
    const [show] = this.shows;
    if (!show) this.afterShows();
    else if (this.showing === 'waiting') {
      camera.start(show.shot, show.hold);
      this.showing = 'flying';
    } else if (this.showing === 'flying' && camera.arrived) {
      show.onArrive();
      this.showing = 'there';
    } else if (!camera.active) {
      this.shows.shift();
      this.showing = 'waiting';
    }
  }
}
