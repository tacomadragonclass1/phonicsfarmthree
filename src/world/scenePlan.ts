import { BLOCK_MODELS, type ModelId, KIDS } from '../assets/manifest';
import type { LetterRound } from '../game/letterRounds';
import type { Atmosphere } from '../assets/look/Daylight';
import type { MistBank } from '../assets/look/mist';
import type { CutawayShot, FlightStop } from '../camera/Cutaway';
import type { CloseUpShot } from '../camera/FollowCameraRig';
import type { PlaceView } from '../camera/viewField';

export interface Placement {
  id: string;
  model: ModelId;
  x: number;
  z: number;
  /** World yaw in degrees; 0 faces +Z, towards the home camera. */
  yaw: number;
  scale?: number;
  /** Set only for things that do not stand on the walkable ground. */
  y?: number;
  /** Half width and depth of the floor grass must not grow through. */
  floor?: readonly [number, number];
}

/** `raised`: a letter here stands on a stone, so that no grass hides its foot. */
export interface HidingPlace { x: number; z: number; raised?: boolean }
export interface LetterSpot extends HidingPlace { letter: string; model: ModelId }

/** A place where the camera tips up to show the view, for as long as Chuck is inside it, or for `seconds`. */
export interface Lookout {
  name: string;
  west: number;
  east: number;
  north: number;
  south: number;
  shot: CloseUpShot;
  /** Instead of it once the dragon is free: low enough to look under him. */
  later?: CloseUpShot;
  /** A moment only: this long, even if he walks on. */
  seconds?: number;
  /** Seconds before it may be shown again. Left out: every time he comes back to it. */
  rest?: number;
  /** Chuck lifts his head to look too. */
  lookUp?: boolean;
}

/** A house he can go into: its front and roof are hidden while he is inside. */
export interface OpenHouse {
  model: ModelId;
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  /** The doorway in the front wall, from its left side to its right, measured from the middle. */
  door: readonly [number, number];
}

/** Stones over the water with words on them, and what they lead to. */
export interface CrossingPlan {
  rows: readonly number[];
  columns: readonly number[];
  /** Height of a stone's top. */
  y: number;
  water: number;
  /** Where he waits ashore; past this he has left the stones. */
  shore: { x: number; z: number };
  /** Where the scrolls fly from: Annette's hands. */
  from: { x: number; y: number; z: number };
  locks: readonly (readonly number[])[];
  /** Beside the giant: it wakes him. */
  lever: { x: number; y: number; z: number };
  /** The placement that grows on his head and moves with it. */
  giantTree: string;
  shots: { sleeper: readonly FlightStop[]; stones: CutawayShot; board: CutawayShot; reach: readonly (readonly FlightStop[])[]; finale: readonly FlightStop[] };
  /** Where everybody dances at the end, by the giant's feet. */
  dance: { y: number; player: readonly [number, number]; annette: readonly [number, number]; keepers: readonly (readonly [number, number])[] };
}

/** Where a little stone keeper sits. */
export interface KeeperSpot { x: number; z: number; yaw: number }

/** The keepers of the tricky words' scrolls. */
export interface TrickyPlan { keepers: readonly KeeperSpot[] }

/** The second half of a place, behind a gate that stays shut for the first round of letters. */
export interface BeyondPlan {
  ground: ModelId;
  water: ModelId;
  /** Pools, x z radius: no grass grows in them. */
  pools: readonly (readonly number[])[];
  gate: { x: number; y: number; z: number };
  /** Annette's walk there, as in `annette`, and the board with the book. */
  annette: readonly { x: number; z: number }[];
  board: { x: number; z: number; yaw: number };
  /** Where he stands when he comes straight here. */
  start: { x: number; z: number; yaw: number };
  /** Upright round shapes to bump into: trunk, tower. */
  solids: readonly { x: number; z: number; radius: number }[];
  /** Flown as the gate opens; it swings at the first stop. The last shows Annette in her new place. */
  flight: readonly FlightStop[];
  /** How the camera stands as he walks about there; past `begins`, metres south, it is as everywhere else. */
  views: { begins: number; places: readonly PlaceView[] };
}

