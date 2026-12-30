import type { SoundPlayer } from '../core/contracts';
import { wordKey } from './letterRounds';
import type { NoteLine } from './Notebook';
import { ROUND, trickyWords, type TripProgress } from './trickyWords';

export type ListItem = 'back' | 'next' | 'close' | `word ${number}`;

export interface WordListOptions {
  progress: TripProgress;
  /** Words Annette has written down this round, not stepped on over the stones yet. */
  written: readonly string[];
  sound: SoundPlayer;
  onChange: () => void;
  /** Another page is showing. `by` is the way it was turned. */
  onTurn: (by: number) => void;
  onClose: () => void;
}

/** The notebook on the community board when he opens it by himself: a page for each round of words, to look at and to hear. No drawing here. */
export class WordList {
  readonly count = Math.ceil(trickyWords.length / ROUND);
  page: number;
  /** Turning on first: a second eager press must not shut the book again. */
  cursor: ListItem = 'next';
  private closed = false;

  constructor(private readonly options: WordListOptions) {
    // Words are learned in order, so this is the page being worked on.
    this.page = Math.min(this.count - 1, Math.floor(options.progress.known.length / ROUND));
    this.stand();
  }

  get lines(): NoteLine[] {
    const { progress: { known }, written } = this.options;
    return trickyWords.slice(this.page * ROUND, (this.page + 1) * ROUND)
      .map((word): NoteLine => ({ word, state: known.includes(word) ? 'right' : written.includes(word) ? 'written' : 'empty' }));
  }

  get known(): number {
    return this.options.progress.known.length;
  }

  get items(): ListItem[] {
    const words = this.lines.flatMap(({ state }, i): ListItem[] => (state === 'empty' ? [] : [`word ${i}`]));
    return [...(this.page > 0 ? ['back' as const] : []), ...words, ...(this.page < this.count - 1 ? ['next' as const] : []), 'close'];
  }

  turn(by: number): void {
    const to = this.page + by;
    if (this.closed || to < 0 || to >= this.count) return;
    this.options.sound.stop();
    this.page = to;
    this.stand();
    this.options.onTurn(by);
  }

  /** A word not found yet stays a secret. */
  hear(line: number): void {
    const at = this.lines[line];
    if (!this.closed && at && at.state !== 'empty') this.options.sound.playSequence([wordKey(at.word)]);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.options.sound.stop();
    this.options.onClose();
  }

  moveCursor(by: number): void {
    const { items } = this;
    this.cursor = items[(items.indexOf(this.cursor) + by + items.length) % items.length];
    this.options.onChange();
  }

  press(): void {
    const { cursor } = this;
    if (cursor === 'back') this.turn(-1);
    else if (cursor === 'next') this.turn(1);
    else if (cursor === 'close') this.close();
    else this.hear(Number(cursor.slice(5)));
  }

  private stand(): void {
    if (!this.items.includes(this.cursor)) this.cursor = this.items[0];
  }
}
