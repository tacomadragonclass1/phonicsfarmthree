import type { Activatable, SoundPlayer, Vec3 } from '../core/contracts';
import type { GuidePoint } from './Guide';
import { wordKey } from './letterRounds';
import { openNotebook, type NoteLine, type Notebook } from './Notebook';
import { Script } from './Script';
import { shuffled, type TripProgress } from './trickyWords';

/** Walking up to Annette: closer than this she says the word again, and not twice until he has been further off. */
const BUMP = 1.25;
const BUMP_AGAIN = 2.2;
/** With the scroll under his arm he need not come quite so close. */
const DELIVER = 1.6;
const NOTICE = 7;
/** A child who has read nothing for this long hears the word again. */
const IDLE = 30;
/** A breath before a scroll is read to him. */
const BREATH = 0.25;
/** Long enough to see her write the word and to read it on the page. */
const WRITTEN = 1.9;
/** This many keepers hold words he knows already, to be read and passed by. */
const DECOYS = 2;

export interface HuntLines {
  ask: readonly string[]; bring: string; yes: readonly string[]; write: string; says: string; keep: readonly string[];
}

/** The keepers and the scrolls they hold open, for the drawing side. */
export interface Scrolls {
  /** One word for each keeper, or null for one who holds nothing this time. */
  deal(words: readonly (string | null)[]): void;
  /** He is reading this one. */
  nod(keeper: number): void;
  /** The right one: it rolls up and goes under his arm. */
  take(keeper: number): void;
  /** From under his arm to Annette. */
  handOver(): void;
}

/** Annette going to the community board, where the notebook is, and back to her place. */
export interface BoardWalk {
  toBoard(): void;
  goHome(): void;
  readonly walking: boolean;
}

export interface ScrollHuntOptions {
  keepers: readonly Vec3[];
  scrolls: Scrolls;
  notebook: Notebook;
  progress: TripProgress;
  sound: SoundPlayer;
  lines: HuntLines;
  /** Where she is, moved by her walks. */
  annette: Vec3;
  /** Her walks to the notebook on the community board and back. */
  walk: BoardWalk;
  onRight: () => void;
  onDone: () => void;
  random?: () => number;
}

/**
 * Annette names a tricky word and he looks for the little stone keeper whose scroll says it. A wrong one is read to him
 * and stays where it is; the right one he carries to Annette, who takes it to the notebook on the community board.
 */
export class ScrollHunt {
  readonly annette: Activatable;
  /** Those with a scroll he may try; the list the game's own reach works from. */
  readonly open: Activatable[] = [];
  yaw = 0;
  /** The keeper whose scroll is being read. */
  reading: number | null = null;
  /** The word under his arm. */
  carrying: string | null = null;
  /** Annette has the scroll and is writing. */
  giving = false;
  private round: string[] = [];
  private found: string[] = [];
  private words: (string | null)[] = [];
  private asking: string | null = null;
  private script: Script | null = null;
  private bumpReady = false;
  private idle = 0;
  private said = 0;

  constructor(private readonly options: ScrollHuntOptions) {
    this.annette = { id: 'annette', position: options.annette, activate: () => this.talk() };
  }

  get wanted(): string | null {
    return this.asking;
  }

  /** Words of this round in the notebook already. */
  get written(): readonly string[] {
    return this.found;
  }

  /** What each keeper holds. */
  get held(): readonly (string | null)[] {
    return this.words;
  }

  /** He stands still while a scroll is read or written down. */
  get holding(): boolean {
    return this.reading !== null || this.giving;
  }

  /** The scrolls of the round in the keepers' hands, to be seen before Annette asks for the first. */
  setOut(round: readonly string[]): void {
    const { keepers, scrolls, progress, random = Math.random } = this.options;
    this.round = [...round];
    this.found = [];
    const decoys = shuffled(progress.known.filter((word) => !round.includes(word)), random).slice(0, DECOYS);
    const held = [...round, ...decoys].slice(0, keepers.length);
    this.words = shuffled([...held, ...Array<null>(keepers.length - held.length).fill(null)], random);
    scrolls.deal(this.words);
  }

