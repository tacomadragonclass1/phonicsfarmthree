import lake from '../world/lake.json';
import { wordKey } from './letterRounds';

/**
 * The irregular ("heart") words of UFLI's kindergarten lessons, in the order they are taught:
 * lessons 1-9, 13-19, 23-25, 26-29, 31-33. The game calls them tricky words.
 */
export const TRICKY_SETS: readonly (readonly string[])[] = lake.sets;
export const trickyWords: readonly string[] = TRICKY_SETS.flat();
export const trickyKeys: readonly string[] = trickyWords.map(wordKey);

/** One row of the crossing: three words, one of them called out. */
export interface WordRow { readonly words: readonly string[]; readonly answer: number }

const pick = <T>(from: readonly T[], random: () => number): T => from[Math.floor(random() * from.length)];

function shuffled<T>(from: readonly T[], random: () => number): T[] {
  const left = [...from], out: T[] = [];
  while (left.length) out.push(...left.splice(Math.floor(random() * left.length), 1));
  return out;
}

/**
 * The way over the lake after a set: every word of it once, then earlier words again if there are rows left.
 * The wrong stones only carry words already met, so nothing on the lake is a stranger.
 */
export function crossingRows(set: number, rows: number, columns: number, random: () => number = Math.random): WordRow[] {
  const known = TRICKY_SETS.slice(0, set + 1).flat();
  const earlier = shuffled(known.filter((word) => !TRICKY_SETS[set].includes(word)), random);
  const called = shuffled([...TRICKY_SETS[set], ...earlier].slice(0, rows), random);
  let last = -1;
  return called.map((word) => {
    // Never the same side twice running, or he could walk straight over without reading.
    const answer = pick([...Array(columns).keys()].filter((column) => column !== last), random);
    last = answer;
    const others = shuffled(known.filter((other) => other !== word), random).slice(0, columns - 1);
    return { words: [...others.slice(0, answer), word, ...others.slice(answer)], answer };
  });
}
