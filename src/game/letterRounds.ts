/** Four letters to hunt, and every word the book knows for them, each with a recording. */
export interface LetterRound { letters: readonly string[]; words: readonly string[] }

/**
 * One round for each vowel, and one page of the book. Each set is one vowel and three consonants, chosen so that
 * at least four of its words are recorded and none of its other orders is a rude one.
 * The vowel comes last, or the row of letters would spell an answer before he starts.
 */
export const LETTER_ROUNDS: readonly LetterRound[] = [
  { letters: ['m', 't', 'p', 'a'], words: ['map', 'mat', 'tap', 'pat'] },
  { letters: ['p', 't', 'h', 'i'], words: ['hip', 'hit', 'pit', 'tip'] },
  { letters: ['h', 't', 'p', 'o'], words: ['hop', 'hot', 'pot', 'top'] },
  { letters: ['c', 'b', 't', 'u'], words: ['but', 'cub', 'cut', 'tub'] },
  { letters: ['m', 'n', 't', 'e'], words: ['men', 'met', 'net', 'ten'] },
];

/** The vowel a round is built around. */
export const vowelOf = (round: LetterRound): string => round.letters.find(isVowel) ?? '';

export const roundLetters: readonly string[] = [...new Set(LETTER_ROUNDS.flatMap((r) => r.letters))];
export const roundWords: readonly string[] = [...new Set(LETTER_ROUNDS.flatMap((r) => r.words))];

/** Sound key of a whole word: a bare one would clash with nothing today, but letters are keys too. */
export const wordKey = (word: string): string => `word_${word}`;

export function isVowel(letter: string): boolean { return 'aeiou'.includes(letter); }
