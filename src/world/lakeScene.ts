import { finaleFlight } from '../game/finale';
import lake from './lake.json';
import type { FlightStop } from '../camera/Cutaway';
import { hedge } from './hedge';
import type { Placement, ScenePlan } from './scenePlan';

/**
 * THE LAKE beyond the moon gate, where the tricky words are. `?lake` in the address goes straight there,
 * `?lake&set=3` to its third five words, `?lake&free` to the end, with the dragon out.
 * Land, rocks, water, word stones and the giant are lake.json, modelled by tools/blender/newlook/lake_models.py.
 *
 *   south   THE LANDING: Annette, the community board, and the word stones leading over the water; the koi pond and the stone turtle;
 *           the way home far down in the south meadow, where nobody goes through it by accident
 *   middle  THE STONE GIANT on his lotus, water pouring from his bowl, cliffs and a waterfall behind him
 *   west    the wishing tree, the pinwheels, and the bell on the hill over the water
 *   east    the lantern pier, the mushroom ring and the crystal cave under the cliffs
 * A stone keeper sits at each of the eight.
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
/** A special place, with bare ground under it. */
const spot = (model: Placement['model'], x: number, z: number, yaw: number, clear: number): Placement => ({ id: model, model, x, z, yaw, floor: [clear, clear] });
const lotus = (x: number, z: number): Placement => ({ ...thing('lotus')(x, z, 1.3), y: lake.water + 0.05 });
const { giant, dais, crossing } = lake;
const GIANT_TREE = 'giant tree';
const { board } = lake;
const onLand = (x: number, z: number): boolean => lake.peaks.every(({ base: [px, pz, r] }) => Math.hypot(x - px, z - pz) > r);

