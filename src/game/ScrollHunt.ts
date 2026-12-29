import type { Activatable, SoundPlayer, Vec3 } from '../core/contracts';
import type { GuidePoint } from './Guide';
import { wordKey } from './letterRounds';
import { openNotebook, type NoteLine, type Notebook } from './Notebook';
import { Script } from './Script';
import { shuffled, type TripProgress } from './trickyWords';

/** Walking up to Annette: closer than this she says the word again, and not twice until he has been further off. */
const BUMP = 1.25;
const BUMP_AGAIN = 2.2;
const NOTICE = 7;
/** A child who has opened nothing for this long hears the word again. */
const IDLE = 30;
/** Time to read the word himself before it is said. */
const READ = 1.3;
/** This many keepers hold words he knows already, to be read and passed by. */
const DECOYS = 2;

export interface HuntLines {
  ask: readonly string[]; good: readonly string[]; write: string; says: string; keep: readonly string[];
}

/** The keepers and their scrolls, for the drawing side. */
export interface Scrolls {
  /** One word for each keeper, or null for one who holds nothing this time. */
  deal(words: readonly (string | null)[]): void;
  unroll(keeper: number): void;
  roll(keeper: number): void;
  /** The right one: the scroll leaves the keeper's lap for good. */
  give(keeper: number): void;
}

export interface ScrollHuntOptions {
  keepers: readonly Vec3[];
  scrolls: Scrolls;
  notebook: Notebook;
  progress: TripProgress;
  sound: SoundPlayer;
  lines: HuntLines;
  annette: Vec3;
  onRight: () => void;
  onDone: () => void;
  random?: () => number;
}

/**
 * Annette names a tricky word and he looks for the little stone keeper whose scroll says it. Any scroll may be opened:
 * the wrong one is read to him and rolled up again, the right one is written in the notebook.
 */
export class ScrollHunt {
  readonly annette: Activatable;
  /** Those with a scroll to open; the list the game's own reach works from. */
  readonly open: Activatable[] = [];
  yaw = 0;
  /** The keeper whose scroll is open. */
  reading: number | null = null;
  private round: string[] = [];
  private found: string[] = [];
  private words: (string | null)[] = [];
  private asking: string | null = null;
  private script: Script | null = null;
  private bumpReady = false;
  private idle = 0;
  private said = 0;

  constructor(private readonly options: ScrollHuntOptions) {
    this.annette = { id: 'annette', position: { ...options.annette }, activate: () => this.talk() };
  }

  get wanted(): string | null {
    return this.asking;
  }

  /** What each keeper holds. */
  get held(): readonly (string | null)[] {
    return this.words;
  }

  begin(round: readonly string[]): void {
    const { keepers, scrolls, progress, random = Math.random } = this.options;
    this.round = [...round];
    this.found = [];
    const decoys = shuffled(progress.known.filter((word) => !round.includes(word)), random).slice(0, DECOYS);
    const held = [...round, ...decoys].slice(0, keepers.length);
    this.words = shuffled([...held, ...Array<null>(keepers.length - held.length).fill(null)], random);
    scrolls.deal(this.words);
    this.open.splice(0, this.open.length, ...keepers.flatMap((position, i) => (this.words[i] === null ? [] : [{ id: `keeper ${i}`, position, activate: () => this.read(i) }])));
    this.bumpReady = false;
    this.reading = null;
    this.next();
  }

  step(dt: number, at: GuidePoint): void {
    const { position } = this.annette;
    const gap = Math.hypot(at.x - position.x, at.z - position.z);
    this.yaw = gap < NOTICE && gap > 0 ? Math.atan2(at.x - position.x, at.z - position.z) : 0;
    if (this.script) {
      this.script.step(dt);
      return;
    }
    if (this.asking === null) return;
    if (gap > BUMP_AGAIN) this.bumpReady = true;
    else if (gap < BUMP && this.bumpReady) this.talk();
    if (!this.options.sound.busy) this.idle += dt;
    if (this.idle > IDLE) this.ask();
  }

  private next(): void {
    this.asking = this.round.find((word) => !this.found.includes(word)) ?? null;
    if (this.asking === null) this.options.onDone();
    else this.ask();
  }

  private ask(): void {
    if (this.asking === null) return;
    const { sound, lines } = this.options;
    this.idle = 0;
    sound.playSequence([lines.ask[this.said++ % lines.ask.length], wordKey(this.asking)]);
  }

  private talk(): void {
    if (this.script || this.asking === null || this.options.sound.busy) return;
    this.bumpReady = false;
    this.ask();
  }

  private read(keeper: number): void {
    const word = this.words[keeper];
    if (this.script || !word || this.asking === null) return;
    const { scrolls, sound, lines } = this.options;
    this.reading = keeper;
    this.idle = 0;
    // She stops talking: the scroll is what matters now.
    sound.stop();
    scrolls.unroll(keeper);
    const right = word === this.asking;
    this.script = new Script(() => !sound.busy, right ? [
      { run: () => undefined, pause: READ },
      { run: () => { sound.playSequence([wordKey(word), lines.good[this.said % lines.good.length]]); this.options.onRight(); }, pause: 0.25 },
      { run: () => { this.write(null); sound.playSequence([lines.write]); }, pause: 0.1 },
      { run: () => { scrolls.give(keeper); this.take(keeper, word); this.write(word); }, pause: 1.9 },
      { run: () => this.options.notebook.close(), pause: 0.5 },
      { run: () => { this.shut(); this.next(); }, pause: 0 },
    ] : [
      { run: () => undefined, pause: READ },
      { run: () => sound.playSequence([lines.says, wordKey(word)]), pause: 0.7 },
      { run: () => { scrolls.roll(keeper); this.shut(); sound.playSequence([lines.keep[this.said++ % lines.keep.length], wordKey(this.asking ?? word)]); }, pause: 0 },
    ]);
  }

  private take(keeper: number, word: string): void {
    this.found.push(word);
    this.words[keeper] = null;
    const at = this.open.findIndex((one) => one.id === `keeper ${keeper}`);
    if (at >= 0) this.open.splice(at, 1);
  }

  private shut(): void {
    this.script = null;
    this.reading = null;
  }

  /** The page as it stands. `now` is the word going in at this moment, for its line to be last found. */
  private write(now: string | null): void {
    const lines = this.round.map((word): NoteLine => ({ word, state: this.found.includes(word) || word === now ? 'written' : 'empty' }));
    openNotebook(this.options.notebook, lines, this.options.progress);
  }
}
