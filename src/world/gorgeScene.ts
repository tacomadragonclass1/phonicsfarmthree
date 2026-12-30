import { LETTER_ROUNDS } from '../game/letterRounds';
import gorge from './gorge.json';
import { hedge } from './hedge';
import type { Placement, ScenePlan } from './scenePlan';

/**
 * PHONEME VILLAGE in a misty river gorge, among steep limestone towers. The land,
 * towers, water, boardwalk and bridges are gorge.json, modelled by tools/blender/newlook.
 *
 *   south-west  THE VILLAGE: Annette's circle and the houses by the river; Chuck starts here
 *   north-west  MILL ROCK: a rickety boardwalk up its face to the windmill
 *   north-east  COTTAGE ROCK: reached only by the rope bridge from Mill Rock; a slide home
 *   east        over the stone footbridge: THE COPSE, and THE MOON GATE before its grotto
 *   south       THE ISLAND in the pool, over stepping stones
 *
 * The village's houses are the tea house, the white house and the fisher's hut; a round thatched one stands over the river.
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
const house = (model: Placement['model'], x: number, z: number, yaw: number): Placement => ({ id: model, model, x, z, yaw, floor: [2.3, 1.9] });
const lotus = (x: number, z: number): Placement => ({ ...thing('lotus')(x, z, 1.15), y: gorge.water + 0.02 });

const top = gorge.towers[1].height;
/** Not in the river where it leaves the valley, nor in the rocks. */
const onLand = (x: number, z: number): boolean => !(z > 20 && x > 2 && x < 23) && gorge.peaks.every(({ base: [px, pz, r] }) => Math.hypot(x - px, z - pz) > r);

