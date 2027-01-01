import { LETTER_ROUNDS } from '../game/letterRounds';
import gorge from './gorge.json';
import { hedge } from './hedge';
import north from './north.json';
import type { HidingPlace, Placement, ScenePlan } from './scenePlan';

/**
 * THE VILLAGE in a misty river gorge, among steep limestone towers. The land,
 * towers, water, boardwalk and bridges are gorge.json, modelled by tools/blender/newlook.
 *
 *   south-west  THE VILLAGE: Annette's circle and the houses by the river; Chuck starts here
 *   north-west  MILL ROCK: a rickety boardwalk up its face to the windmill
 *   north-east  COTTAGE ROCK: reached only by the rope bridge from Mill Rock; a slide home
 *   east        over the stone footbridge: THE COPSE, and a clearing under Moon Rock
 *   south       THE ISLAND in the pool, over stepping stones
 *   north       THE GREAT FALLS (north.json): from Mill Rock through the red gate, over the long bridge, through
 *               Keyhole Rock and down to the stream. Up over the old tree to the pagoda in the corner, and a long slide home. Every round after the first is played there, and behind the
 *               water is THE MOON GATE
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
const lotus = (x: number, z: number, y = gorge.water, scale = 1.15): Placement => ({ ...thing('lotus')(x, z, scale), y: y + 0.02 });

const top = gorge.towers[1].height;
/** Not in the river where it leaves the valley, nor in the rocks. */
const onLand = (x: number, z: number): boolean => !(z > 20 && x > 2 && x < 23) && gorge.peaks.every(({ base: [px, pz, r] }) => Math.hypot(x - px, z - pz) > r);

const raised = (places: readonly (readonly [number, number])[]): HidingPlace[] => places.map(([x, z]) => ({ x, z, raised: true }));
const FALLS_PLACES = [
  raised([[4.8, -75.2], [-13.2, -61.4], [5.6, -61.6], [17.6, -54.4]]),
  raised([[-21.8, -54.6], [-12.4, -78.6], [9.2, -42.8], [16.4, -75]]),
  raised([[-18.2, -66.6], [0.2, -80.6], [10.6, -50.4], [-10.8, -46]]),
  raised([[-11.3, -38.9], [22.8, -72.6], [-7.4, -53.4], [15.4, -45]]),
];

