/**
 * The single typed list of what the game loads. Pure data with no imports so
 * the loader, the tests and the build can all read it without pulling in three.
 */

export type ColliderSpec =
  | { kind: 'cylinder'; radius: number; height: number; offset: [number, number, number] }
  | { kind: 'box'; halfExtents: [number, number, number]; offset: [number, number, number] }
  | { kind: 'trimesh' } // use the model's own triangles
  | { kind: 'none' };

export interface ModelEntry {
  /** URL relative to the site base, e.g. 'assets/models/foundation_tree.glb'. */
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
    url: 'assets/models/foundation_chuck.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  annette: {
    url: 'assets/models/village/annette.glb',
    clips: ['idle', 'walk'],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  block: {
    url: 'assets/models/foundation_block.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  pedestalPost: {
    url: 'assets/models/cvc/pedestal_post.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  pedestalCap: {
    url: 'assets/models/cvc/pedestal_cap.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  bell: {
    url: 'assets/models/cvc/bell.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  bellFrame: {
    url: 'assets/models/cvc/bell_frame.glb',
    clips: [],
    // The two posts and head beam, as one slab.
    collider: { kind: 'box', halfExtents: [0.71, 0.875, 0.2], offset: [0, 0.875, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  terrain: {
    url: 'assets/models/foundation_terrain.glb',
    clips: [],
    collider: { kind: 'trimesh' },
    // The hills are at most 2.5 m and the camera rides 5 m up, so ground never
    // needs to push it in; when it did, hilltops zoomed right into Chuck's hat.
    blocksCamera: false,
    castsShadow: false,
  },
  tree: {
    url: 'assets/models/foundation_tree.glb',
    clips: [],
    // Footprint measured on the mesh: the trunk is not centred on the origin.
    collider: { kind: 'cylinder', radius: 0.3, height: 3.1, offset: [0.03, 1.55, 0.05] },
    blocksCamera: false,
    castsShadow: true,
  },
  cottage: {
    url: 'assets/models/foundation_cottage.glb',
    clips: [],
    collider: {
      kind: 'box',
      halfExtents: [1.861, 1.974, 1.822],
      offset: [0.061, 1.968, 0.268],
    },
    blocksCamera: true,
    castsShadow: true,
  },
  bakery: {
    url: 'assets/models/village/bakery.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [1.941, 2.03, 1.841], offset: [-0.109, 2.03, 0.297] },
    blocksCamera: true,
    castsShadow: true,
  },
  bookshop: {
    url: 'assets/models/village/bookshop.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [1.76, 2.362, 1.887], offset: [0.014, 2.358, 0.373] },
    blocksCamera: true,
    castsShadow: true,
  },
  clockHouse: {
    url: 'assets/models/village/clock_house.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [1.304, 3.39, 1.646], offset: [0.001, 3.23, 0.404] },
    blocksCamera: true,
    castsShadow: true,
  },
  flowerShop: {
    url: 'assets/models/village/flower_shop.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [1.79, 1.472, 1.867], offset: [-0.049, 1.468, 0.363] },
    blocksCamera: true,
    castsShadow: true,
  },
  workshop: {
    url: 'assets/models/village/workshop.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [2.715, 1.671, 1.767], offset: [0.575, 1.669, 0.073] },
    blocksCamera: true,
    castsShadow: true,
  },
  windmill: {
    url: 'assets/models/village/windmill.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [2.216, 3.383, 1.713], offset: [0.0, 3.383, 0.327] },
    blocksCamera: true,
    castsShadow: true,
  },
  well: {
    url: 'assets/models/village/well.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'cylinder', radius: 0.877, height: 2.45, offset: [0.018, 1.215, -0.002] },
    blocksCamera: false,
    castsShadow: true,
  },
  bench: {
    url: 'assets/models/village/bench.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [0.923, 0.413, 0.232], offset: [0.003, 0.409, -0.028] },
    blocksCamera: false,
    castsShadow: true,
  },
  fingerpost: {
    url: 'assets/models/village/fingerpost.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'cylinder', radius: 0.25, height: 2.325, offset: [0, 1.158, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  planter: {
    url: 'assets/models/village/planter.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'cylinder', radius: 0.317, height: 0.931, offset: [0.0, 0.465, 0.0] },
    blocksCamera: false,
    castsShadow: true,
  },
  bush: {
    url: 'assets/models/village/bush.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'cylinder', radius: 0.729, height: 0.931, offset: [0.014, 0.439, 0.032] },
    blocksCamera: false,
    castsShadow: true,
  },
  treeB: {
    url: 'assets/models/village/tree_b.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'cylinder', radius: 0.25, height: 3.35, offset: [0, 1.651, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  wallRun: {
    url: 'assets/models/village/wall_run.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [2.294, 0.366, 0.413], offset: [-0.007, 0.362, -0.139] },
    blocksCamera: false,
    castsShadow: true,
  },
  mushrooms: {
    url: 'assets/models/village/mushrooms.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  blossom: {
    url: 'assets/models/village/blossom.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  woodshed: {
    url: 'assets/models/cvc/woodshed.glb',
    clips: [],
    // Collider from the mesh bounds.
    collider: { kind: 'box', halfExtents: [1.645, 1.125, 1.168], offset: [0.0, 1.125, 0.0] },
    blocksCamera: true,
    castsShadow: true,
  },
  // --- The village kit: built by tools/blender/make_village_kit.py. Colliders from the mesh bounds.
  lampPost: {
    url: 'assets/models/kit/lamp_post.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.2, height: 2.4, offset: [0, 1.2, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  marketStall: {
    url: 'assets/models/kit/market_stall.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [1.38, 1.12, 0.82], offset: [0, 1.12, 0.04] },
    blocksCamera: false,
    castsShadow: true,
  },
  barrel: {
    url: 'assets/models/kit/barrel.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.38, height: 0.91, offset: [0, 0.455, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  crates: {
    url: 'assets/models/kit/crates.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [0.76, 0.62, 0.47], offset: [0.05, 0.62, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  hayBales: {
    url: 'assets/models/kit/hay_bales.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [1.2, 0.56, 0.86], offset: [0.05, 0.56, 0.21] },
    blocksCamera: false,
    castsShadow: true,
  },
  pond: {
    url: 'assets/models/kit/pond.glb',
    clips: [],
    // Taller than a jump, so nobody ends up standing on the water.
    collider: { kind: 'box', halfExtents: [3.3, 0.75, 2.4], offset: [0, 0.75, 0] },
    blocksCamera: false,
    castsShadow: false,
  },
  gateArch: {
    url: 'assets/models/kit/gate_arch.glb',
    clips: [],
    // Its posts stand on the fence line, which is already solid.
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  flowerBed: {
    url: 'assets/models/kit/flower_bed.glb',
    clips: [],
    collider: { kind: 'box', halfExtents: [1.28, 0.3, 0.63], offset: [0, 0.3, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  appleBasket: {
    url: 'assets/models/kit/apple_basket.glb',
    clips: [],
    collider: { kind: 'cylinder', radius: 0.44, height: 0.6, offset: [0, 0.3, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  // --- Fence pieces. Never placed on their own: src/world/Fence.ts stands them along the fence line.
  fencePicket: {
    url: 'assets/models/kit/fence_picket.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  fencePost: {
    url: 'assets/models/kit/fence_post.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  fenceRail: {
    url: 'assets/models/kit/fence_rail.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  handcart: {
    url: 'assets/models/cvc/handcart.glb',
    clips: [],
    // The cart is off-centre along x: its shafts stick out one end.
    collider: { kind: 'box', halfExtents: [1.45, 0.59, 0.64], offset: [-0.44, 0.59, 0] },
    blocksCamera: false,
    castsShadow: true,
  },
  // --- Original models that were not placed until the village was laid out again.
  cropGarden: {
    url: 'assets/models/foundation_garden.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: true,
  },
  bunting: {
    url: 'assets/models/village/bunting.glb',
    clips: [],
    collider: { kind: 'none' },
    blocksCamera: false,
    castsShadow: false,
  },
} as const satisfies Record<string, ModelEntry>;

export type ModelId = keyof typeof MODELS;

export interface AudioEntry {
  url: string;
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
/** Annette has three takes of each line; the game picks between them. */
export const ANNETTE_ASK = ['annette_find1', 'annette_find2', 'annette_find3'] as const;
export const ANNETTE_PRAISE = ['annette_good1', 'annette_good2', 'annette_good3'] as const;
const VOICE = [...ANNETTE_ASK, ...ANNETTE_PRAISE, 'wrong_chime'];

function buildSounds(): Record<string, AudioEntry> {
  const sounds: Record<string, AudioEntry> = {};
  for (const letter of LETTERS) sounds[letter] = { url: `assets/audio/phonemes/${letter}.wav` };
  for (const name of VOICE) sounds[name] = { url: `assets/audio/voice/${name}.wav` };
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