export const GORGE: ScenePlan = {
  ground: 'gorgeLand',
  ownFloor: true,
  evenGrass: true,
  scenery: ['gorgeRocks', 'gorgeFar', 'gorgeWood', 'lanternStrings'],
  fireflies: [[-10, 12], [-4.5, 6.5], [-6, 20], [-12, 5], [18, 14], [20, 11.5], [17, 9.5], [21.5, 1.5], [24, 0.5], [10, 9], [9.5, 0.5], [15, 17], [-17, 13], [6.4, 19.6], [-1.5, 11.5], [19, 6]],
  bare: [gorge.footbridge, gorge.stones],
  water: 'gorgeWater',
  air: { haze: '#dff0ea', skyTop: '#a9dde0', near: 26, far: 138, skyRise: 0.42, lowMist: [0.72, 0.5, 5.5] },
  mist: [
    { x: 0, y: 1.6, z: -15, width: 13, height: 4.5, strength: 0.7 },
    { x: 1, y: 5, z: -23, width: 17, height: 6, strength: 0.65 },
    { x: -17, y: 3, z: -19, width: 16, height: 6, strength: 0.6 },
    { x: 18, y: 3, z: -17, width: 15, height: 6, strength: 0.65 },
    { x: -24, y: 2.5, z: 1, width: 11, height: 4.5, strength: 0.5 },
    { x: 29, y: 2.5, z: 3, width: 11, height: 4.5, strength: 0.5 },
    { x: -4, y: 11, z: -42, width: 34, height: 9, strength: 0.6 },
    { x: 24, y: 9, z: -44, width: 34, height: 9, strength: 0.6 },
    { x: -30, y: 9, z: -44, width: 34, height: 9, strength: 0.6 },
  ],
  placements: [
    // The village, tucked between the rock and the river.
    house('whiteHouse', -14.2, 9.2, 14), house('teaHouse', -15.8, 16.6, 30), house('stiltHouse', -2.4, 14.6, -8), house('roundHouse', 12.4, 13.4, 10),
    lotus(4.2, 11.6), lotus(3.2, 14.8), lotus(7.4, 15.6), lotus(9.6, 22.6), lotus(3.6, 22.4), lotus(5.4, 9.6), lotus(2.4, 0.2), lotus(0.6, -6.5),
    round(-11.2, 11, 0.8), round(-18.6, 20.6, 0.95), blossom(-0.8, 10.4, 0.85), bamboo(-18.8, 12.4), bamboo(-19, 23.2, 0.9),
    bush(-11.2, 21.4), gold(-5, 11.4, 0.9), bush(-10.6, 6, 0.8), gold(-12.8, 20.4), bush(-17.6, 6.2), bush(-3.6, 23.4, 0.8), rock(-4.8, 5.4, 1.2), rock(-2.6, 10.6),
    bamboo(-3.2, 2.4, 0.8), bush(-1.2, 4.0, 0.7),
    // Over the footbridge: the copse closes round its clearing and is open only towards the path and the camera.
    round(15.6, 14.6, 1.1), round(16.2, 7.9, 0.9), round(19.4, 9.2, 1.15), round(22.4, 11.2, 1.1), round(23.2, 14.8, 1.05), round(25.4, 9, 1.2),
    bamboo(21.2, 15.8), bamboo(17, 10.6, 0.8), bamboo(25.6, 13, 1.1), bamboo(26, 17.6), bush(16.8, 16.8, 0.9), bush(21.4, 17.8), gold(20.8, 10.8, 0.9), rock(20.6, 14.4, 0.8),
    round(18.6, 20.8, 0.9), bush(15.2, 20.8), bamboo(23.4, 21.4, 0.9),
    // Towards the moon gate.
    bamboo(20, -2.6, 0.95), bamboo(26.4, -0.6, 1.05), bush(20.2, 0.8, 0.8), gold(25.4, 1.6, 0.9), rock(20.8, -1, 1.1), bush(17, 0.4), rock(12.6, 4.6),
    bamboo(6.6, -2.2, 0.8), bush(8, 1.6, 0.8), rock(7.2, 3.4),
    // The island, and the tops.
    blossom(6.9, 18.3, 0.62), bush(7.8, 20.3, 0.45),
    blossom(6.9, -15.4, 0.8), gold(14.4, -12.2, 0.6), bush(-9, -14, 0.7), gold(-16.8, -11.4, 0.65), round(-9.6, -15, 0.6),
    ...hedge(gorge.bounds, 1, onLand),
    { id: 'windmill', model: 'windmill', x: gorge.windmill.x, z: gorge.windmill.z, yaw: 10 },
  ],
  distantTrees: [],
  start: { x: -8, z: 18, yaw: 160 },
  letters: [
    { letter: 'p', model: 'blockP', x: gorge.hut.x + 0.4, z: gorge.hut.z - 0.1 },
    { letter: 'm', model: 'block', x: 19.2, z: 13, raised: true },
    { letter: 't', model: 'blockT', x: 24.4, z: -0.9, raised: true },
    { letter: 'a', model: 'blockA', x: 5.9, z: 20.0, raised: true },
  ],
  rounds: LETTER_ROUNDS,
  // Each round goes somewhere high, somewhere over the river and somewhere near home.
  laterPlaces: [
    // By the windmill, behind the white house, on the far bank, at the back of the copse.
    [{ x: -10.3, z: -13, raised: true }, { x: -10.8, z: 3.9, raised: true }, { x: 7, z: 0.3, raised: true }, { x: 16.6, z: 19, raised: true }],
    // By the blossom on Cottage Rock, by the river bank, under the slide, below the round house.
    [{ x: 6.9, z: -13.4, raised: true }, { x: -2, z: 22.4, raised: true }, { x: 15.2, z: -1.8, raised: true }, { x: 12.7, z: 17.3, raised: true }],
    // On the brow of Mill Rock, by the blossom over the river, in the far corner, beside the slide's foot.
    [{ x: -10.6, z: -8, raised: true }, { x: 0.9, z: 9.4, raised: true }, { x: 20.9, z: 21.8, raised: true }, { x: 14.4, z: 3.2, raised: true }],
    // On the brow of Cottage Rock, below the tea house, by the bamboo, between the bushes on the way to the gate.
    [{ x: 9.4, z: -8.5, raised: true }, { x: -16.2, z: 21.8, raised: true }, { x: -1, z: 0.6, raised: true }, { x: 18.8, z: 1.4, raised: true }],
  ],
  board: { x: -5.2, z: 17.6, yaw: -22 },
  // Beside the path and clear of it: Chuck starts next to her.
  annette: [[-9.4, 16.4], [-7.8, 15.4], [-7.2, 12.5], [-4.2, 8.6], [0.6, 6.2], [4.6, 6.1], [8.6, 6.0], [13, 7.4], [18.4, 4.2], [21.6, -0.7]].map(([x, z]) => ({ x, z })),
  gate: { x: gorge.gate.x, z: gorge.gate.z, shot: { eye: [gorge.gate.x, 3.0, 6.2], at: [gorge.gate.x, 1.7, gorge.gate.z] } },
  // The whole gorge, the windmill, along the rope bridge to the cottage, down past the moon gate, up the river, and Chuck.
  tour: [
    { eye: [6, 26, 40], at: [2, 2, 0], seconds: 0 },
    { eye: [-5, 14.5, 3], at: [-12.6, 12.4, -12], seconds: 3.2 },
    { eye: [-1, 14.6, 1], at: [2, 9.6, -14], seconds: 1.9 },
    { eye: [13, 14.5, 1], at: [10, 11.4, -12.5], seconds: 2.1 },
    { eye: [22.2, 4.6, 5.2], at: [23, 1.7, -3], seconds: 2.4 },
    // Up over the copse, not through it.
    { eye: [19, 13, 9.5], at: [14, 1.5, 1], seconds: 1.7 },
    { eye: [12, 8, 21.5], at: [5.6, 0.8, 8], seconds: 1.7 },
  ],
  bounds: gorge.bounds,
  house: { model: 'hut', x: gorge.hut.x, y: top + 0.12, z: gorge.hut.z, halfWidth: gorge.hut.halfWidth, halfDepth: gorge.hut.halfDepth, door: [gorge.hut.door[0], gorge.hut.door[1]] },
  lookouts: [
    { name: 'arriving', west: -10, east: -6, north: 16, south: 20, rest: Infinity, shot: { distance: 14, pitch: 8 * DEG, lookHeight: 5 } },
    { name: 'under Mill Rock', west: -9.6, east: -4.4, north: 1.2, south: 5.6, seconds: 2.8, lookUp: true, shot: { distance: 12.5, pitch: 1 * DEG, lookHeight: 4.5 } },
    { name: 'the windmill', west: -16.6, east: -9.4, north: -14, south: -7.4, seconds: 2.8, lookUp: true, shot: { distance: 11, pitch: 2 * DEG, lookHeight: 4 } },
    { name: 'the moon gate', west: 20.8, east: 25.6, north: -2.4, south: 1.8, shot: { distance: 7.5, pitch: 13 * DEG, lookHeight: 1.5 } },
    { name: 'the footbridge', west: 1.6, east: 7.8, north: 4.8, south: 7.3, shot: { distance: 13, pitch: 9 * DEG, lookHeight: 4 } },
    { name: 'the rope bridge', west: -5.8, east: 4.4, north: -12.6, south: -9.8, shot: { distance: 15, pitch: 17 * DEG, lookHeight: 0.6 } },
  ],
  slide: gorge.slide,
};
