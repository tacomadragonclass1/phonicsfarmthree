import type { ModelId } from '../assets/manifest';
import type { MoundSpec } from './Mound';

/**
 * Where everything in the village stands. Pure data, owned by the architect.
 *
 * The camera's home view looks along -Z, so on screen +X is right and -Z is
 * "further away". A yaw of 0 shows a building's front to the home camera.
 */

/**
 * The one terrain model, laid 3 x 3. Neighbouring tiles are mirrored so the
 * hills meet at every seam (the model's edges are not level). The mesh is not
 * centred on its origin (x -13..12.920000076293945, z -12.920000076293945..13), so a mirrored
 * neighbour sits at twice the shared edge's coordinate, not at a round 26.
 */
const E = 25.84;
const W = -26;
const N = -25.84;
const S = 26;

export const TERRAIN_TILES: readonly { id: string; x: number; z: number; mirrorX: boolean; mirrorZ: boolean }[] = [
  { id: 'terrain', x: 0, z: 0, mirrorX: false, mirrorZ: false },
  { id: 'terrain-w', x: W, z: 0, mirrorX: true, mirrorZ: false },
  { id: 'terrain-e', x: E, z: 0, mirrorX: true, mirrorZ: false },
  { id: 'terrain-n', x: 0, z: N, mirrorX: false, mirrorZ: true },
  { id: 'terrain-s', x: 0, z: S, mirrorX: false, mirrorZ: true },
  { id: 'terrain-nw', x: W, z: N, mirrorX: true, mirrorZ: true },
  { id: 'terrain-ne', x: E, z: N, mirrorX: true, mirrorZ: true },
  { id: 'terrain-sw', x: W, z: S, mirrorX: true, mirrorZ: true },
  { id: 'terrain-se', x: E, z: S, mirrorX: true, mirrorZ: true },
];

/** The player may not walk past this distance from the origin on either axis. */
export const WORLD_HALF_EXTENT = 37;

export interface PropPlacement {
  model: ModelId;
  x: number;
  z: number;
  /** World yaw, radians. Default 0. */
  yaw?: number;
  /** Metres above the ground, for things that hang. Default 0. */
  lift?: number;
}

const DEG = Math.PI / 180;

/**
 * Two places. PHONEME VILLAGE is the southern part of the board (+Z), inside
 * a picket fence; the game starts there. CVC LAND is north of the fence and
 * is reached through the gate once every village letter has been found.
 */
export const VILLAGE_FENCE = {
  /** Corners of the fenced rectangle. */
  /** The west end is half as long again as the east: the village grew that way. */
  west: -31.5,
  east: 21,
  north: 4,
  south: 36,
  /** The gate is in the north side, centred here. */
  gate: { x: 0, z: 4, width: 3 },
} as const;

/**
 * The knoll the windmill stands on. The modelled ground only has a low hump
 * here, and a building set on a hump is half buried, so the game raises a
 * mound with a level top. The slope is about 20 degrees at its steepest, well
 * inside what Chuck can climb.
 */
export const WINDMILL_MOUND: MoundSpec = { x: -20.5, z: 12.6, height: 1.3, topRadius: 4.4, outerRadius: 9.6 };

/**
 * THE FLOOR PLAN. One long view runs up the middle: Chuck's welcome circle in the
 * south, the green with the bell, the gate road between the bookshop and the
 * clock house, and the arch over the gate. Everything else hangs off that line
 * as a place with its own job, so a letter is always "at" somewhere a child can name:
 *
 *   north        MARKET STREET   bakery, bookshop | road | clock house, flower shop
 *   north-west   WINDMILL KNOLL  the one rise in the village: a flat-topped mound the mill stands on
 *   north-east   THE GROVE       big trees and a bench in the shade
 *   middle       THE GREEN       bell, benches facing it, two market stalls, lamps
 *   west         COTTAGE LANE    cottage with a front garden, the well
 *   south-west   WORKYARD        workshop, woodshed, barrels and crates; then the ORCHARD
 *   east         THE FARM        crop rows with their scarecrow, hay
 *   south-east   THE POND        ducks, reeds, a bench, the mushroom ring
 *
 * The west side is the roomy one. The middle (the green, the gate road) is
 * symmetrical and stays tight; the places west of it are set well apart.
 *
 * Static scenery. Ids are generated as `<model>-<index in this list>`.
 */
