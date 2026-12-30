import { make } from './drag';

export type BookButton = 'back' | 'next' | 'close';

/** The round buttons at the edges of an open book. */
export function bookButtons(root: HTMLElement, book: { turn(by: number): void; close(): void }): Map<BookButton, HTMLElement> {
  const presses = [
    ['back', 'Page before', () => book.turn(-1)], ['next', 'Next page', () => book.turn(1)], ['close', 'Close the book', () => book.close()],
  ] as const;
  return new Map(presses.map(([item, label, press]) => {
    const button = make('button', `book-button is-${item}`, root);
    button.setAttribute('aria-label', label);
    button.addEventListener('pointerdown', press);
    return [item, button];
  }));
}

/** Shows those there is a use for, and which one the keys stand on. */
export function drawButtons(buttons: ReadonlyMap<BookButton, HTMLElement>, items: readonly string[], cursor: string): void {
  for (const [item, button] of buttons) {
    button.classList.toggle('is-shown', items.includes(item));
    button.classList.toggle('is-chosen', item === cursor);
  }
}
