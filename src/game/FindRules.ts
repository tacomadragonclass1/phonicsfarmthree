import { Emitter } from '../core/Emitter';
import type {
  BlockState,
  EventSource,
  FindEvents,
  SoundPlayer,
  Unsubscribe,
} from '../core/contracts';

export interface FindRulesOptions {
  /** Live array of every block. */
  blocks: readonly BlockState[];
  sound: SoundPlayer;
  /** The block in Chuck's hands right now, or null. */
  carried: () => BlockState | null;
  /** Returns a number in [0, 1). Default Math.random. */
  random?: () => number;
  /**
   * Sound keys. Each is one or more takes of the same line; with several, one is
   * picked at random each time, never one from the more recent half of those heard.
   */
  askKeys?: readonly string[];
  praiseKeys?: readonly string[];
}

/**
 * The "find it" helper: she asks for a sound, the child brings a block, and
 * she says whether that was the one. No rendering, no audio of its own -- it
 * only asks the shared sound player to speak, and never listens to it.
 * `blocks` is live: the game removes a block when it is found, so letters are
 * always chosen from what is still there.
 */
export class FindRules implements EventSource<FindEvents> {
  private readonly blocks: readonly BlockState[];
  private readonly sound: SoundPlayer;
  private readonly carriedFn: () => BlockState | null;
  private readonly random: () => number;
  private readonly askKeys: readonly string[];
  private readonly praiseKeys: readonly string[];
  /** Takes already heard, newest last. */
  private readonly heardAsks: string[] = [];
  private readonly heardPraise: string[] = [];
  private readonly emitter = new Emitter<FindEvents>();

  /** The letter she is waiting for, or null before the first request. */
  private currentLetter: string | null = null;
  /** The letter she last asked for, so she does not repeat it after a find. */
  private previousLetter: string | null = null;
  /** Set once `complete` has been emitted: she has nothing left to ask for. */
  private finished = false;

  constructor(options: FindRulesOptions) {
    this.blocks = options.blocks;
    this.sound = options.sound;
    this.carriedFn = options.carried;
    this.random = options.random ?? Math.random;
    this.askKeys = options.askKeys?.length ? options.askKeys : ['annette_find'];
    this.praiseKeys = options.praiseKeys?.length ? options.praiseKeys : ['annette_good'];
  }

  get wanted(): string | null {
    return this.currentLetter;
  }

  /** True once `complete` has been emitted; she says nothing afterwards. */
  get done(): boolean {
    return this.finished;
  }

  /** Forget everything: nothing wanted, nothing finished. `begin()` starts her again. */
  reset(): void {
    this.currentLetter = null;
    this.previousLetter = null;
    this.finished = false;
  }

  /** She says what she is waiting for again. Silent when she is not waiting for anything. */
  remind(): void {
    if (this.finished || this.currentLetter === null) return;
    this.ask(this.currentLetter);
  }

  /** She makes her first request on her own, without being talked to. */
  begin(): void {
    if (this.finished || this.currentLetter !== null) return;
    const letter = this.chooseLetter();
    if (letter === null) return;
    this.currentLetter = letter;
    this.ask(letter);
  }

  /**
   * Called by the game after it has removed the found block from `blocks`.
   * She gives the praise here because the game speaks once the block is gone.
   */
  next(): void {
    if (this.finished) return;

    const letter = this.chooseLetter();
    if (letter === null) {
      this.sound.playSequence([this.praiseKey()]);
      this.finished = true;
      this.emitter.emit('complete');
      return;
    }

    this.currentLetter = letter;
    this.sound.playSequence([this.praiseKey(), this.askKey(), letter]);
    this.emitter.emit('asked', { letter });
  }

  /** Chuck pressed the action in front of her. */
  talk(): void {
    if (this.finished) return;

    if (this.currentLetter === null) {
      this.begin();
      return;
    }

    const block = this.carriedFn();
    if (block === null) {
      this.ask(this.currentLetter);
      return;
    }

    if (block.letter === this.currentLetter) {
      // Silent: the game removes the block and calls `next()`, which speaks.
      // Clear first: the game answers `found` by calling `next()`, which sets the
      // next wanted letter, and clearing afterwards would wipe it out.
      const letter = this.currentLetter;
      this.previousLetter = letter;
      this.currentLetter = null;
      this.emitter.emit('found', { letter, blockId: block.id });
      return;
    }

    const wanted = this.currentLetter;
    const brought = block.letter;
    // She names the sound he brought, then asks for hers again.
    this.sound.playSequence([brought, this.askKey(), wanted]);
    this.emitter.emit('tryAgain', { wanted, brought });
  }

  on<K extends keyof FindEvents>(event: K, listener: (payload: FindEvents[K]) => void): Unsubscribe {
    return this.emitter.on(event, listener);
  }

  private ask(letter: string): void {
    this.sound.playSequence([this.askKey(), letter]);
    this.emitter.emit('asked', { letter });
  }

  private askKey(): string {
    return this.take(this.askKeys, this.heardAsks);
  }

  private praiseKey(): string {
    return this.take(this.praiseKeys, this.heardPraise);
  }

  /** One take of a line. With a single take the random source is not consulted at all. */
  private take(takes: readonly string[], heard: string[]): string {
    if (takes.length === 1) return takes[0];
    const recent = heard.slice(-Math.floor(takes.length / 2));
    const key = pick(takes.filter((take) => !recent.includes(take)), this.random);
    heard.push(key);
    if (heard.length > takes.length) heard.shift();
    return key;
  }

  private chooseLetter(): string | null {
    const distinct = [...new Set(this.blocks.map((block) => block.letter))].sort();
    const carried = this.carriedFn();
    const choices = carried === null ? distinct : distinct.filter((letter) => letter !== carried.letter);
    if (choices.length === 0) return null;

    // She will not ask for the same letter twice in a row unless it is the
    // only one there is.
    if (choices.length > 1 && this.previousLetter !== null) {
      const fresh = choices.filter((letter) => letter !== this.previousLetter);
      if (fresh.length > 0) return pick(fresh, this.random);
    }
    return pick(choices, this.random);
  }
}

function pick(choices: readonly string[], random: () => number): string {
  return choices[Math.floor(random() * choices.length)];
}