  begin(round: readonly string[]): void {
    const ready = this.found.length === 0 && this.round.length > 0 && this.round.join() === round.join();
    if (!ready) this.setOut(round);
    this.bumpReady = false;
    this.reading = null;
    this.carrying = null;
    this.giving = false;
    this.offer();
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
    if (this.carrying !== null) {
      if (gap < DELIVER) this.deliver();
    } else if (gap > BUMP_AGAIN) this.bumpReady = true;
    else if (gap < BUMP && this.bumpReady) this.talk();
    if (!this.options.sound.busy) this.idle += dt;
    if (this.idle > IDLE) this.ask();
  }

  /** While he carries one scroll the others are only to look at. */
  private offer(): void {
    const free = this.carrying === null;
    this.open.splice(0, this.open.length, ...this.options.keepers.flatMap((position, i) => (free && this.words[i] !== null ? [{ id: `keeper ${i}`, position, activate: () => this.read(i) }] : [])));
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
    if (this.carrying !== null) sound.playSequence([lines.bring]);
    else sound.playSequence([lines.ask[this.said++ % lines.ask.length], wordKey(this.asking)]);
  }

  private talk(): void {
    if (this.script || this.asking === null) return;
    if (this.carrying !== null) this.deliver();
    else if (!this.options.sound.busy) {
      this.bumpReady = false;
      this.ask();
    }
  }

  private read(keeper: number): void {
    const word = this.words[keeper];
    if (this.script || !word || this.asking === null) return;
    const { scrolls, sound, lines, onRight } = this.options;
    this.reading = keeper;
    this.idle = 0;
    // She stops talking: the scroll is what matters now.
    sound.stop();
    scrolls.nod(keeper);
    this.script = new Script(() => !sound.busy, word === this.asking ? [
      { run: () => undefined, pause: BREATH },
      { run: () => sound.playSequence([wordKey(word)]), pause: 0.15 },
      { run: () => {
        this.words[keeper] = null;
        this.carrying = word;
        this.offer();
        scrolls.take(keeper);
        onRight();
        this.shut();
        sound.playSequence([lines.bring]);
      }, pause: 0 },
    ] : [
      { run: () => undefined, pause: BREATH },
      { run: () => sound.playSequence([lines.says, wordKey(word)]), pause: 0.5 },
      { run: () => { this.shut(); sound.playSequence([lines.keep[this.said++ % lines.keep.length], wordKey(this.asking ?? word)]); }, pause: 0 },
    ]);
  }

  /** Annette takes the scroll to the community board, opens the notebook there and puts the word in. */
  private deliver(): void {
    const word = this.carrying;
    if (word === null) return;
    const { scrolls, sound, lines, notebook, walk, onRight } = this.options;
    this.giving = true;
    this.idle = 0;
    sound.stop();
    this.script = new Script(() => !sound.busy && !walk.walking, [
      { run: () => { this.carrying = null; scrolls.handOver(); walk.toBoard(); onRight(); sound.playSequence([lines.yes[this.found.length % lines.yes.length]]); }, pause: 0.2 },
      { run: () => { this.write(); sound.playSequence([lines.write]); }, pause: 0.1 },
      { run: () => { this.found.push(word); this.write(); sound.playSequence([wordKey(word)]); }, pause: WRITTEN },
      { run: () => notebook.close(), pause: 0.5 },
      { run: () => { walk.goHome(); this.shut(); this.offer(); this.bumpReady = false; this.next(); }, pause: 0 },
    ]);
  }

  private shut(): void {
    this.script = null;
    this.reading = null;
    this.giving = false;
  }

  /** The page as it stands. */
  private write(): void {
    const lines = this.round.map((word): NoteLine => ({ word, state: this.found.includes(word) ? 'written' : 'empty' }));
    openNotebook(this.options.notebook, lines, this.options.progress);
  }
}
