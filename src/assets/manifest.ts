import { roundWords, wordKey } from '../game/letterRounds';
import { trickyWords } from '../game/trickyWords';

/**
 * The single typed list of what the game loads. Pure data with no imports so
 * the loader, the tests and the build can all read it without pulling in three.
 *
 * Every model here is built by tools/blender/newlook/make_models.py.
 */

export type ColliderSpec =
  | { kind: 'cylinder'; radius: number; height: number; offset: [number, number, number] }
  | { kind: 'box'; halfExtents: [number, number, number]; offset: [number, number, number] }
  | { kind: 'trimesh' } // use the model's own triangles
  | { kind: 'none' };

export interface ModelEntry {
  /** URL relative to the site base, e.g. 'assets/models/tree.glb'. */
  url: string;
  /** Animation clip names the game relies on. */
  clips: readonly string[];
  collider: ColliderSpec;
  /** True when the camera must not pass through it. */
  blocksCamera: boolean;
  castsShadow: boolean;
}

export const MODELS = {
  chuck: {
    url: 'assets/models/chuck.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  pony: {
    url: 'assets/models/pony.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  specs: {
    url: 'assets/models/specs.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  champ: {
    url: 'assets/models/champ.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  turntable: {
    url: 'assets/models/turntable.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  block: {
    url: 'assets/models/block.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  ground: {
    url: 'assets/models/ground.glb',
    clips: [],
    // Placed by buildScene from the path and grass meshes only; the ragged rim is not solid.
    collider: { kind: 'trimesh' },
    blocksCamera: false,
    castsShadow: false,
  },
  grass: {
    url: 'assets/models/grass.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  tree: {
    url: 'assets/models/tree.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.55, height: 4, offset: [0, 2, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  bush: {
    url: 'assets/models/bush.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.85, height: 1.2, offset: [0, 0.6, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  bushYellow: {
    url: 'assets/models/bush_yellow.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.7, height: 1, offset: [0, 0.5, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  dressing: {
    url: 'assets/models/dressing.glb',
    clips: [],
    // Flowers and pebbles are walked straight through: nothing small may stop a child.
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  rock: {
    url: 'assets/models/rock.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.66, 0.3, 0.38], offset: [0, 0.3, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  cottage: {
    url: 'assets/models/cottage.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [2.1, 1.9, 2.0], offset: [0, 1.9, 0.3] },
    blocksCamera: true,
    castsShadow: true,
  },
  blockS: {
    url: 'assets/models/block_s.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockP: {
    url: 'assets/models/block_p.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockN: {
    url: 'assets/models/block_n.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockH: {
    url: 'assets/models/block_h.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockI: {
    url: 'assets/models/block_i.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockO: {
    url: 'assets/models/block_o.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockU: {
    url: 'assets/models/block_u.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockB: {
    url: 'assets/models/block_b.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockC: {
    url: 'assets/models/block_c.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockE: {
    url: 'assets/models/block_e.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockT: {
    url: 'assets/models/block_t.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blockA: {
    url: 'assets/models/block_a.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  gorgeLand: {
    url: 'assets/models/gorge_land.glb',
    clips: [],
    collider: { kind: 'trimesh' },
    blocksCamera: false,
    castsShadow: false,
  },
  gorgeRocks: {
    url: 'assets/models/gorge_rocks.glb',
    clips: [],
    collider: { kind: 'trimesh' },
    blocksCamera: true,
    castsShadow: true,
  },
  gorgeFar: {
    url: 'assets/models/gorge_far.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  gorgeWater: {
    url: 'assets/models/gorge_water.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  gorgeWood: {
    url: 'assets/models/gorge_wood.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  northLand: {
    url: 'assets/models/north_land.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  northRocks: {
    url: 'assets/models/north_rocks.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  northWater: {
    url: 'assets/models/north_water.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  northWood: {
    url: 'assets/models/north_wood.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  redGate: {
    url: 'assets/models/red_gate.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  lakeLand: {
    url: 'assets/models/lake_land.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  lakeRocks: {
    url: 'assets/models/lake_rocks.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: true,
    castsShadow: true,
  },
  lakeWater: {
    url: 'assets/models/lake_water.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  lakeStones: {
    url: 'assets/models/lake_stones.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  lakeGiant: {
    url: 'assets/models/lake_giant.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  lever: {
    url: 'assets/models/lever.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  lakeDragon: {
    url: 'assets/models/lake_dragon.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  wordStone: {
    url: 'assets/models/word_stone.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  trickyWords: {
    url: 'assets/models/tricky_words.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  keeper: {
    url: 'assets/models/keeper.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.6, height: 1.6, offset: [0, 0.8, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  scroll: {
    url: 'assets/models/scroll.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  bellHouse: {
    url: 'assets/models/bell_house.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  pinwheels: {
    url: 'assets/models/pinwheels.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  wishingTree: {
    url: 'assets/models/wishing_tree.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  koiPond: {
    url: 'assets/models/koi_pond.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  stoneTurtle: {
    url: 'assets/models/stone_turtle.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  lakeDock: {
    url: 'assets/models/lake_dock.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  mushrooms: {
    url: 'assets/models/mushrooms.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  crystalCave: {
    url: 'assets/models/crystal_cave.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  lockPost: {
    url: 'assets/models/lock_post.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  shrub: {
    url: 'assets/models/shrub.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  hut: {
    url: 'assets/models/hut.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  windmill: {
    url: 'assets/models/windmill.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 1.75, height: 5, offset: [0, 2.5, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  roundTree: {
    url: 'assets/models/round_tree.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.45, height: 4, offset: [0, 2, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  blossomTree: {
    url: 'assets/models/blossom_tree.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.45, height: 4, offset: [0, 2, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  bamboo: {
    url: 'assets/models/bamboo.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.6, height: 4, offset: [0, 2, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  lightBush: {
    url: 'assets/models/light_bush.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.85, height: 1, offset: [0, 0.5, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  lightGold: {
    url: 'assets/models/light_gold.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.7, height: 1, offset: [0, 0.5, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  teaHouse: {
    url: 'assets/models/tea_house.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [2.2, 2.4, 1.7], offset: [0, 2.4, 0.1] },
    blocksCamera: true,
    castsShadow: true,
  },
  whiteHouse: {
    url: 'assets/models/white_house.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [2.2, 1.8, 1.7], offset: [0, 1.8, 0.1] },
    blocksCamera: true,
    castsShadow: true,
  },
  stiltHouse: {
    url: 'assets/models/stilt_house.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [2.1, 1.8, 1.8], offset: [0, 1.8, 0.1] },
    blocksCamera: true,
    castsShadow: true,
  },
  roundHouse: {
    url: 'assets/models/round_house.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 1.85, height: 4, offset: [0, 2, 0] },
    blocksCamera: true,
    castsShadow: true,
  },
  lotus: {
    url: 'assets/models/lotus.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  lanternStrings: {
    url: 'assets/models/lantern_strings.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  communityBoard: {
    url: 'assets/models/community_board.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [1.3, 1.2, 0.25], offset: [0, 1.2, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  annette: {
    url: 'assets/models/annette.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  bubble: {
    url: 'assets/models/bubble.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
  gateDoors: {
    url: 'assets/models/gate_doors.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  plinth: {
    url: 'assets/models/plinth.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.66, height: 0.34, offset: [0, 0.17, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
} as const satisfies Record<string, ModelEntry>;

export type ModelId = keyof typeof MODELS;

export interface AudioEntry {
  url: string;
}

/** Which model shows a letter. */
export const BLOCK_MODELS: Readonly<Record<string, ModelId>> = {
  m: 'block', s: 'blockS', t: 'blockT', a: 'blockA', p: 'blockP', n: 'blockN', h: 'blockH',
  i: 'blockI', o: 'blockO', u: 'blockU', b: 'blockB', c: 'blockC', e: 'blockE',
};

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
/** Different ways of asking, each ending where the letter's sound comes in. */
export const ANNETTE_ASK = [
  'annette_ask1', 'annette_ask2', 'annette_ask3', 'annette_ask4', 'annette_ask5', 'annette_ask6', 'annette_ask7', 'annette_ask8',
] as const;
export const ANNETTE_PRAISE = ['annette_good1', 'annette_good2', 'annette_good3'] as const;
/** What she says over the word book. */
export const BOOK_LINES = {
  /** Ends where the vowel's sound comes in. */
  vowel: 'annette_round_vowel',
  intro: 'annette_book_intro',
  yes: ['annette_book_yes1', 'annette_book_yes2', 'annette_book_yes3'],
  no: ['annette_book_no1', 'annette_book_no2'],
  again: 'annette_book_again',
  hint: 'annette_book_hint',
  done: 'annette_book_sticker',
} as const;
/** What she says as a page is closed: every word found, or some left for later. */
export const ROUND_LINES = { all: 'annette_round_all', later: 'annette_round_later', north: 'annette_round_north' } as const;
/** What she says at the lake of tricky words. `step`, `ask`, `says` and `keep` come just before the word itself. */
export const LAKE_LINES = {
  gate: 'annette_lake_gate',
  intro: 'annette_lake_intro',
  story: 'annette_lake_story',
  how: 'annette_scroll_how',
  ask: ['annette_tricky1', 'annette_tricky2', 'annette_tricky3', 'annette_tricky4'],
  bring: 'annette_lake_bring',
  yes: ['annette_lake_yes1', 'annette_lake_yes2', 'annette_lake_yes3'],
  write: 'annette_scroll_write',
  says: 'annette_scroll_says',
  keep: ['annette_scroll_keep1', 'annette_scroll_keep2'],
  stones: 'annette_scroll_stones',
  step: ['annette_step1', 'annette_step2', 'annette_step3'],
  splash: ['annette_lake_splash1', 'annette_lake_splash2', 'annette_lake_splash3'],
  check: 'annette_check_open',
  all: 'annette_check_all',
  lever: 'annette_lake_lever',
  wake: 'annette_lake_wake',
  lock: 'annette_lake_lock',
  free: 'annette_lake_free',
  dance: 'annette_lake_dance',
} as const;
export const LAKE_VOICE: readonly string[] = Object.values(LAKE_LINES).flat();
export const BOOK_VOICE: readonly string[] = [...Object.values(BOOK_LINES).flat(), ...Object.values(ROUND_LINES)];
const VOICE = [...ANNETTE_ASK, ...ANNETTE_PRAISE, ...BOOK_VOICE, ...LAKE_VOICE, 'wrong_chime'];

function buildSounds(): Record<string, AudioEntry> {
  const sounds: Record<string, AudioEntry> = {};
  for (const letter of LETTERS) sounds[letter] = { url: `assets/audio/phonemes/${letter}.wav` };
  for (const name of VOICE) sounds[name] = { url: `assets/audio/voice/${name}.wav` };
  for (const word of roundWords) sounds[wordKey(word)] = { url: `assets/audio/words/${word}.mp3` };
  for (const word of trickyWords) sounds[wordKey(word)] = { url: `assets/audio/tricky/${word.toLowerCase()}.wav` };
  return sounds;
}

export const SOUNDS: Record<string, AudioEntry> = buildSounds();

export const FONT = { url: 'assets/fonts/Fredoka.ttf', family: 'Fredoka', weight: 600 } as const;

/** Every url the game loads (models, sounds, font), de-duplicated. */
export function allUrls(): string[] {
  const urls = new Set<string>();
  for (const model of Object.values(MODELS)) urls.add(model.url);
  for (const sound of Object.values(SOUNDS)) urls.add(sound.url);
  urls.add(FONT.url);
  return [...urls];
}

/** The children a player can be, in carousel order, and where each holds a block. */
export const KIDS = [
  { model: 'chuck', carry: [0, 0.27, 0.5] },
  { model: 'pony', carry: [0, 0.27, 0.5] },
  { model: 'specs', carry: [0, 0.27, 0.5] },
  { model: 'champ', carry: [0, 0.46, 0.62] },
] as const satisfies readonly { model: ModelId; carry: readonly [number, number, number] }[];
