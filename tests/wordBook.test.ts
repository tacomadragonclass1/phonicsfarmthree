import { describe, expect, it } from 'vitest';
import type { ClipBackend } from '../src/audio/PhonemeSequencer';
import { PhonemeSequencer } from '../src/audio/PhonemeSequencer';
import { isVowel, LETTER_ROUNDS, vowelOf } from '../src/game/letterRounds';
import { WordBook } from '../src/game/WordBook';
import { stickerName } from '../src/ui/stickers';
import { GORGE } from '../src/world/gorgeScene';

const lines = { intro: 'intro', yes: ['yes'], no: ['no'], again: 'again', hint: 'hint', done: 'done' };

/** The real sequencer over a pretend speaker: `next()` ends the clip now playing. */
function open(round = LETTER_ROUNDS[0]) {
  const played: string[] = [];
  let ended: (() => void) | null = null;
  const backend: ClipBackend = { has: () => true, play: (key, onEnded) => { played.push(key); ended = onEnded; return { stop: () => { ended = null; } }; } };
  const sound = new PhonemeSequencer(backend);
  let done = 0;
  const book = new WordBook({ round, sound, lines, onChange: () => undefined, onDone: () => { done += 1; } });
  const next = (): void => { const end = ended; ended = null; end?.(); };
  const quiet = (): void => { while (sound.busy) next(); };
  const spell = (word: string): void => { [...word].forEach((letter, box) => book.place(letter, box)); };
  return { book, played, next, quiet, spell, done: () => done };
}

describe('WordBook', () => {
  it('sounds each letter, then the word, then writes it on the page', () => {
    const b = open();
    b.spell('map');
    b.played.length = 0;
    b.quiet();
    expect(b.played).toEqual(['a', 'p', 'word_map', 'yes']);
    expect(b.book.made).toEqual(['map']);
    expect(b.book.boxes).toEqual([null, null, null]);
  });

  it('writes the word as soon as it has been heard, while she is still praising', () => {
    const b = open();
    b.spell('map');
    for (let i = 0; i < 3; i++) b.next();
    expect(b.book.made).toEqual([]);
    b.next();
    expect(b.book.made).toEqual(['map']);
  });

  it('keeps the vowel for the middle and the others for the ends', () => {
    const { book } = open();
    expect(book.place('a', 0)).toBe(false);
    expect(book.place('m', 1)).toBe(false);
    expect(book.place('a', 1)).toBe(true);
  });

  it('gives the letters back after a word it does not know, or one he already has', () => {
    const b = open();
    b.spell('pam');
    b.quiet();
    expect(b.played.at(-1)).toBe('no');
    b.spell('mat');
    b.quiet();
    b.spell('mat');
    b.quiet();
    expect(b.played.at(-1)).toBe('again');
    expect(b.book.made).toEqual(['mat']);
    expect(b.book.boxes).toEqual([null, null, null]);
  });

  it('swaps two letters, and lets one go back', () => {
    const { book } = open();
    book.place('m', 0);
    book.place('p', 2);
    book.place('p', 0);
    expect(book.boxes).toEqual(['p', null, 'm']);
    book.takeBack('m');
    expect(book.boxes).toEqual(['p', null, null]);
  });

  it('can be played with taps alone', () => {
    const b = open();
    for (const letter of ['t', 'a', 'p']) b.book.tap(letter);
    b.quiet();
    expect(b.book.made).toEqual(['tap']);
  });

  it('says so once when every word is found', () => {
    const b = open();
    for (const word of LETTER_ROUNDS[0].words) {
      expect(b.done()).toBe(0);
      b.spell(word);
      b.quiet();
    }
    expect(b.played.at(-1)).toBe('done');
    expect(b.done()).toBe(1);
  });

  it('shows a letter more of a missing word each time he is stuck', () => {
    const b = open();
    b.book.step(11);
    expect(b.book.hint).toBe('m');
    b.quiet();
    b.book.step(11);
    expect(b.book.hint).toBe('ma');
  });
});

describe('letter rounds', () => {
  it('gives every vowel one round, and one sticker whose name begins with it', () => {
    expect(LETTER_ROUNDS.map(vowelOf)).toEqual(['a', 'i', 'o', 'u', 'e']);
    for (const round of LETTER_ROUNDS) expect(stickerName(vowelOf(round))[0]).toBe(vowelOf(round));
  });

  it.each(LETTER_ROUNDS.map((r) => [r.letters.join(''), r] as const))('%s: one vowel, and only words its letters can make', (_, { letters, words }) => {
    expect(letters.filter(isVowel)).toHaveLength(1);
    expect(words.length).toBeGreaterThanOrEqual(4);
    for (const word of words) {
      expect(new Set(word).size).toBe(3);
      expect([...word].every((l) => letters.includes(l))).toBe(true);
      expect(isVowel(word[1])).toBe(true);
    }
  });

  it('begins with the letters standing in the gorge', () => {
    expect(GORGE.letters.map((l) => l.letter).sort()).toEqual([...LETTER_ROUNDS[0].letters].sort());
  });
});