export const LAKE: ScenePlan = {
  ground: 'lakeLand',
  ownFloor: true,
  evenGrass: true,
  scenery: ['lakeRocks', 'gorgeFar', 'lakeStones', 'lakeGiant', 'lakeDock'],
  water: 'lakeWater',
  fireflies: [[-6, 18], [6, 18.6], [-14, 19], [15, 18.6], [-22, 12], [23, 11], [-26, 2], [27, 1], [-28, -8], [25, -8]],
  // Always evening here, lanterns lit: the giant is pale stone and needs deep hills behind him to stand out.
  air: {
    haze: '#a58fbe', skyTop: '#39508f', near: 46, far: 190, skyRise: 0.6, lowMist: [0.3, 0.2, 3.5],
    tint: '#d3bfe0', lamps: 1, night: 0.1, hills: '#8c94c4', land: '#a4d2cc', people: 1.3,
    dusk: { night: 0.45, lamps: 1, tint: '#d8b2cc', haze: '#8573a8', skyTop: '#2a3a74' },
    dawn: { night: 0.2, lamps: 1, tint: '#e8c6d8', haze: '#c79dbd', skyTop: '#5565a6' },
  },
  mist: [
    { x: 0, y: 2.0, z: -26, width: 34, height: 6, strength: 0.75 },
    { x: -19, y: 2.4, z: -21, width: 17, height: 5.5, strength: 0.6 },
    { x: 21, y: 2.4, z: -20, width: 17, height: 5.5, strength: 0.6 },
    { x: -2, y: 13, z: -31, width: 40, height: 9, strength: 0.6 },
    { x: 33, y: 9, z: -36, width: 30, height: 9, strength: 0.55 },
    { x: -34, y: 9, z: -36, width: 30, height: 9, strength: 0.55 },
  ],
  placements: [
    { ...blossom(giant.x + 0.5, giant.z + 0.3, 1.2), id: GIANT_TREE, y: dais.top - 0.1 + (10.5 + giant.seat) * giant.scale },
    lotus(-6.4, 11.4), lotus(-8.2, 9.8), lotus(8.6, 12.6), lotus(-11, 12), lotus(19.6, 3.4), lotus(-19.4, 3.8), lotus(-18.2, -0.6), lotus(15.4, -6.2), lotus(-14.6, -4.0),
    // The landing and the south shore; low things only, between the camera and the lake.
    gold(5.0, 18.4, 0.7), rock(9.2, 17.0, 0.9), gold(7.4, 24.6, 0.8), bush(-4.6, 26.4, 0.7),
    spot('koiPond', -10, 25.2, 0, 2.9), spot('stoneTurtle', 14.2, 24.6, 12, 2.4),
    round(-16.4, 24.6, 1.05), bamboo(-19.4, 26, 1), blossom(-13.6, 17.2, 0.7), bush(-15.6, 23, 0.6),
    spot('wishingTree', -24.2, 19.8, 14, 1.4),
    round(20.4, 26, 1), blossom(23.4, 22, 1), bamboo(26.4, 20, 1.1), round(27.6, 15.6, 1.1), bush(16.4, 17.4, 0.7), gold(20.8, 20.4, 0.7),
    ...hedge(lake.bounds, -8, onLand),
    // Up the west hill.
    bamboo(-31, 13.4, 1), bush(-23.6, 4.2, 0.6), gold(-31, 1.4, 0.8), blossom(-31.8, -3.2, 0.9),
    spot('pinwheels', -29.8, 5.6, 8, 1.6), spot('bellHouse', -28.4, -10, 0, 2.7),
    // The east shore.
    bamboo(29.6, 10.4, 1), spot('mushrooms', 29, 3.8, -8, 1.6), bush(28.8, -0.8, 0.6), gold(23.6, 1.2, 0.6), bamboo(29.8, -4.4, 0.9), rock(23.6, -8.2, 1.1), spot('crystalCave', 27, -11.2, 0, 2.6),
  ],
  distantTrees: [],
  start: { x: 0, z: 21.4, yaw: 180 },
  letters: [],
  tricky: {
    keepers: [
      { x: -10.55, z: 25.2, yaw: 40 }, { x: 10.4, z: 25.4, yaw: 0 }, { x: -24.0, z: 20.5, yaw: 14 }, { x: -29.6, z: 6.4, yaw: 20 },
      { x: -28.4, z: -9.2, yaw: 0 }, { x: 7.3, z: 12.4, yaw: 20 }, { x: 29, z: 4.4, yaw: -20 }, { x: 27, z: -10.6, yaw: 0 },
    ],
  },
  crossing: {
    rows: lake.rows, columns: crossing.columns, y: crossing.y, water: lake.water, shore: { x: 0, z: 17 }, locks: lake.locks, lever: { ...lake.lever, y: dais.top }, giantTree: GIANT_TREE,
    dance: { y: dais.top, player: [-1.15, -3.2], annette: [1.05, -3.2], keepers: [[-3.1, -3.7], [4.4, -3.4], [-2.4, -5.2], [4.2, -5.2], [-1.1, -5.7], [1.6, -5.6], [-4.6, -4.9], [0.2, -5.2]] },
    from: { x: -4.2, y: 1.2, z: 20 },
    shots: {
      // All of him from above, down to his head as his eyes open, and over his back to a lock that shakes.
      sleeper: [
        { eye: [3, 17, 17], at: [1.5, -0.5, 2.2], seconds: 0 },
        { eye: [7, 7.4, 10.6], at: [9, -0.5, 0.8], seconds: 2.3 },
        { eye: [7.4, 6.6, 9.8], at: [8.9, -0.5, 1.2], seconds: 1.3 },
        { eye: [-5.6, 3.4, 6], at: [-7.1, 1.0, -1.7], seconds: 2.4 },
      ],
      stones: { eye: [0, 9.5, 22.5], at: [0, 0, 7] },
      board: { eye: [board.x + 1.4, 2.5, board.z + 5.6], at: [board.x, 1.25, board.z] },
      // His face as he wakes, his arm out over the water, his fingers on the lock, and the heart on his chest: GIANT's times, less the flight there.
      reach: lake.locks.map(([x, z]): FlightStop[] => [
        { eye: [x * 0.3, 11, 9], at: [0, 14.2, -14], seconds: 0 },
        { eye: [x * 0.55, 10.5, 12], at: [x * 0.15, 12, -13], seconds: 1.3 },
        { eye: [x * 1.25, 6.5, 14], at: [x * 0.6, 5.5, -7], seconds: 1.8 },
        { eye: [x * 1.3, 4.4, z + 10], at: [x * 0.92, 2.6, z - 1], seconds: 1.5 },
        { eye: [x * 0.35, 11, 6], at: [0, 11.6, -13], seconds: 2.6 },
      ]),
      finale: finaleFlight(),
    },
  },
  // The whole lake, the giant's face, the bell on its hill, over the water to the crystal cave, the pier, and Chuck.
  tour: [
    { eye: [0, 23, 38], at: [0, 5, -8], seconds: 0 },
    { eye: [-4, 14, 7], at: [0, 14, -15], seconds: 3 },
    { eye: [-19, 9, 6], at: [-28.2, 5.2, -9], seconds: 2.6 },
    { eye: [-1, 9, 9], at: [2, 2, -10], seconds: 2 },
    { eye: [18, 6, 4], at: [27, 2.2, -11], seconds: 2 },
    { eye: [13, 6, 22], at: [9.5, 0.8, 11], seconds: 2.4 },
  ],
  home: lake.home,
  board,
  annette: [[-4.2, 20], [-4.2, 20.2]].map(([x, z]) => ({ x, z })),
  bounds: lake.bounds,
  lookouts: [
    { name: 'arriving', west: -3.4, east: 3.4, north: 17.6, south: 24, shot: { distance: 15, pitch: 5 * DEG, lookHeight: 6.2 } },
    { name: 'the word stones', west: -4, east: 4, north: 1.6, south: 16.4, shot: { distance: 11.5, pitch: 27 * DEG, lookHeight: 2.2 }, later: { distance: 8, pitch: 9 * DEG, lookHeight: 1.4 } },
    { name: 'under the giant', west: -9, east: 9, north: -7, south: 1, lookUp: true, shot: { distance: 14, pitch: 3 * DEG, lookHeight: 7 }, later: { distance: 5.2, pitch: 9 * DEG, lookHeight: 1.7 } },
    { name: 'the hilltop', west: -32, east: -25, north: -10, south: -2, shot: { distance: 14, pitch: 11 * DEG, lookHeight: 3 } },
    { name: 'the east shore', west: 23, east: 30, north: -11, south: -3, shot: { distance: 14, pitch: 9 * DEG, lookHeight: 4 } },
  ],
};
