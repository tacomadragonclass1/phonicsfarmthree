import type { SoundPlayer } from '../core/contracts';
import { vowelOf, wordKey, type LetterRound } from './letterRounds';
import { WordBook, type BookLines } from './WordBook';

/** One vowel's page. `open` once its letters have been found; `sticker` once it is stuck in. */
export interface PageRecord { readonly round: LetterRound; readonly made: string[]; open: boolean; sticker: boolean }

export const freshPages = (rounds: readonly LetterRound[]): PageRecord[] =>
  rounds.map((round) => ({ round, made: [], open: false, sticker: false }));

export const isComplete = (page: PageRecord): boolean => page.made.length === page.round.words.length;

/** Quiet between naming the vowel and saying what to do. */
const BREATH = 0.7;

/** The sticker page is at the front; the vowels follow it from 1. */
export const STICKERS = 0;

export interface PhonicsBookOptions {
  pages: readonly PageRecord[];
  /** The page it falls open at. */
  at: number;
  sound: SoundPlayer;
  lines: BookLines & { vowel: string };
  /** Something on the page changed: draw it again. */
  onChange: () => void;
  /** Another page is showing. `by` is the way it was turned. */
  onTurn: (by: number) => void;
  onMade: () => void;
  onMiss: () => void;
  onStuck: () => void;
  onClose: () => void;
}

/** What keys and pads can stand on: a letter, or one of these. */
export type BookItem = 'back' | 'next' | 'close' | 'sticker' | `letter ${string}`;

/** The child's own book: a page of words for each vowel, and a page for the stickers they earn. No drawing here. */
export class PhonicsBook {
  page: number;
  /** The word making on this page, if there is any left to do. */
  words: WordBook | null = null;
  cursor: BookItem = 'close';
  private closed = false;
  /** Quiet left before she says what to do, or null once she has or he needs no telling. */
  private breath: number | null = null;

  constructor(private readonly options: PhonicsBookOptions) {
    this.page = options.at;
    // Opened to look through it: a second eager press turns the page instead of shutting the book.
    if (options.at === STICKERS) this.cursor = 'next';
    this.lay();
  }

  get pages(): readonly PageRecord[] {
    return this.options.pages;
  }

  /** The vowel page showing, or null at the stickers. */
  get record(): PageRecord | null {
    return this.pages[this.page - 1] ?? null;
  }

  /** The page whose sticker is earned but not stuck in yet, or null. */
  get pending(): PageRecord | null {
    return this.pages.find((page) => isComplete(page) && !page.sticker) ?? null;
  }

  get items(): BookItem[] {
    if (this.pending) return this.page === STICKERS ? ['sticker'] : [];
    const letters = this.words?.letters.map((letter): BookItem => `letter ${letter}`) ?? [];
    return [...(this.page > 0 ? ['back' as const] : []), ...letters, ...(this.page < this.pages.length ? ['next' as const] : []), 'close'];
  }

  /** The letters are found: she names the vowel this page is built around, then says what to do. */
  begin(): void {
    const { record, options } = this;
    if (!this.words || !record) return;
    options.sound.playSequence([options.lines.vowel, vowelOf(record.round)]);
    this.breath = BREATH;
  }

  turn(by: number): void {
    const to = this.page + by;
    if (this.closed || this.pending || to < 0 || to > this.pages.length) return;
    // A word still being read out is written down first; if it was the last, the book turns by itself.
    this.options.sound.stop();
    if (this.pending) return;
    this.show(to, by);
    const { record } = this;
    if (record?.open) this.options.sound.playSequence([vowelOf(record.round)]);
  }

  /** Not while a sticker is waiting: it must not be lost. */
  close(): void {
    if (this.closed || this.pending) return;
    this.options.sound.stop();
    if (this.pending) return;
    this.closed = true;
    this.words?.dispose();
    this.options.onClose();
  }

  stick(): void {
    const { pending } = this;
    if (!pending || this.page !== STICKERS) return;
    pending.sticker = true;
    this.cursor = 'close';
    this.options.onStuck();
    this.options.onChange();
  }

  /** Hear a word on the page again. */
  hear(word: string): void {
    if (this.words) this.words.hear(word);
    else if (this.record?.made.includes(word)) this.options.sound.playSequence([wordKey(word)]);
  }

  moveCursor(by: number): void {
    const { items } = this;
    if (items.length === 0) return;
    const at = items.indexOf(this.cursor);
    this.cursor = items[(at + by + items.length) % items.length];
    this.options.onChange();
  }

  press(): void {
    const { cursor } = this;
    if (!this.items.includes(cursor)) return;
    if (cursor === 'back') this.turn(-1);
    else if (cursor === 'next') this.turn(1);
    else if (cursor === 'close') this.close();
    else if (cursor === 'sticker') this.stick();
    else this.words?.tap(cursor.slice(-1));
  }

  step(dt: number): void {
    this.explain(dt);
    this.words?.step(dt);
  }

  private explain(dt: number): void {
    if (this.breath === null) return;
    // Already moving letters: he knows what to do.
    if (this.words?.boxes.some((box) => box !== null)) this.breath = null;
    else if (!this.options.sound.busy) {
      this.breath -= dt;
      if (this.breath > 0) return;
      this.breath = null;
      this.options.sound.playSequence([this.options.lines.intro]);
    }
  }

  private show(page: number, by: number): void {
    this.breath = null;
    this.words?.dispose();
    this.words = null;
    this.page = page;
    this.lay();
    this.options.onTurn(by);
  }

  /** Sets out the letters if this page still has words to find, and stands the cursor on something here. */
  private lay(): void {
    const { record, options } = this;
    if (record?.open && !isComplete(record)) {
      this.words = new WordBook({
        round: record.round,
        made: record.made,
        sound: options.sound,
        lines: options.lines,
        onChange: options.onChange,
        onMade: options.onMade,
        onMiss: options.onMiss,
        onDone: () => this.show(STICKERS, -1),
      });
    }
    const { items } = this;
    if (items.includes(this.cursor) && this.cursor !== 'close') return;
    this.cursor = items.find((item) => item.startsWith('letter') || item === 'sticker') ?? 'close';
  }
}
