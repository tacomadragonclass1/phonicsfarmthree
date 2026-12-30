import type { Activatable, BlockState, SoundPlayer } from '../core/contracts';
import { FindRules } from './FindRules';
import { Guide, type GuidePoint } from './Guide';

/** Walking up to her: closer than this she speaks or takes the letter, and not again until he is past the second distance. */
const BUMP = 1.25;
const BUMP_AGAIN = 2.2;
/** Back empty-handed after this long away, she says it again without being asked. */
const NEAR = 3.5;
const FAR = 8;
const AWAY_SECONDS = 20;
/** She turns to him when he is this near. */
const NOTICE = 7;
const WALK_SPEED = 3.6;

export interface LetterHuntOptions {
  /** Letters still out there. The game takes one away in `onFound`. */
  blocks: readonly BlockState[];
  carried: () => BlockState | null;
  sound: SoundPlayer;
  askKeys: readonly string[];
  praiseKeys: readonly string[];
  /** Where she waits, then her walk to the gate. */
  path: readonly GuidePoint[];
  /** Height of the ground under her. */
  groundY: (x: number, z: number) => number;
  /** Take the letter out of the world. */
  onFound: (blockId: string, letter: string) => void;
  /** Every letter is home. */
  onComplete: () => void;
  random?: () => number;
}

/** Annette and her game: she asks for a sound, he fetches it, and when none are left she leads the way to the gate. */
export class LetterHunt {
  readonly annette: Activatable;
  yaw = 0;
  private readonly find: FindRules;
  private path: readonly GuidePoint[];
  private guide: Guide;
  private bumpReady = true;
  /** What was in his hands a step ago. */
  private held: BlockState | null = null;
  private away = 0;

  constructor(private readonly options: LetterHuntOptions) {
    const { blocks, carried, sound, askKeys, praiseKeys, random, path } = options;
    this.path = path;
    this.guide = this.newGuide();
    this.annette = {
      id: 'annette',
      position: { x: path[0].x, y: options.groundY(path[0].x, path[0].z), z: path[0].z },
      activate: () => this.talk(),
    };
    this.find = new FindRules({ blocks, carried, sound, askKeys, praiseKeys, random });
    this.find.on('found', ({ blockId, letter }) => {
      options.onFound(blockId, letter);
      this.find.next();
    });
    this.find.on('complete', () => options.onComplete());
  }

  /** The letter she is waiting for. */
  get wanted(): string | null {
    return this.find.wanted;
  }

  get walking(): boolean {
    return this.guide.moving;
  }

  get atGate(): boolean {
    return this.guide.arrived;
  }

  /** She asks for the first letter. */
  begin(): void {
    // He is standing beside her: that is not a bump.
    this.bumpReady = false;
    this.find.begin();
  }

  /** Off to the gate; she waits for him if he dawdles. */
  lead(): void {
    this.guide.lead();
  }

  /** From now on she waits somewhere else, and walks from there. */
  moveTo(path: readonly GuidePoint[]): void {
    this.path = path;
    this.reset();
  }

  /** She is home again and has asked for nothing yet. */
  reset(): void {
    this.find.reset();
    this.guide = this.newGuide();
    this.away = 0;
    this.stand();
  }

  step(dt: number, chuck: GuidePoint): void {
    if (this.guide.leading) {
      this.guide.step(dt, chuck);
      this.yaw = this.guide.yaw;
      this.stand();
      return;
    }
    const { position } = this.annette;
    const gap = Math.hypot(chuck.x - position.x, chuck.z - position.z);
    this.yaw = gap < NOTICE && gap > 0 ? Math.atan2(chuck.x - position.x, chuck.z - position.z) : 0;
    const held = this.options.carried();
    // A letter fetched from a pile at her feet: he need not walk off first to give it to her.
    if (held !== null && held !== this.held) this.bumpReady = true;
    this.held = held;
    if (this.wanted === null) return;

    if (gap > BUMP_AGAIN) this.bumpReady = true;
    // While a sound is playing this waits its turn instead of being lost.
    else if (gap < BUMP && this.bumpReady) this.talk();
    if (gap > FAR) this.away += dt;
    else if (gap < NEAR) {
      if (this.away >= AWAY_SECONDS && this.options.carried() === null && !this.options.sound.busy) {
        this.bumpReady = false;
        this.find.remind();
      }
      this.away = 0;
    }
  }

  /** The button, or walking up to her. A second press must not cut her off half way through the sound. */
  private talk(): void {
    if (this.wanted === null || this.options.sound.busy) return;
    this.bumpReady = false;
    this.find.talk();
  }

  private stand(): void {
    const { x, z } = this.guide.position;
    const { position } = this.annette;
    position.x = x;
    position.z = z;
    position.y = this.options.groundY(x, z);
  }

  private newGuide(): Guide {
    return new Guide({ path: this.path, speed: WALK_SPEED, waitDistance: 7, resumeDistance: 4 });
  }
}

/** The same letters in new places, so that a second go is a new hunt. */
export function deal<T>(places: readonly T[], random: () => number = Math.random): T[] {
  const dealt = [...places];
  for (let i = dealt.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [dealt[i], dealt[j]] = [dealt[j], dealt[i]];
  }
  return dealt;
}
