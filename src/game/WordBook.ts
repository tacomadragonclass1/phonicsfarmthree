import type { SoundPlayer, Unsubscribe } from '../core/contracts';
import { isVowel, wordKey, type LetterRound } from './letterRounds';

/** Seconds without a move before she offers help, and sooner once he has missed twice. */
const IDLE_HELP = 22;
const STUCK_HELP = 7;
const MISSES_STUCK = 2;
/** Words after which he may go on without the rest. */
const ENOUGH = 2;
const BOXES = 3;

export interface BookLines {
  intro: string;
  yes: readonly string[];
  no: readonly string[];
  again: string;
  hint: string;
  done: string;
}

export interface WordBookOptions {
  round: LetterRound;
  sound: SoundPlayer;
  lines: BookLines;
  /** Something on the page changed: draw it again. */
  onChange: () => void;
  /** A new word has just been written on the page. */
  onMade?: (word: string) => void;
  onMiss?: () => void;
  /** Every word is found, or he chose to go on. */
  onDone: () => void;
  random?: () => number;
}

/** What the three letters turned out to be, waiting for the sounds to catch up. */
interface Reading { word: string; kind: 'made' | 'again' | 'no'; commitKey: string; heard: number }

/**
 * The page where letters become words: three boxes, consonant vowel consonant.
 * When the third is filled each letter sounds in turn, then the word. No drawing here.
 */
export class WordBook {
  /** Which letter is in each box. */
  readonly boxes: (string | null)[] = [null, null, null];
  readonly made: string[] = [];
  /** The letter the keys or the pad would move. */
  cursor = 0;
  /** First letters of a word not yet found, shown faintly in the boxes. */
  hint = '';
  private reading: Reading | null = null;
  private idle = 0;
  private misses = 0;
  private lastLine: string | null = null;
  private closed = false;
  private readonly off: Unsubscribe[];

  constructor(private readonly options: WordBookOptions) {
    const { sound } = options;
    this.off = [
      sound.on('letterStarted', (key) => this.onStarted(key)),
      sound.on('sequenceFinished', () => this.settle()),
      sound.on('sequenceCancelled', () => this.settle()),
    ];
  }

  get letters(): readonly string[] {
    return this.options.round.letters;
  }

  get total(): number {
    return this.options.round.words.length;
  }

  /** The box being sounded, or 3 while the whole word is; null when quiet. */
  get sounding(): number | null {
    return this.reading && this.reading.heard > 0 ? this.reading.heard - 1 : null;
  }

  get canLeave(): boolean {
    return this.made.length >= ENOUGH && !this.reading;
  }

  open(): void {
    this.options.sound.playSequence([this.options.lines.intro]);
  }

  /** Whether this letter belongs in that box: the middle one is for the vowel. */
  fits(letter: string, box: number): boolean {
    return box >= 0 && box < BOXES && isVowel(letter) === (box === 1);
  }

  /** Puts a letter in a box; one already there goes back. False if it does not belong. */
  place(letter: string, box: number): boolean {
    if (this.reading || this.closed || !this.letters.includes(letter) || !this.fits(letter, box)) return false;
    const from = this.boxes.indexOf(letter);
    if (from === box) return true;
    if (from >= 0) this.boxes[from] = this.boxes[box];
    this.boxes[box] = letter;
    this.idle = 0;
    this.cursor = this.letters.indexOf(letter);
    if (this.boxes.every((b) => b !== null)) this.read();
    else this.options.sound.playSequence([letter]);
    this.options.onChange();
    return true;
  }

  takeBack(letter: string): void {
    const box = this.boxes.indexOf(letter);
    if (box < 0 || this.reading || this.closed) return;
    this.boxes[box] = null;
    this.idle = 0;
    this.options.onChange();
  }

  /** A tap, or the button on the letter under the cursor: into the first box it fits, or back out. */
  tap(letter: string): void {
    if (this.boxes.includes(letter)) {
      this.takeBack(letter);
      return;
    }
    const fitting = [0, 1, 2].filter((box) => this.fits(letter, box));
    const free = fitting.find((box) => this.boxes[box] === null);
    this.place(letter, free ?? fitting[fitting.length - 1]);
  }

  moveCursor(by: number): void {
    const n = this.letters.length;
    this.cursor = (this.cursor + by + n) % n;
    this.idle = 0;
    this.options.onChange();
  }

  press(): void {
    this.tap(this.letters[this.cursor]);
  }

  /** Hear a word on the page again. */
  hear(word: string): void {
    if (!this.reading && !this.closed && this.made.includes(word)) this.options.sound.playSequence([wordKey(word)]);
  }

  /** He has had enough: on to the gate. */
  leave(): void {
    if (this.canLeave) this.close();
  }

  step(dt: number): void {
    if (this.closed || this.reading || this.options.sound.busy) return;
    this.idle += dt;
    if (this.idle < (this.misses >= MISSES_STUCK ? STUCK_HELP : IDLE_HELP)) return;
    const word = this.options.round.words.find((w) => !this.made.includes(w));
    if (!word) return;
    this.idle = 0;
    this.misses = 0;
    this.hint = word.slice(0, Math.min(BOXES, this.hint.length + 1));
    this.options.sound.playSequence([this.options.lines.hint]);
    this.options.onChange();
  }

  dispose(): void {
    this.closed = true;
    for (const off of this.off) off();
  }

  private read(): void {
    const { round, sound, lines } = this.options;
    const word = this.boxes.join('');
    const isWord = round.words.includes(word);
    const kind = !isWord ? 'no' : this.made.includes(word) ? 'again' : 'made';
    const last = kind === 'made' && this.made.length + 1 === this.total;
    const commitKey = kind === 'no' ? this.pick(lines.no) : kind === 'again' ? lines.again : last ? lines.done : this.pick(lines.yes);
    // Quiet first: what this cancels must not be taken for the end of the new reading.
    sound.stop();
    this.reading = { word, kind, commitKey, heard: 0 };
    sound.playSequence([...word, ...(isWord ? [wordKey(word)] : []), commitKey]);
  }

  private onStarted(key: string): void {
    const { reading } = this;
    if (!reading) return;
    if (key === reading.commitKey) this.commit(reading);
    else {
      reading.heard += 1;
      this.options.onChange();
    }
  }

  /** The sounds have ended, or were cut off before the page was brought up to date. */
  private settle(): void {
    if (this.reading) this.commit(this.reading);
    if (!this.closed && this.made.length === this.total) this.close();
  }

  private commit(reading: Reading): void {
    this.reading = null;
    this.idle = 0;
    this.boxes.fill(null);
    if (reading.kind === 'made') {
      this.made.push(reading.word);
      this.hint = '';
      this.misses = 0;
      this.options.onMade?.(reading.word);
    } else if (reading.kind === 'no') {
      this.misses += 1;
      this.options.onMiss?.();
    }
    this.options.onChange();
  }

  private close(): void {
    this.dispose();
    this.options.onDone();
  }

  /** One take of a line, never the same twice running. */
  private pick(takes: readonly string[]): string {
    const fresh = takes.length > 1 ? takes.filter((take) => take !== this.lastLine) : takes;
    this.lastLine = fresh[Math.floor((this.options.random ?? Math.random)() * fresh.length)];
    return this.lastLine;
  }
}
