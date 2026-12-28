import type { WordBook } from '../game/WordBook';
import { isVowel } from '../game/letterRounds';
import { draggable, make, nearestTo } from './drag';

/** A letter let go this near a box, in box widths from its middle, falls into it. */
const CATCH = 0.95;

/** Three boxes and the letters below them. It draws a WordBook and passes on fingers. */
export class WordDesk {
  private readonly boxes: HTMLElement[] = [];
  private readonly ghosts: HTMLElement[] = [];
  private readonly slots: HTMLElement[] = [];
  private readonly tiles = new Map<string, HTMLElement>();

  constructor(desk: HTMLElement, private readonly book: WordBook) {
    const row = make('div', 'book-boxes', desk);
    for (let i = 0; i < 3; i++) {
      const box = make('div', i === 1 ? 'book-box is-vowel' : 'book-box', row);
      this.ghosts.push(make('span', 'book-ghost', box));
      this.boxes.push(box);
    }
    const tray = make('div', 'book-tray', desk);
    for (const letter of book.letters) {
      this.slots.push(make('div', 'book-slot', tray));
      const tile = make('div', isVowel(letter) ? 'book-tile is-vowel' : 'book-tile');
      tile.textContent = letter;
      tile.dataset.letter = letter;
      this.tiles.set(letter, tile);
      this.watch(tile, letter);
    }
  }

  /** `chosen` is the letter under the cursor, if it is on one. */
  draw(chosen: string | null): void {
    const { book } = this;
    book.letters.forEach((letter, i) => {
      const tile = this.tiles.get(letter);
      if (!tile) return;
      const box = book.boxes.indexOf(letter);
      const home = box >= 0 ? this.boxes[box] : this.slots[i];
      if (tile.parentElement !== home) home.appendChild(tile);
      tile.classList.toggle('is-chosen', letter === chosen);
      tile.classList.toggle('is-sounding', box >= 0 && (book.sounding === box || (book.sounding ?? 0) >= 3));
    });
    this.ghosts.forEach((ghost, i) => { ghost.textContent = book.hint[i] ?? ''; });
  }

  /** The letters did not make a word: a small shake of the row, nothing worse. */
  shake(): void {
    const row = this.boxes[0].parentElement;
    row?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 320 });
  }

  private watch(tile: HTMLElement, letter: string): void {
    draggable(tile, {
      tap: () => this.book.tap(letter),
      over: (at) => {
        const over = at ? nearestTo(this.boxes, at.x, at.y, CATCH) : -1;
        this.boxes.forEach((box, i) => box.classList.toggle('is-over', i === over && this.book.fits(letter, i)));
      },
      drop: (x, y) => {
        const box = nearestTo(this.boxes, x, y, CATCH);
        if (box < 0) this.book.takeBack(letter);
        else if (!this.book.place(letter, box)) tile.animate([{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 200 });
      },
    });
  }
}
