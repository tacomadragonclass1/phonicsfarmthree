import { describe, expect, it } from 'vitest';
import { PhonemeSequencer, type ClipBackend } from '../src/audio/PhonemeSequencer';
import { LETTER_ROUNDS } from '../src/game/letterRounds';
import { freshPages, isComplete, PhonicsBook, STICKERS } from '../src/game/PhonicsBook';
import { Script } from '../src/game/Script';

const lines = { vowel: 'vowel', intro: 'intro', yes: ['yes'], no: ['no'], again: 'again', hint: 'hint', done: 'sticker' };

function open(at = 1, pages = freshPages(LETTER_ROUNDS), opened = 1) {
  pages.slice(0, opened).forEach((page) => { page.open = true; });
  const played: string[] = [];
  let ended: (() => void) | null = null;
  const backend: ClipBackend = { has: () => true, play: (key, onEnded) => { played.push(key); ended = onEnded; return { stop: () => { ended = null; } }; } };
  const sound = new PhonemeSequencer(backend);
  let closed = 0;
  const turns: number[] = [];
  const nothing = (): void => undefined;
  const book = new PhonicsBook({
    pages, at, sound, lines, onChange: nothing, onMade: nothing, onMiss: nothing, onStuck: nothing,
    onTurn: (by) => { turns.push(by); }, onClose: () => { closed += 1; },
  });
  const quiet = (): void => { while (sound.busy) { const end = ended; ended = null; end?.(); } };
  const spell = (word: string): void => { [...word].forEach((letter, box) => book.words?.place(letter, box)); };
  const finish = (): void => { for (const word of book.record?.round.words ?? []) { spell(word); quiet(); } };
  return { book, pages, played, turns, quiet, spell, finish, closed: () => closed };
}

describe('PhonicsBook', () => {
  it('turns to the stickers when a page is full, and will not shut until the sticker is in', () => {
    const b = open();
    b.finish();
    expect(b.played.at(-1)).toBe('sticker');
    expect(b.book.page).toBe(STICKERS);
    expect(b.book.pending).toBe(b.pages[0]);
    expect(b.book.items).toEqual(['sticker']);
    b.book.close();
    b.book.turn(1);
    expect(b.closed()).toBe(0);
    expect(b.book.page).toBe(STICKERS);
    b.book.press();
    expect(b.pages[0].sticker).toBe(true);
    b.book.close();
    b.book.close();
    expect(b.closed()).toBe(1);
  });

  it('names the vowel as the page opens, takes a breath, then says what to do', () => {
    const b = open(2, undefined, 2);
    b.book.begin();
    b.quiet();
    expect(b.played).toEqual(['vowel', 'i']);
    b.book.step(0.3);
    expect(b.played).toHaveLength(2);
    b.book.step(0.5);
    expect(b.played).toEqual(['vowel', 'i', 'intro']);
    b.quiet();
    b.book.step(1);
    expect(b.played).toHaveLength(3);
  });

  it('does not explain to a child who has already begun, or turned the page', () => {
    const begun = open();
    begun.book.begin();
    begun.book.words?.place('m', 0);
    begun.quiet();
    begun.book.step(1);
    expect(begun.played).not.toContain('intro');
    const turned = open();
    turned.book.begin();
    turned.book.turn(1);
    turned.book.step(1);
    expect(turned.played).not.toContain('intro');
  });

  it('may be shut with words missing, and keeps those found for next time', () => {
    const b = open();
    b.spell('map');
    b.quiet();
    b.book.close();
    expect(b.closed()).toBe(1);
    expect(isComplete(b.pages[0])).toBe(false);

    const later = open(STICKERS, b.pages, 2);
    later.book.turn(1);
    expect(later.book.words?.made).toEqual(['map']);
    for (const word of ['mat', 'tap', 'pat']) { later.spell(word); later.quiet(); }
    expect(later.book.pending).toBe(b.pages[0]);
  });

  it('writes down a word still being read when he shuts the book, and gives the sticker if it was the last', () => {
    const b = open();
    b.spell('map');
    b.book.close();
    expect(b.pages[0].made).toEqual(['map']);
    expect(b.closed()).toBe(1);

    const last = open(1, b.pages);
    for (const word of ['mat', 'tap']) { last.spell(word); last.quiet(); }
    last.spell('pat');
    last.book.close();
    expect(last.closed()).toBe(0);
    expect(last.book.page).toBe(STICKERS);
    expect(last.book.items).toEqual(['sticker']);
  });

  it('has only the found letters to play with: later vowels are there to see, not to do', () => {
    const b = open(STICKERS);
    b.book.turn(-1);
    expect(b.book.page).toBe(STICKERS);
    b.book.turn(1);
    expect(b.played).toEqual(['a']);
    b.book.turn(1);
    expect(b.book.words).toBeNull();
    expect(b.played).toEqual(['a']);
    for (let i = 0; i < 9; i++) b.book.turn(1);
    expect(b.book.page).toBe(LETTER_ROUNDS.length);
  });

  it('can be worked with a stick and one button', () => {
    const b = open();
    const to = (item: string): void => { for (let i = 0; b.book.cursor !== item && i < 9; i++) b.book.moveCursor(1); };
    for (const letter of 'mat') { to(`letter ${letter}`); b.book.press(); }
    b.quiet();
    expect(b.pages[0].made).toEqual(['mat']);
    to('next');
    b.book.press();
    b.book.press();
    expect(b.book.page).toBe(3);
    to('close');
    b.book.press();
    expect(b.closed()).toBe(1);
  });
});

describe('Script', () => {
  it('waits for each line to end, and then for its pause', () => {
    const said: string[] = [];
    let quiet = true;
    const script = new Script(() => quiet, [{ run: () => { said.push('one'); quiet = false; }, pause: 1 }, { run: () => { said.push('two'); }, pause: 0 }]);
    script.step(0.1);
    for (let i = 0; i < 50; i++) script.step(0.1);
    expect(said).toEqual(['one']);
    quiet = true;
    for (let i = 0; i < 8; i++) script.step(0.1);
    expect(said).toEqual(['one']);
    for (let i = 0; i < 20; i++) script.step(0.1);
    expect(said).toEqual(['one', 'two']);
  });
});
