import lake from '../world/lake.json';
import { wordKey } from './letterRounds';

/**
 * The irregular ("heart") words of UFLI's kindergarten lessons, in the order they are taught:
 * lessons 1-9, 13-19, 23-25, 26-29, 31-33, with "this" and "that" after them. The game calls them tricky words.
 */
export const trickyWords: readonly string[] = lake.sets.flat();
export const trickyKeys: readonly string[] = trickyWords.map(wordKey);

/** Words looked for, and called out over the stones, in one round. */
export const ROUND = 5;
/** Locks on the dragon, opened evenly as the words are learned. */
export const LOCKS = lake.locks.length;

/** What is remembered between visits, until the page is closed. */
export interface TripProgress {
  told: boolean;
  /** Stepped on rightly at the first try. */
  known: string[];
  /** Stepped wrong: these come first in the next round. */
  again: string[];
  locks: number;
  free: boolean;
}
export const freshTrip = (): TripProgress => ({ told: false, known: [], again: [], locks: 0, free: false });

/** One row of the crossing: three words, one of them called out. */
export interface WordRow { readonly words: readonly string[]; readonly answer: number }

const pick = <T>(from: readonly T[], random: () => number): T => from[Math.floor(random() * from.length)];

export function shuffled<T>(from: readonly T[], random: () => number): T[] {
  const left = [...from], out: T[] = [];
  while (left.length) out.push(...left.splice(Math.floor(random() * left.length), 1));
  return out;
}

/** The words of the next round: the ones he missed, then new ones in the order they are taught. */
export function nextRound({ known, again }: TripProgress): string[] {
  const met = new Set([...known, ...again]);
  return [...again, ...trickyWords.filter((word) => !met.has(word))].slice(0, ROUND);
}

/** Marks the page: each word, and whether he stepped on it at once. Gives back the locks that come open. */
export function mark(progress: TripProgress, results: readonly { word: string; right: boolean }[]): number[] {
  for (const { word, right } of results) {
    progress.known = progress.known.filter((other) => other !== word);
    progress.again = progress.again.filter((other) => other !== word);
    (right ? progress.known : progress.again).push(word);
  }
  const before = progress.locks;
  progress.locks = Math.max(before, Math.floor((progress.known.length * LOCKS) / trickyWords.length));
  progress.free ||= progress.known.length === trickyWords.length;
  return Array.from({ length: progress.locks - before }, (_, i) => before + i);
}

/**
 * The way over the lake: every word of the round once, then words he knows if there are rows left.
 * The wrong stones only carry words already met, so nothing on the lake is a stranger.
 */
export function crossingRows(round: readonly string[], known: readonly string[], rows: number, columns: number, random: () => number = Math.random): WordRow[] {
  const met = [...new Set([...round, ...known])];
  const called = shuffled([...round, ...shuffled(known.filter((word) => !round.includes(word)), random)].slice(0, rows), random);
  let last = -1;
  return called.map((word) => {
    // Never the same side twice running, or he could walk straight over without reading.
    const answer = pick([...Array(columns).keys()].filter((column) => column !== last), random);
    last = answer;
    const others = shuffled(met.filter((other) => other !== word), random).slice(0, columns - 1);
    return { words: [...others.slice(0, answer), word, ...others.slice(answer)], answer };
  });
}
