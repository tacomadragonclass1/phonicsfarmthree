import type { WordBook } from '../game/WordBook';
import { isVowel } from '../game/letterRounds';

/** Pixels a finger may slip and still mean a tap. */
const TAP_SLOP = 9;
/** A letter let go this near a box, in box widths from its middle, falls into it. */
const CATCH = 0.95;

const make = (tag: string, className: string, parent?: HTMLElement): HTMLElement => {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
};

/** Annette's book on screen: words found above, three boxes and the letters below. It draws the WordBook and passes on fingers. */
export class WordBookView {
  private readonly root: HTMLElement;
  private readonly lines: HTMLElement[] = [];
  private readonly boxes: HTMLElement[] = [];
  private readonly ghosts: HTMLElement[] = [];
  private readonly slots: HTMLElement[] = [];
  private readonly tiles = new Map<string, HTMLElement>();
  private readonly onward: HTMLElement;
  private dragging: { letter: string; x: number; y: number; moved: boolean } | null = null;

  constructor(private readonly ui: HTMLElement, private readonly book: WordBook) {
    this.root = make('section', 'word-book', ui);
    this.root.setAttribute('aria-label', 'Word book');
    const page = make('div', 'book-page', this.root);
    make('div', 'book-ribbon', page);
    make('h2', 'book-title', page).textContent = 'My Words';
    const list = make('div', 'book-lines', page);
    for (let i = 0; i < book.total; i++) {
      const line = make('button', 'book-line', list);
      line.addEventListener('pointerdown', () => { if (line.textContent) book.hear(line.textContent); });
      this.lines.push(line);
    }
    const desk = make('div', 'book-desk', this.root);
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
    this.onward = make('button', 'book-onward', this.root);
    this.onward.setAttribute('aria-label', 'Go on');
    this.onward.addEventListener('pointerdown', () => book.leave());
    this.draw();
    // A frame later, so that it slides in instead of being there.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.root.classList.add('is-open');
      ui.classList.add('has-book');
    }));
  }

  draw(): void {
    const { book } = this;
    book.letters.forEach((letter, i) => {
      const tile = this.tiles.get(letter);
      if (!tile) return;
      const box = book.boxes.indexOf(letter);
      const home = box >= 0 ? this.boxes[box] : this.slots[i];
      if (tile.parentElement !== home) home.appendChild(tile);
      tile.classList.toggle('is-chosen', book.cursor === i);
      tile.classList.toggle('is-sounding', box >= 0 && (book.sounding === box || (book.sounding ?? 0) >= 3));
    });
    this.lines.forEach((line, i) => {
      const word = book.made[i] ?? '';
      if (line.textContent === word) return;
      line.textContent = word;
      line.classList.toggle('is-made', word !== '');
    });
    this.ghosts.forEach((ghost, i) => { ghost.textContent = book.hint[i] ?? ''; });
    this.onward.classList.toggle('is-shown', book.canLeave);
  }

  /** The letters did not make a word: a small shake of the row, nothing worse. */
  shake(): void {
    const row = this.boxes[0].parentElement;
    row?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 320 });
  }

  close(): void {
    this.root.classList.remove('is-open');
    this.ui.classList.remove('has-book');
    setTimeout(() => this.root.remove(), 700);
  }

  private watch(tile: HTMLElement, letter: string): void {
    tile.addEventListener('pointerdown', (event) => {
      if (this.dragging) return;
      event.preventDefault();
      tile.setPointerCapture(event.pointerId);
      this.dragging = { letter, x: event.clientX, y: event.clientY, moved: false };
    });
    tile.addEventListener('pointermove', (event) => {
      const drag = this.dragging;
      if (!drag || drag.letter !== letter) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) > TAP_SLOP) drag.moved = true;
      if (!drag.moved) return;
      tile.classList.add('is-dragged');
      tile.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
      const over = this.boxNear(event.clientX, event.clientY);
      this.boxes.forEach((box, i) => box.classList.toggle('is-over', i === over && this.book.fits(letter, i)));
    });
    const drop = (event: PointerEvent, cancelled: boolean): void => {
      const drag = this.dragging;
      if (!drag || drag.letter !== letter) return;
      this.dragging = null;
      tile.classList.remove('is-dragged');
      tile.style.transform = '';
      for (const box of this.boxes) box.classList.remove('is-over');
      if (cancelled) return;
      if (!drag.moved) this.book.tap(letter);
      else {
        const box = this.boxNear(event.clientX, event.clientY);
        if (box < 0) this.book.takeBack(letter);
        else if (!this.book.place(letter, box)) tile.animate([{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 200 });
      }
      this.draw();
    };
    tile.addEventListener('pointerup', (event) => drop(event, false));
    tile.addEventListener('pointercancel', (event) => drop(event, true));
  }

  private boxNear(x: number, y: number): number {
    let best = -1, nearest = CATCH;
    this.boxes.forEach((box, i) => {
      const r = box.getBoundingClientRect();
      const d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) / r.width;
      if (d < nearest) {
        nearest = d;
        best = i;
      }
    });
    return best;
  }
}