/** One playable place, as plain data. */
export interface ScenePlan {
  ground: ModelId;
  /** Flowers and pebbles modelled for this ground, if there are any. */
  dressing?: ModelId;
  placements: readonly Placement[];
  /** Pines far off in the haze. Nobody can walk to these, so they have no colliders. */
  distantTrees: readonly { x: number; z: number; yaw: number; scale: number }[];
  start: { x: number; z: number; yaw: number };
  /** Where letters stand, with the first hunt's letters on them. */
  letters: readonly LetterSpot[];
  /** The letters and words of each hunt in turn; the first must match `letters`. */
  rounds?: readonly LetterRound[];
  /** Where the letters of the second round hide, then the third's, and so on: no place is used twice. */
  laterPlaces?: readonly (readonly HidingPlace[])[];
  /** The community board: the book is kept on it, for Annette to open or for him by himself. */
  board?: { x: number; z: number; yaw: number };
  /** Chuck is kept inside this. */
  bounds: { west: number; east: number; north: number; south: number };
  /** Grass rings are measured from the origin unless the plan covers a wide area evenly. */
  evenGrass?: boolean;
  air?: Atmosphere;
  /** The ground model brings its own smooth `floor` and unseen `walls`, over several levels. */
  ownFloor?: boolean;
  /** Models built in place, in world coordinates. `seeds` in one are where shrubs grow on it. */
  scenery?: readonly ModelId[];
  /** Strips grass must not grow through: bridges and stepping stones. */
  bare?: readonly { from: readonly number[]; to: readonly number[]; width: number }[];
  /** Where fireflies hover at night, x and z. */
  fireflies?: readonly (readonly [number, number])[];
  water?: ModelId;
  mist?: readonly MistBank[];
  house?: OpenHouse;
  lookouts?: readonly Lookout[];
  /** Annette's walk: she waits at its first point and leads the way to its last. */
  annette?: readonly { x: number; z: number }[];
  /** Flown once on arriving, to show the place. */
  tour?: readonly FlightStop[];
  /** Doors that stay shut until every letter is home, behind a waterfall that parts for them. */
  gate?: { x: number; y: number; z: number; shot: CutawayShot };
  beyond?: BeyondPlan;
  tricky?: TrickyPlan;
  crossing?: CrossingPlan;
  /** A round door standing open: the way back to the village. */
  home?: { x: number; z: number };
  /** Points down each slide, x z y, from its top. */
  slides?: readonly (readonly (readonly number[])[])[];
}

/** Every model a plan needs, so nothing else is downloaded. */
export function modelsOf(plan: ScenePlan): ModelId[] {
  const ids = new Set<ModelId>([...KIDS.map((kid) => kid.model), 'grass', plan.ground]);
  for (const p of [...plan.placements, ...plan.letters]) ids.add(p.model);
  for (const id of plan.scenery ?? []) ids.add(id);
  if (plan.scenery?.length) ids.add('shrub');
  for (const round of plan.rounds ?? []) for (const letter of round.letters) ids.add(BLOCK_MODELS[letter]);
  if (plan.letters.some((at) => at.raised)) ids.add('plinth');
  if (plan.annette) ids.add('annette').add('bubble').add('turntable');
  if (plan.tricky) ids.add('keeper').add('scroll').add('trickyWords');
  if (plan.crossing) ids.add('wordStone').add('trickyWords').add('lockPost').add('lever').add('lakeDragon').add('keeper');
  if (plan.beyond) ids.add(plan.beyond.ground).add(plan.beyond.water).add('redGate');
  if (plan.board) ids.add('communityBoard');
  if (plan.gate) ids.add('gateDoors');
  if (plan.distantTrees.length) ids.add('tree');
  for (const id of [plan.dressing, plan.water, plan.house?.model]) if (id) ids.add(id);
  return [...ids];
}