export const GORGE: ScenePlan = {
  ground: 'gorgeLand',
  ownFloor: true,
  evenGrass: true,
  scenery: ['gorgeRocks', 'gorgeFar', 'gorgeWood', 'northRocks', 'northWood', 'lanternStrings'],
  fireflies: [[-10, 12], [-4.5, 6.5], [-6, 20], [-12, 5], [18, 14], [20, 11.5], [17, 9.5], [21.5, 1.5], [24, 0.5], [10, 9], [9.5, 0.5], [15, 17], [-17, 13], [6.4, 19.6], [-1.5, 11.5], [19, 6],
    [-13, -69], [-9.6, -73.6], [-13.4, -61], [-11.8, -55], [-5.4, -60.4], [8.4, -59.4], [17, -57], [11, -45], [-7.4, -49], [9.4, -70.6], [17.6, -73]],
  bare: [gorge.footbridge, gorge.stones],
  water: 'gorgeWater',
  // Clear enough to see the falls from the bridge.
  air: { haze: '#dff0ea', skyTop: '#8fd3dd', near: 42, far: 215, skyRise: 0.42, lowMist: [0.42, 0.6, 5] },
  mist: [
    { x: 0, y: 1.6, z: -15, width: 13, height: 4.5, strength: 0.7 },
    { x: -17, y: 3, z: -19, width: 16, height: 6, strength: 0.6 },
    { x: 18, y: 3, z: -17, width: 15, height: 6, strength: 0.65 },
    { x: -24, y: 2.5, z: 1, width: 11, height: 4.5, strength: 0.5 },
    { x: 29, y: 2.5, z: 3, width: 11, height: 4.5, strength: 0.5 },
    { x: 0, y: 6.5, z: -80.5, width: 17, height: 7, strength: 0.6 },
    { x: -26, y: 14, z: -70, width: 20, height: 5, strength: 0.4 },
    { x: 27, y: 15, z: -70, width: 20, height: 5, strength: 0.4 },
    { x: -20, y: 28, z: -112, width: 40, height: 12, strength: 0.6 },
    { x: 24, y: 27, z: -112, width: 40, height: 12, strength: 0.6 },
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
    // Towards the clearing under Moon Rock.
    bamboo(20, -2.6, 0.95), bamboo(26.4, -0.6, 1.05), bush(20.2, 0.8, 0.8), gold(25.4, 1.6, 0.9), rock(20.8, -1, 1.1), bush(17, 0.4), rock(12.6, 4.6),
    bamboo(6.6, -2.2, 0.8), bush(8, 1.6, 0.8), rock(7.2, 3.4),
    // The island, and the tops.
    blossom(6.9, 18.3, 0.62), bush(7.8, 20.3, 0.45),
    blossom(6.9, -15.4, 0.8), gold(14.4, -12.2, 0.6), gold(-16.8, -11.4, 0.65),
    ...hedge(gorge.bounds, 1, onLand),
    { id: 'windmill', model: 'windmill', x: gorge.windmill.x, z: gorge.windmill.z, yaw: 10 },
    // The great falls: along the foot of the cliffs, on the ledges and in the meadows beside the stream.
    blossom(-16.9, -55.4, 0.6), blossom(21.4, -57.2, 0.8), blossom(-15.4, -57.6, 0.9), round(-21, -64.6, 0.8), round(21.8, -66.4, 0.9), round(-15.2, -80.6, 1.1), round(-20.6, -44, 1.1), gold(5.4, -51.2, 0.7),
    bamboo(-20.4, -73.8, 1.2), bamboo(-18.4, -79, 1.2), bamboo(18.6, -47.4, 1.1), bamboo(-14.6, -53, 0.9), bamboo(20.5, -51, 1.2), bamboo(16.4, -67, 1),
    bush(-14.6, -64.6), gold(-8.9, -68.6, 0.7), gold(5.8, -66.6, 0.9), bush(10.8, -43.2, 0.8), gold(-10.4, -49.6, 0.9), bush(-5.2, -41.2, 0.8), gold(4.6, -41, 0.8), bush(-16, -48.6, 0.8), gold(20.6, -62.6, 0.8),
    bush(-6.4, -62.6, 0.8), gold(-5.6, -50.4, 0.7), rock(-5.4, -54.6, 0.9), rock(12.6, -66.6, 1), rock(18.6, -51.6, 1), bush(21.2, -54.4, 0.9),
    lotus(-1.4, -47.4, 1.1, 1), lotus(-2.6, -53, 1.85, 0.9), lotus(-2.4, -64, 3.3, 1), lotus(-6.2, -75, 4, 1.3), lotus(-5, -73.4, 4, 1),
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
  // At the great falls, on every level. None may stand in a narrow way: he could not get by.
  laterPlaces: FALLS_PLACES,
  board: { x: -5.2, z: 17.6, yaw: -22 },
  // Beside the path and clear of it: Chuck starts next to her.
  annette: [{ x: -9.4, z: 16.4 }],
  gate: { x: north.moonGate.x, y: north.moonGate.y, z: north.moonGate.z, shot: { eye: [0.6, 7.4, -66], at: [0, 6.6, -84] } },
  beyond: {
    ground: 'northLand',
    water: 'northWater',
    pools: [...north.basins, north.pool],
    gate: north.redGate,
    annette: [[-11.4, -73.2], [-11, -77.6], [-7.4, -77.8], [-3.6, -78.2], [1.7, -80.4]].map(([x, z]) => ({ x, z })),
    board: { x: -14.3, z: -73, yaw: 22 },
    start: { x: -10, z: -71.8, yaw: 160 },
    solids: [{ x: 7.7, z: -74, radius: 1.5 }, { x: north.pagoda[0], z: north.pagoda[1], radius: 2.3 }],
    // The gate opens, over the long bridge, through the keyhole, then down to skim the pools up to the falls, and Annette.
    flight: [
      { eye: [-9.3, 12.6, -6.4], at: [-9.3, 11.8, -14.6], seconds: 0, still: true },
      { eye: [-9.3, 12.3, -10], at: [-9.6, 11.9, -20], seconds: 2.4 },
      { eye: [-10.6, 12.6, -21], at: [-13, 12.8, -40], seconds: 2.2 },
      { eye: [-13.4, 13.7, -41], at: [-8, 13.6, -62], seconds: 2.8 },
      { eye: [-10.6, 15, -48], at: [0, 13, -84], seconds: 2.0 },
      { eye: [2, 6.4, -44], at: [0, 6, -70], seconds: 3.0 },
      { eye: [-1.8, 3.9, -52], at: [0, 5.2, -72], seconds: 1.9 },
      { eye: [-2.8, 5.0, -62], at: [1.4, 9, -82], seconds: 2.2 },
      { eye: [-2, 5.8, -69.5], at: [4, 13, -84], seconds: 2.2 },
      { eye: [-2.6, 7, -65.4], at: [-11.4, 5, -73.2], seconds: 2.8, still: true },
    ],
    // Further back than in the village, and turned towards the pools: from the west side they, and most of the letters, lie to the right.
    views: {
      begins: -17,
      places: [
        { x: -9.4, z: -17, turn: 0, distance: 12, tilt: 40 },
        { x: -11.5, z: -28, turn: 0, distance: 13, tilt: 34, lookHeight: 1.4 },
        { x: -13.2, z: -37, turn: 6, distance: 15, tilt: 38 },
        { x: -13.4, z: -42, turn: 14, distance: 16, tilt: 42, aside: [0, -1.5] },
        { x: -16.3, z: -46.6, turn: 24, distance: 17, tilt: 40, aside: [1.5, -1.5] },
        { x: -19.8, z: -54, turn: 22, distance: 18, tilt: 41, aside: [2.5, -0.5] },
        { x: -18.4, z: -65, turn: 32, distance: 18.5, tilt: 41, aside: [3, 0] },
        { x: -12.6, z: -66.4, turn: 36, distance: 19.5, tilt: 43, aside: [3.5, 1] },
        { x: -11, z: -71.5, turn: 38, distance: 20.5, tilt: 44, aside: [3, 2] },
        { x: -11.4, z: -78, turn: 28, distance: 19, tilt: 40, aside: [3, 1.5] },
        { x: -11.6, z: -60, turn: 18, distance: 18.5, tilt: 43, aside: [2, 0] },
        // From above: the rock with the tunnel stands right behind him.
        { x: -11.7, z: -57.4, turn: -24, distance: 16, tilt: 58 },
        { x: -11.6, z: -53, turn: -42, distance: 15, tilt: 62 },
        { x: 0.4, z: -58.6, turn: 0, distance: 18.5, tilt: 40 },
        { x: -6.6, z: -52, turn: -6, distance: 17, tilt: 48 },
        // Keyhole Rock stands south-west of him: seen from over the river.
        { x: -6.4, z: -46.8, turn: -28, distance: 16, tilt: 56 },
        { x: -5.6, z: -41.6, turn: -28, distance: 15.5, tilt: 60 },
        { x: -1, z: -70.6, turn: 6, distance: 19, tilt: 38 },
        { x: 0, z: -81, turn: 0, distance: 18, tilt: 25, lookHeight: 2.6 },
        { x: 9.4, z: -70.4, turn: 0, distance: 18, tilt: 40 },
        { x: 18.6, z: -72.6, turn: -8, distance: 17.5, tilt: 40, aside: [-1.5, 0] },
        { x: 10, z: -64, turn: 0, distance: 18, tilt: 43 },
        { x: 16, z: -56, turn: -4, distance: 18, tilt: 44, aside: [-1.5, 0] },
        { x: 9, z: -51, turn: 0, distance: 17, tilt: 47 },
        { x: 14, z: -46.6, turn: 22, distance: 15.5, tilt: 58, aside: [-1, 0] },
        // The cliff at his back leaves room only from the side.
        { x: 15.8, z: -43.2, turn: 44, distance: 16, tilt: 56 },
        { x: 7.8, z: -42, turn: 6, distance: 15.5, tilt: 58, aside: [-1, -1] },
      ],
    },
  },
  // The whole gorge, the windmill and the red gate beside it, along the rope bridge to the cottage, down under Moon Rock, up the river, and Chuck.
  tour: [
    { eye: [6, 26, 40], at: [2, 2, 0], seconds: 0 },
    { eye: [-5, 14.5, 3], at: [-11.4, 12.2, -13], seconds: 3.2 },
    { eye: [-1, 14.6, 1], at: [2, 9.6, -14], seconds: 1.9 },
    { eye: [13, 14.5, 1], at: [10, 11.4, -12.5], seconds: 2.1 },
    { eye: [22.2, 4.6, 5.2], at: [23, 1.7, -3], seconds: 2.4 },
    // Up over the copse, not through it.
    { eye: [19, 13, 9.5], at: [14, 1.5, 1], seconds: 1.7 },
    { eye: [12, 8, 21.5], at: [5.6, 0.8, 8], seconds: 1.7 },
  ],
  bounds: { ...gorge.bounds, north: north.bounds.north },
  house: { model: 'hut', x: gorge.hut.x, y: top + 0.12, z: gorge.hut.z, halfWidth: gorge.hut.halfWidth, halfDepth: gorge.hut.halfDepth, door: [gorge.hut.door[0], gorge.hut.door[1]] },
  lookouts: [
    { name: 'arriving', west: -10, east: -6, north: 16, south: 20, rest: Infinity, shot: { distance: 14, pitch: 8 * DEG, lookHeight: 5 } },
    { name: 'under Mill Rock', west: -9.6, east: -4.4, north: 1.2, south: 5.6, seconds: 2.8, lookUp: true, shot: { distance: 12.5, pitch: 1 * DEG, lookHeight: 4.5 } },
    { name: 'the windmill', west: -16.6, east: -9.4, north: -14, south: -7.4, seconds: 2.8, lookUp: true, shot: { distance: 11, pitch: 2 * DEG, lookHeight: 4 } },
    { name: 'the red gate', west: -11.4, east: -7.2, north: -14.3, south: -11.6, shot: { distance: 9.5, pitch: 7 * DEG, lookHeight: 2 } },
    { name: 'the long bridge', west: -13.6, east: -8.4, north: -34, south: -16.4, shot: { distance: 10, pitch: 12 * DEG, lookHeight: 1.8 } },
    { name: 'the footbridge', west: 1.6, east: 7.8, north: 4.8, south: 7.3, shot: { distance: 13, pitch: 9 * DEG, lookHeight: 4 } },
    { name: 'the rope bridge', west: -5.8, east: 4.4, north: -12.6, south: -9.8, shot: { distance: 15, pitch: 17 * DEG, lookHeight: 0.6 } },
  ],
  slides: [gorge.slide, north.slide],
};
