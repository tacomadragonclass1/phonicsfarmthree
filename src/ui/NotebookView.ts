import type { NoteLine, Notebook } from '../game/Notebook';
import { trickyWords } from '../game/trickyWords';
import type { WordList } from '../game/WordList';
import { bookButtons, drawButtons, type BookButton } from './bookButtons';
import { make } from './drag';
import { writeOut } from './pencil';

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.2 9.4 18.4 20 6"/></svg>';
const MARKS: Record<NoteLine['state'], string> = { empty: '', written: '', right: CHECK };

/**
 * The notebook of tricky words from the community board: a page of lines, a box beside each, and below them a dot for every word there is.
 * Annette writes in it with `show`; with `browse` it is his to leaf through.
 */
export class NotebookView implements Notebook {
  private root: HTMLElement | null = null;
  private page: HTMLElement | null = null;
  private rows: { line: HTMLElement; word: HTMLElement; box: HTMLElement; state: NoteLine['state'] | null }[] = [];
  private dots: HTMLElement[] = [];
  private list: WordList | null = null;
  private buttons: ReadonlyMap<BookButton, HTMLElement> = new Map();

  constructor(private readonly ui: HTMLElement) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  show(lines: readonly NoteLine[], known: number, all: number): void {
    if (!this.root) this.lay(this.open(), lines.length, all, 0);
    this.fill(lines, known);
  }

  /** Opens at the page the list is at, with buttons to turn it and shut it. */
  browse(list: WordList): void {
    const root = this.open();
    root.classList.add('is-browsed');
    this.list = list;
    this.buttons = bookButtons(root, list);
    this.turned(0);
  }

  /** The list went to another page. `by` is the way it was turned, 0 for neither. */
  turned(by: number): void {
    const { root, list } = this;
    if (!root || !list) return;
    this.lay(root, list.lines.length, trickyWords.length, by);
    this.rows.forEach(({ line }, i) => line.addEventListener('pointerdown', () => list.hear(i)));
    this.fill(list.lines, list.known);
    this.point();
  }

  /** Shows where the keys stand. */
  point(): void {
    const { list } = this;
    if (!list) return;
    drawButtons(this.buttons, list.items, list.cursor);
    this.rows.forEach(({ line }, i) => line.classList.toggle('is-chosen', list.cursor === `word ${i}`));
  }

  close(): void {
    const { root } = this;
    if (!root) return;
    this.root = null;
    this.page = null;
    this.list = null;
    root.classList.remove('is-open');
    this.ui.classList.remove('has-book');
    setTimeout(() => root.remove(), 700);
  }

  private fill(lines: readonly NoteLine[], known: number): void {
    lines.forEach(({ word, state }, i) => {
      const row = this.rows[i];
      if (row.state === state) return;
      const isNew = row.state === 'empty' && state === 'written';
      row.state = state;
      row.word.replaceChildren();
      // With its bars, as on the scrolls and the stones: this font's bare I looks like an l.
      if (state !== 'empty') make('span', word === 'I' ? 'has-bars' : '', row.word).textContent = word;
      row.word.className = `note-word is-${state}`;
      if (isNew) writeOut(row.word, row.word.children[0] as HTMLElement);
      row.box.className = `note-box is-${state}`;
      row.box.innerHTML = MARKS[state];
    });
    this.dots.forEach((dot, i) => dot.classList.toggle('is-known', i < known));
  }

  private lay(root: HTMLElement, lines: number, all: number, by: number): void {
    this.page?.remove();
    const page = make('div', `book-page${by > 0 ? ' is-turned-on' : by < 0 ? ' is-turned-back' : ''}`, root);
    this.page = page;
    make('h2', 'book-title', make('div', 'book-head', page)).textContent = 'My Tricky Words';
    const list = make('div', 'note-lines', page);
    this.rows = Array.from({ length: lines }, () => {
      const line = make('div', 'note-line', list);
      return { line, word: make('span', 'note-word', line), box: make('span', 'note-box', line), state: null };
    });
    const row = make('div', 'note-dots', page);
    this.dots = Array.from({ length: all }, () => make('span', 'note-dot', row));
  }

  private open(): HTMLElement {
    const root = make('section', 'word-book is-notebook', this.ui);
    root.setAttribute('aria-label', 'Tricky words notebook');
    this.root = root;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      // It may be shut again already.
      if (this.root !== root) return;
      root.classList.add('is-open');
      this.ui.classList.add('has-book');
    }));
    return root;
  }
}