export const PROPS: readonly PropPlacement[] = [
  // --- The gate: an arch over it, bunting across the road that leads to it.
  { model: 'gateArch', x: 0, z: 4 },
  { model: 'bunting', x: 0, z: 10.9, lift: 0.75 },

  // --- Market Street: fronts face the green (and the camera).
  { model: 'bakery', x: -9.6, z: 8.6, yaw: 6 * DEG },
  { model: 'bookshop', x: -4, z: 8.4 },
  { model: 'clockHouse', x: 3.6, z: 8.4 },
  { model: 'flowerShop', x: 8.6, z: 8.8, yaw: -6 * DEG },
  // Parked outside the bakery.
  { model: 'handcart', x: -11.8, z: 11.1, yaw: 12 * DEG },
  { model: 'planter', x: -6.9, z: 11.1 },
  { model: 'planter', x: 6.4, z: 11.1 },
  { model: 'planter', x: 10.8, z: 11.2 },
  { model: 'lampPost', x: -1.9, z: 10.9 },
  { model: 'lampPost', x: 1.9, z: 10.9, yaw: 180 * DEG },

  // --- Windmill Knoll.
  { model: 'windmill', x: WINDMILL_MOUND.x, z: WINDMILL_MOUND.z, yaw: 28 * DEG },
  { model: 'hayBales', x: -29, z: 16.4, yaw: 70 * DEG },
  { model: 'tree', x: -28.6, z: 7 },
  { model: 'bush', x: -14.6, z: 6.3 },
  { model: 'bush', x: -29.4, z: 11 },

  // --- The Grove.
  { model: 'tree', x: 14.2, z: 6.8 },
  { model: 'tree', x: 18.2, z: 8.6 },
  { model: 'treeB', x: 17.2, z: 12 },
  { model: 'bench', x: 13.4, z: 8.2 },
  { model: 'bush', x: 12.2, z: 6.2 },
  { model: 'blossom', x: 15.2, z: 11.6 },
  { model: 'blossom', x: 18.4, z: 10.8 },

  // --- The Green.
  { model: 'bench', x: -5.4, z: 22.3, yaw: 90 * DEG },
  { model: 'bench', x: 5.4, z: 22.3, yaw: -90 * DEG },
  { model: 'marketStall', x: -5.6, z: 15.8 },
  { model: 'marketStall', x: 5.6, z: 15.8 },
  { model: 'crates', x: -8.2, z: 15.9, yaw: 20 * DEG },
  { model: 'barrel', x: -7.6, z: 16.9 },
  { model: 'barrel', x: 7.6, z: 16.6 },
  { model: 'crates', x: 8.4, z: 15.6, yaw: -30 * DEG },
  { model: 'lampPost', x: -3.4, z: 17.2 },
  { model: 'lampPost', x: 3.4, z: 17.2, yaw: 180 * DEG },
  { model: 'lampPost', x: -1.9, z: 28.2 },
  { model: 'lampPost', x: 1.9, z: 28.2, yaw: 180 * DEG },
  { model: 'flowerBed', x: -4.1, z: 28.6 },
  { model: 'flowerBed', x: 4.1, z: 28.6 },
  { model: 'fingerpost', x: -2.3, z: 32.7 },

  // --- Cottage Lane.
  // The garden is all on the south side of the lane: north of it the ground climbs to the knoll.
  { model: 'cottage', x: -25, z: 22.5, yaw: 90 * DEG },
  { model: 'planter', x: -22.5, z: 20.9 },
  { model: 'planter', x: -22.5, z: 24.1 },
  { model: 'flowerBed', x: -20.2, z: 25 },
  { model: 'flowerBed', x: -16.6, z: 25 },
  { model: 'well', x: -12.6, z: 23.4 },
  { model: 'treeB', x: -29, z: 19.6 },
  { model: 'bush', x: -28.6, z: 23.6 },

  // --- The Workyard.
  { model: 'workshop', x: -25, z: 29.6, yaw: 90 * DEG },
  { model: 'woodshed', x: -21.6, z: 33.9 },
  { model: 'barrel', x: -22.5, z: 26.9 },
  { model: 'barrel', x: -21.6, z: 27.5 },
  { model: 'crates', x: -18.6, z: 31.4, yaw: 40 * DEG },
  { model: 'tree', x: -29.2, z: 26.2 },

  // --- The Orchard: four fruit trees in a square, baskets under them.
  { model: 'treeB', x: -13.6, z: 30 },
  { model: 'treeB', x: -8.8, z: 30 },
  { model: 'treeB', x: -13.6, z: 34.2 },
  { model: 'treeB', x: -8.8, z: 34.2 },
  { model: 'appleBasket', x: -12.4, z: 33 },
  { model: 'appleBasket', x: -7.8, z: 31.1, yaw: 120 * DEG },

  // --- The Farm.
  { model: 'cropGarden', x: 13, z: 17.6 },
  { model: 'wallRun', x: 13.8, z: 19.3 },
  { model: 'hayBales', x: 17.4, z: 21.2, yaw: -20 * DEG },
  { model: 'barrel', x: 10.9, z: 19.6 },
  { model: 'tree', x: 19.2, z: 17.6 },

  // --- The Pond.
  { model: 'pond', x: 13.6, z: 27.6 },
  { model: 'bench', x: 9, z: 28, yaw: 90 * DEG },
  { model: 'tree', x: 18.6, z: 24 },
  { model: 'treeB', x: 19, z: 30.4 },
  { model: 'bush', x: 10.2, z: 31.6 },
  { model: 'blossom', x: 10.6, z: 24.4 },
  { model: 'blossom', x: 16.4, z: 24.5 },
  { model: 'blossom', x: 11.4, z: 30.8 },
  { model: 'mushrooms', x: 16, z: 32.3 },
  { model: 'mushrooms', x: 18.3, z: 32.5 },
  { model: 'mushrooms', x: 17.2, z: 34.3 },

  // --- The south edge. Nothing tall stands straight behind the start: the camera
  // looks over that ground, and a tree there fills the bottom of the first view.
  { model: 'tree', x: 8.6, z: 34.2 },
  { model: 'wallRun', x: 12.4, z: 34.6 },

  // --- CVC Land, north of the fence.
  { model: 'tree', x: -9, z: -10 },
  { model: 'tree', x: 9.5, z: -11 },
  { model: 'tree', x: -14, z: -2 },
  { model: 'tree', x: 14, z: -3 },
  { model: 'tree', x: 0, z: -17 },
  { model: 'tree', x: -21, z: -13 },
  { model: 'tree', x: 21, z: -15 },
  { model: 'treeB', x: -6, z: -19 },
  { model: 'treeB', x: 8, z: -21 },
  { model: 'treeB', x: -17, z: -8 },
  { model: 'treeB', x: 17, z: -9 },
  { model: 'bush', x: -8, z: -5 },
  { model: 'bush', x: 8.4, z: -5.4 },
  { model: 'bush', x: -3, z: -12 },
  { model: 'blossom', x: -6.5, z: -8.2 },
  { model: 'blossom', x: 6.8, z: -9 },
  { model: 'mushrooms', x: 10.5, z: -1 },
];

