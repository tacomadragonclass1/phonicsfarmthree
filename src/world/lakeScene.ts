import lake from './lake.json';
import type { Placement, ScenePlan } from './scenePlan';

/**
 * THE LAKE beyond the moon gate, where the tricky words are. `?lake` in the address goes straight there,
 * `?lake&set=3` to its third set of words, `?lake&free` to the end, with the dragon out.
 * Land, rocks, water, word stones and the giant are lake.json, modelled by tools/blender/newlook/lake_models.py.
 *
 *   south   THE LANDING: Annette by the altar for found words, the way home, and the word stones leading over the water
 *   middle  THE STONE GIANT on his dais, cliffs and a waterfall behind him
 *   west    a hill over the water, level with his hands
 *   east    the copse and a point under the cliffs
 */
const DEG = Math.PI / 180;
const thing = (model: Placement['model']) => (x: number, z: number, scale = 1, yaw = (x * 47 + z * 31) % 360): Placement =>
  ({ id: `${model} ${x},${z}`, model, x, z, scale, yaw });
const bamboo = thing('bamboo');
const round = thing('roundTree');
const blossom = thing('blossomTree');
const bush = thing('lightBush');
const gold = thing('lightGold');
const rock = thing('rock');
const lotus = (x: number, z: number): Placement => ({ ...thing('lotus')(x, z, 1.3), y: lake.water + 0.05 });
const { giant, dais, crossing } = lake;

export const LAKE: ScenePlan = {
  ground: 'lakeLand',
  ownFloor: true,
  evenGrass: true,
  scenery: ['lakeRocks', 'gorgeFar', 'lakeStones', 'lakeGiant'],
  water: 'lakeWater',
  fireflies: [[-6, 18], [6, 18.6], [-14, 19], [15, 18.6], [-22, 12], [23, 11], [-26, 2], [27, 1], [-28, -8], [25, -8]],
  air: { haze: '#dff0ea', skyTop: '#a9dde0', near: 34, far: 150, skyRise: 0.42, lowMist: [0.6, 0.4, 5] },
  mist: [
    { x: 0, y: 2.0, z: -26, width: 34, height: 6, strength: 0.75 },
    { x: -19, y: 2.4, z: -21, width: 17, height: 5.5, strength: 0.6 },
    { x: 21, y: 2.4, z: -20, width: 17, height: 5.5, strength: 0.6 },
    { x: -2, y: 13, z: -31, width: 40, height: 9, strength: 0.6 },
    { x: 33, y: 9, z: -36, width: 30, height: 9, strength: 0.55 },
    { x: -34, y: 9, z: -36, width: 30, height: 9, strength: 0.55 },
  ],
  placements: [
    { ...blossom(giant.x + 0.5, giant.z + 0.3, 1.2), y: dais.top - 0.1 + 10.5 * giant.scale },
    lotus(-6.4, 11.4), lotus(-8.2, 9.8), lotus(8.6, 12.6), lotus(-11, 12), lotus(19.6, 3.4), lotus(-19.4, 3.8), lotus(-18.2, -0.6), lotus(11.4, -8.4), lotus(-11.6, -7.6),
    // The landing and the south shore; low things only, between the camera and the lake.
    gold(5.0, 17.9, 0.7), rock(12.4, 17.4, 1.2), bush(-9.4, 24.6), gold(8.2, 24.8, 0.8),
    round(-16.4, 25, 1.05), bamboo(-21, 23, 1), round(-24.8, 20.6, 1.1), blossom(-17.2, 17.0, 0.7), bush(-15.0, 17.8, 0.6),
    round(15.2, 25.4, 1), blossom(22.6, 22, 1), bamboo(26.4, 20, 1.1), round(27.6, 15.6, 1.1), bush(16.8, 17.0, 0.7), gold(20.8, 20.4, 0.7),
    // Up the west hill.
    bamboo(-31, 14.6, 1), round(-31.4, 8, 1), bush(-23.6, 4.2, 0.6), gold(-31, 2.4, 0.8), blossom(-31.8, -3.2, 0.9), bush(-27.4, -11, 0.7),
    // The east shore.
    bamboo(29.6, 10.4, 1), round(30, 4.4, 1), bush(28.8, 0.6, 0.8), gold(23.6, 1.2, 0.6), bamboo(29.8, -4.4, 0.9), rock(24.4, -9.4, 1.3), blossom(30.2, -10.4, 0.8),
  ],
  distantTrees: [],
  start: { x: 0, z: 21.4, yaw: 180 },
  letters: [],
  tricky: {
    sets: lake.sets,
    altar: lake.altar,
    // Every set goes up the hill or behind it, along the south shore, and out to the east.
    places: [
      [{ x: -13.4, z: 23.4 }, { x: -30.2, z: -8.6 }, { x: -29.2, z: 11.6 }, { x: 18.4, z: 23 }, { x: 28, z: -8.6 }],
      [{ x: -22.6, z: 25.6 }, { x: -25.0, z: 1.2 }, { x: 11, z: 25.8 }, { x: 28.6, z: 7.6 }],
      [{ x: -6.6, z: 26.4 }, { x: -28.4, z: 17.4 }, { x: -30.4, z: -0.4 }, { x: 24.6, z: 24.6 }, { x: 24.4, z: -3 }],
      [{ x: -20.4, z: 18.6 }, { x: -25.8, z: -9.4 }, { x: 14.4, z: 18 }, { x: 28.4, z: -2 }],
      [{ x: -28.4, z: 23.6 }, { x: 24.8, z: 12.2 }, { x: 27.4, z: -11.4 }],
    ],
  },
  crossing: {
    rows: lake.rows, columns: crossing.columns, y: crossing.y, water: lake.water, shore: { x: 0, z: 17 }, locks: lake.locks,
    shots: {
      stones: { eye: [0, 9.5, 22.5], at: [0, 0, 7] },
      locks: lake.locks.map(([x, z]) => ({ eye: [x * 0.8, 3.2, z + 7.5], at: [x, 1.0, z] })),
      giant: { eye: [0, 11.5, 7], at: [0, 13, -12.5] },
      dragon: { eye: [2.2, 4.4, 17.5], at: [6.5, 4.2, 0] },
    },
  },
  home: lake.home,
  annette: [[-4.2, 20], [-4.2, 20.2]].map(([x, z]) => ({ x, z })),
  bounds: lake.bounds,
  lookouts: [
    { name: 'arriving', west: -3.4, east: 3.4, north: 17.6, south: 24, shot: { distance: 15, pitch: 5 * DEG, lookHeight: 6.2 } },
    { name: 'the word stones', west: -4, east: 4, north: 1.6, south: 16.4, shot: { distance: 11.5, pitch: 27 * DEG, lookHeight: 2.2 } },
    { name: 'under the giant', west: -9, east: 9, north: -7, south: 1, lookUp: true, shot: { distance: 14, pitch: 3 * DEG, lookHeight: 7 } },
    { name: 'the hilltop', west: -32, east: -25, north: -10, south: -2, shot: { distance: 14, pitch: 11 * DEG, lookHeight: 3 } },
    { name: 'the east shore', west: 23, east: 30, north: -11, south: -3, shot: { distance: 14, pitch: 9 * DEG, lookHeight: 4 } },
  ],
};
