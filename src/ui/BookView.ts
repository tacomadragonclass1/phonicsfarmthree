import type { BookItem, PageRecord, PhonicsBook } from '../game/PhonicsBook';
import { vowelOf } from '../game/letterRounds';
import { draggable, make, nearestTo } from './drag';
import { stickerSvg } from './stickers';
import { WordDesk } from './WordDesk';

/** A sticker let go this near its place, in widths of the place, sticks. Generous: there is only one it can go in. */
const STICK = 1.1;

/** The child's book on screen: the page showing, the desk below it when there is something to do, and the buttons round it. */
export class BookView {
  private readonly root: HTMLElement;
  private readonly buttons = new Map<BookItem, HTMLElement>();
  private leaf: HTMLElement | null = null;
  private desk: HTMLElement | null = null;
  private words: WordDesk | null = null;
  private lines: HTMLElement[] = [];
  /** What the sticker page last showed, to draw it again only when that changes. */
  private shown = '';

  constructor(private readonly ui: HTMLElement, private readonly book: PhonicsBook) {
    this.root = make('section', 'word-book', ui);
    this.root.setAttribute('aria-label', 'My book');
    for (const [item, label, press] of [
      ['back', 'Page before', () => book.turn(-1)], ['next', 'Next page', () => book.turn(1)], ['close', 'Close the book', () => book.close()],
    ] as const) {
      const button = make('button', `book-button is-${item}`, this.root);
      button.setAttribute('aria-label', label);
      button.addEventListener('pointerdown', press);
      this.buttons.set(item, button);
    }
    this.lay(0);
    // A frame later, so that it slides in instead of being there.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.root.classList.add('is-open');
      ui.classList.add('has-book');
    }));
  }

  /** Lays out the page the book is at. `by` is the way it was turned: 1 on, -1 back, 0 for neither. */
  lay(by: number): void {
    const { book } = this;
    this.leaf?.remove();
    this.desk?.remove();
    this.desk = null;
    this.words = null;
    this.lines = [];
    this.leaf = make('div', `book-page${by > 0 ? ' is-turned-on' : by < 0 ? ' is-turned-back' : ''}`, this.root);
    const { record } = book;
    if (record) this.layWords(this.leaf, record);
    else this.layStickers(this.leaf);
    if (book.words) {
      this.desk = make('div', 'book-desk', this.root);
      this.words = new WordDesk(this.desk, book.words);
    }
    this.draw();
  }

  draw(): void {
    const { book } = this;
    const { record, items, cursor } = book;
    if (!record && this.stickerState() !== this.shown && this.leaf) this.layStickers(this.leaf);
    this.words?.draw(cursor.startsWith('letter') ? cursor.slice(-1) : null);
    this.lines.forEach((line, i) => {
      const word = record?.made[i] ?? '';
      if (line.textContent === word) return;
      line.textContent = word;
      line.classList.toggle('is-made', word !== '');
    });
    for (const [item, button] of this.buttons) {
      button.classList.toggle('is-shown', items.includes(item));
      button.classList.toggle('is-chosen', item === cursor);
    }
    // Nothing left to do here: the way out is the thing to press.
    this.buttons.get('close')?.classList.toggle('is-ready', !book.words && !book.pending);
  }

  shake(): void {
    this.words?.shake();
  }

  close(): void {
    this.root.classList.remove('is-open');
    this.ui.classList.remove('has-book');
    setTimeout(() => this.root.remove(), 700);
  }

  private layWords(leaf: HTMLElement, page: PageRecord): void {
    leaf.classList.toggle('is-blank', !page.open);
    const vowel = vowelOf(page.round);
    const head = make('div', 'book-head', leaf);
    make('span', 'book-vowel', head).textContent = vowel;
    make('h2', 'book-title', head).textContent = 'My Words';
    if (page.sticker) make('div', 'book-badge', head).innerHTML = stickerSvg(vowel);
    const list = make('div', 'book-lines', leaf);
    for (const _ of page.round.words) {
      const line = make('button', 'book-line', list);
      line.addEventListener('pointerdown', () => { if (line.textContent) this.book.hear(line.textContent); });
      this.lines.push(line);
    }
  }

  private stickerState(): string {
    return this.book.pages.map((page) => `${page.made.length}${page.sticker}`).join();
  }

  private layStickers(leaf: HTMLElement): void {
    const { book } = this;
    const before = this.shown;
    this.shown = this.stickerState();
    leaf.replaceChildren();
    const { pending } = book;
    make('h2', 'book-title', make('div', 'book-head', leaf)).textContent = 'My Stickers';
    const sheet = make('div', 'sticker-sheet', leaf);
    let place: HTMLElement | null = null;
    for (const page of book.pages) {
      const vowel = vowelOf(page.round);
      const cell = make('div', 'sticker-cell', sheet);
      const spot = make('div', 'sticker-spot', cell);
      spot.innerHTML = stickerSvg(vowel);
      spot.classList.toggle('is-stuck', page.sticker);
      spot.classList.toggle('is-wanted', page === pending);
      if (page === pending) place = spot;
      const row = make('div', 'sticker-count', cell);
      make('span', 'book-vowel', row).textContent = vowel;
      for (let i = 0; i < page.round.words.length; i++) make('span', i < page.made.length ? 'sticker-dot is-made' : 'sticker-dot', row);
    }
    this.desk?.remove();
    this.desk = null;
    if (!pending || !place) {
      if (before) leaf.classList.add('is-celebrating');
      return;
    }
    const spot = place;
    this.desk = make('div', 'book-desk', this.root);
    const sticker = make('div', 'sticker-new', make('div', 'sticker-tray', this.desk));
    sticker.innerHTML = stickerSvg(vowelOf(pending.round));
    draggable(sticker, {
      tap: () => book.stick(),
      over: (at) => spot.classList.toggle('is-over', at !== null && nearestTo([spot], at.x, at.y, STICK) === 0),
      drop: (x, y) => { if (nearestTo([spot], x, y, STICK) === 0) book.stick(); },
    });
  }
}