/** On the welcome circle, looking up the middle of the village. */
export const PLAYER_START = { x: 0, z: 31 } as const;

/** Annette waits on the green's south side, turned toward where Chuck starts. */
export const ANNETTE = { x: 1.9, z: 25.2, yaw: -20 * DEG } as const;

/**
 * When every village letter is found she walks this way, through the gate,
 * and stops at the last point. Kept clear of every prop: she is not steered.
 */
export const ANNETTE_PATH: readonly { x: number; z: number }[] = [
  { x: 1.9, z: 25.2 },
  { x: 2.6, z: 20 },
  { x: 0.8, z: 15 },
  { x: 0, z: 12 },
  { x: 0, z: 7 },
  { x: 0, z: 1 },
  { x: -4.5, z: -1.5 },
];

/** The bell in the middle of the green: ringing it starts the letter hunt again. */
export const VILLAGE_BELL = { x: 0, z: 20 } as const;

/**
 * The village letters, each somewhere that means something. `place` is for
 * people reading this file; the game does not use it.
 */
export const VILLAGE_BLOCKS: readonly { id: string; letter: string; x: number; z: number; place: string }[] = [
  { id: 'find-a', letter: 'a', x: -10.4, z: 33.4, place: 'in the orchard, by the apple basket' },
  { id: 'find-b', letter: 'b', x: -9.5, z: 11.7, place: 'bakery doorstep' },
  { id: 'find-c', letter: 'c', x: 3.6, z: 11.3, place: 'clock house doorstep' },
  { id: 'find-d', letter: 'd', x: 13.6, z: 31, place: 'at the duck pond' },
  { id: 'find-e', letter: 'e', x: 5.6, z: 24, place: 'at the end of the east bench on the green' },
  { id: 'find-f', letter: 'f', x: 8.6, z: 11.9, place: 'flower shop doorstep' },
  { id: 'find-g', letter: 'g', x: -18.4, z: 23.6, place: 'in the cottage garden, by the flower beds' },
  { id: 'find-h', letter: 'h', x: 15.4, z: 22.6, place: 'by the hay bales' },
  { id: 'find-i', letter: 'i', x: 17.2, z: 33, place: 'inside the mushroom ring' },
  { id: 'find-j', letter: 'j', x: -10.8, z: 24.4, place: 'by the well' },
  { id: 'find-n', letter: 'n', x: -4, z: 11.5, place: 'bookshop doorstep' },
  { id: 'find-o', letter: 'o', x: -21.4, z: 30.4, place: 'workshop door' },
  { id: 'find-p', letter: 'p', x: 8.6, z: 29.7, place: 'by the pond bench' },
  { id: 'find-r', letter: 'r', x: -5.6, z: 17.5, place: 'at the west market stall' },
  { id: 'find-s', letter: 's', x: 17.2, z: 16.4, place: 'by the scarecrow in the crop garden' },
  { id: 'find-t', letter: 't', x: 16.2, z: 9.4, place: 'under the trees in the grove' },
  { id: 'find-u', letter: 'u', x: 5.6, z: 17.5, place: 'under the awning of the east market stall' },
  { id: 'find-w', letter: 'w', x: -18.8, z: 15.8, place: 'windmill door, on top of the knoll' },
];

