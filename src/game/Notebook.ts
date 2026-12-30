import { trickyWords, type TripProgress } from './trickyWords';

/** `empty`: still to be found. `written`: found. `right`: stepped on over the stones too. */
export type LineState = 'empty' | 'written' | 'right';
export interface NoteLine { word: string; state: LineState }

/** The page of tricky words kept on the community board, however it is drawn. */
export interface Notebook {
  /** Opens it, or changes what an open one shows. `known` of `all` words have their check. */
  show(lines: readonly NoteLine[], known: number, all: number): void;
  close(): void;
}

export const openNotebook = (book: Notebook, lines: readonly NoteLine[], progress: TripProgress): void =>
  book.show(lines, progress.known.length + lines.filter((line) => line.state === 'right' && !progress.known.includes(line.word)).length, trickyWords.length);
