import type { NoteLine, Notebook } from '../game/Notebook';
import { make } from './drag';

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.2 9.4 18.4 20 6"/></svg>';
const AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.6-5.4M19.4 3.4v4.4H15"/></svg>';
const MARKS: Record<NoteLine['state'], string> = { empty: '', written: '', right: CHECK, again: AGAIN };

/** Annette's notebook of tricky words: a page of lines, a box beside each, and below them a dot for every word there is. */
export class NotebookView implements Notebook {
  private root: HTMLElement | null = null;
  private rows: { word: HTMLElement; box: HTMLElement; state: NoteLine['state'] | null }[] = [];
  private dots: HTMLElement[] = [];

  constructor(private readonly ui: HTMLElement) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  show(lines: readonly NoteLine[], known: number, all: number): void {
    if (!this.root) this.open(lines, all);
    lines.forEach(({ word, state }, i) => {
      const row = this.rows[i];
      if (row.state === state) return;
      row.state = state;
      row.word.replaceChildren();
      // With its bars, as on the scrolls and the stones: this font's bare I looks like an l.
      if (state !== 'empty') make('span', word === 'I' ? 'has-bars' : '', row.word).textContent = word;
      row.word.className = `note-word is-${state}`;
      row.box.className = `note-box is-${state}`;
      row.box.innerHTML = MARKS[state];
    });
    this.dots.forEach((dot, i) => dot.classList.toggle('is-known', i < known));
  }

  close(): void {
    const { root } = this;
    if (!root) return;
    this.root = null;
    root.classList.remove('is-open');
    this.ui.classList.remove('has-book');
    setTimeout(() => root.remove(), 700);
  }

  private open(lines: readonly NoteLine[], all: number): void {
    const root = make('section', 'word-book is-notebook', this.ui);
    root.setAttribute('aria-label', 'Tricky words notebook');
    const page = make('div', 'book-page', root);
    make('h2', 'book-title', make('div', 'book-head', page)).textContent = 'My Tricky Words';
    const list = make('div', 'note-lines', page);
    this.rows = lines.map(() => {
      const line = make('div', 'note-line', list);
      return { word: make('span', 'note-word', line), box: make('span', 'note-box', line), state: null };
    });
    const row = make('div', 'note-dots', page);
    this.dots = Array.from({ length: all }, () => make('span', 'note-dot', row));
    this.root = root;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.classList.add('is-open');
      if (this.root === root) this.ui.classList.add('has-book');
    }));
  }
}