/**
 * Dirt paths, drawn on the ground by the game. Every path runs from one place to
 * another: a door, the green, the gate. `width` is in metres.
 */
export const PATHS: readonly {
  name: string;
  /** Default dirt. The town end of the village is cobbled. */
  surface?: 'dirt' | 'cobble';
  width: number;
  points: readonly { x: number; z: number }[];
}[] = [
  { name: 'the green to the gate', surface: 'cobble', width: 2.2, points: [
    { x: 0, z: 17.4 }, { x: 0, z: 12.6 }, { x: 0, z: 4.6 },
  ] },
  { name: 'the gate to the word stumps', width: 2, points: [{ x: 0, z: 3.6 }, { x: 0, z: 0 }, { x: 0, z: -5.5 }] },
  { name: 'the green south to the welcome circle', width: 2, points: [{ x: 0, z: 22.6 }, { x: 0, z: 27 }, { x: 0, z: 30.4 }] },
  { name: 'market street', surface: 'cobble', width: 2, points: [
    { x: -11.2, z: 12.8 }, { x: -4, z: 12.6 }, { x: 0, z: 12.6 }, { x: 3.6, z: 12.6 }, { x: 10.4, z: 12.8 },
  ] },
  { name: 'bakery door', surface: 'cobble', width: 1.4, points: [{ x: -9.6, z: 12.8 }, { x: -9.6, z: 10.9 }] },
  { name: 'bookshop door', surface: 'cobble', width: 1.4, points: [{ x: -4, z: 12.6 }, { x: -4, z: 10.8 }] },
  { name: 'clock house door', surface: 'cobble', width: 1.4, points: [{ x: 3.6, z: 12.6 }, { x: 3.6, z: 10.6 }] },
  { name: 'flower shop door', surface: 'cobble', width: 1.4, points: [{ x: 8.6, z: 12.8 }, { x: 8.6, z: 11.2 }] },
  { name: 'up the knoll to the windmill', width: 1.4, points: [{ x: -11.2, z: 12.8 }, { x: -14.4, z: 14.4 }, { x: -17.6, z: 15.4 }] },
  { name: 'into the grove', width: 1.3, points: [{ x: 10.4, z: 12.8 }, { x: 13.2, z: 11.2 }, { x: 15.2, z: 9.8 }] },
  { name: 'cottage lane', width: 1.4, points: [{ x: -2.4, z: 20.3 }, { x: -11.6, z: 21 }, { x: -22.4, z: 22.5 }] },
  { name: 'to the workyard', width: 1.4, points: [{ x: -1.6, z: 21.9 }, { x: -10.5, z: 27.2 }, { x: -22.6, z: 29.6 }] },
  { name: 'to the farm', width: 1.4, points: [{ x: 2.4, z: 19.7 }, { x: 7.5, z: 18.9 }, { x: 11.3, z: 18 }] },
  { name: 'to the pond', width: 1.4, points: [{ x: 1.6, z: 21.9 }, { x: 5.4, z: 26 }, { x: 8.2, z: 26.6 }] },
  { name: 'into the orchard', width: 1.3, points: [{ x: -1.2, z: 31.6 }, { x: -6, z: 32.3 }, { x: -11.2, z: 32.1 }] },
];

/** Round patches of bare ground: the green's centre, Chuck's welcome circle, the word clearing. */
export const PATCHES: readonly { name: string; surface?: 'dirt' | 'cobble'; x: number; z: number; radius: number }[] = [
  { name: 'round the bell', surface: 'cobble', x: 0, z: 20, radius: 3.2 },
  { name: 'welcome circle', x: 0, z: 31.4, radius: 2.1 },
  { name: 'word clearing', x: 0.6, z: -7.6, radius: 4.4 },
];

export const BELL = { x: 3.6, z: -8.2 } as const;

/** Ordered LEFT TO RIGHT on screen. */
export const PEDESTALS: readonly { id: string; x: number; z: number }[] = [
  { id: 'stump-1', x: -1.6, z: -8 },
  { id: 'stump-2', x: 0, z: -8 },
  { id: 'stump-3', x: 1.6, z: -8 },
];

/** The word-building blocks, in CVC Land. */
export const BLOCKS: readonly { id: string; letter: string; x: number; z: number }[] = [
  { id: 'block-s', letter: 's', x: -4.4, z: -5 },
  { id: 'block-a', letter: 'a', x: -2.6, z: -3.6 },
  { id: 'block-t', letter: 't', x: 2.6, z: -3.8 },
  { id: 'block-p', letter: 'p', x: 4.4, z: -5.2 },
  { id: 'block-i', letter: 'i', x: -5.4, z: -7.2 },
  { id: 'block-n', letter: 'n', x: 5.4, z: -7.4 },
  { id: 'block-m', letter: 'm', x: -3.6, z: -2 },
  { id: 'block-o', letter: 'o', x: 3.6, z: -2.2 },
];
