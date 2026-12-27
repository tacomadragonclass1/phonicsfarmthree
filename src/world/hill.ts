import type { Placement, ScenePlan } from './scenePlan';
import hill from './hill.json';

/**
 * PHONEME VILLAGE AND CVC LAND, on a hillside. Uphill is away from the camera, so each
 * level stands above the last on the screen. One road zigzags up through all of them.
 * The ground's shape (levels, banks, roads) is hill.json.
 *
 *   top      CVC LAND        the word clearing
 *   level 3  the KNOLL (windmill), the WORKYARD, the GROVE; the gate to CVC Land
 *   level 2  MARKET STREET: bakery, bookshop, clock house, flower shop; COTTAGE LANE to the west
 *   level 1  THE GREEN with the bell; THE FARM to the east
 *   bottom   the welcome circle, THE ORCHARD to the west, THE POND to the east
 *
 * STAND-INS: until its own model is built, every building here is the cottage.
 */
const house = (id: string, x: number, z: number, yaw = 0, scale = 1): Placement => ({ id, model: 'cottage', x, z, yaw, scale });
const pine = (x: number, z: number, scale = 1): Placement => ({ id: `pine ${x},${z}`, model: 'tree', x, z, yaw: (x * 47 + z * 31) % 360, scale });
const bush = (x: number, z: number, scale = 1): Placement => ({ id: `bush ${x},${z}`, model: 'bush', x, z, yaw: (x * 53) % 360, scale });
const gold = (x: number, z: number, scale = 1): Placement => ({ id: `gold ${x},${z}`, model: 'bushYellow', x, z, yaw: (z * 41) % 360, scale });
const rock = (x: number, z: number, scale = 1): Placement => ({ id: `rock ${x},${z}`, model: 'rock', x, z, yaw: (x * 29) % 60 - 30, scale });

export const HILL: ScenePlan = {
  ground: 'hillGround',
  placements: [
    // Level 2, Market Street: fronts face the road and the camera.
    house('bakery', -7.2, -10.6, 6),
    house('bookshop', -1.6, -10.9),
    house('clock house', 4, -10.9),
    house('flower shop', 9.6, -10.4, -6),
    house('cottage', -21.5, -9.6, 14),
    // Level 3.
    house('windmill', -7.5, -25.8, 8, 1.15),
    house('workshop', 1.6, -26),

    // Stone showing through the banks: what makes a step look like a step.
    ...([[-22, 12.6, 2.2], [-17.6, 12.2, 1.7], [4.6, 12.4, 2.3], [8.4, 12.8, 1.7], [15, 13.6, 2.2], [21, 13.2, 1.8],
      [-19, 0.4, 2.2], [-11.6, 1, 2], [-7.8, 0.2, 1.5], [1.4, -0.4, 2.2], [23.6, 0.6, 2.1],
      [-3.4, -14.4, 2.1], [1.2, -15, 1.6], [7.4, -15.4, 2.2], [14.4, -15.4, 1.8], [21.6, -14.8, 2.1], [-25, -14.6, 2],
      [-20, -30.4, 2.1], [-10.4, -30.8, 1.8], [-4, -30.2, 2.2], [3.4, -30.4, 1.7], [24, -30.6, 2]] as const).map(([x, z, scale]) => rock(x, z, scale)),

    // The bottom.
    pine(-20, 18, 1.05), pine(-24, 24), pine(22, 17.5, 1.1), pine(19.5, 26, 0.95), pine(25, 22, 1.15),
    bush(-8.4, 27.4), bush(6.6, 26.6, 0.9), gold(4.6, 16.6), gold(-19, 28), bush(15.4, 17.4), rock(-20.6, 21.6, 1.2),
    // The Green and the farm.
    pine(-20, 7.5, 1.1), pine(-24.5, 3.4), pine(23.8, 8.4, 1.05), bush(-7.6, 4.2), gold(-10.6, 9.2, 1.1), bush(-15.8, 3.6, 1.1), bush(5.6, 10.8, 0.85),
    gold(5.2, 1.4, 0.9),
    // Market Street.
    pine(16.4, -11.6), pine(22.8, -9.4, 1.1), pine(-26, -4, 1.05), bush(-11.4, -11.8, 0.95), gold(13.4, -10.8), bush(24.4, -4, 0.9),
    bush(8.6, -15.4, 0.85),
    // Level 3: the Grove is at the east end.
    pine(17.6, -20, 1.1), pine(23, -18.6), pine(21.8, -23.6, 1.15), pine(26, -26, 1.05), bush(18.6, -24, 0.9), pine(-25.4, -24, 1.1), pine(-17, -26.4),
    gold(-13, -25.4), bush(6.4, -26, 0.9), gold(-10.6, -30.4, 0.9),
    // CVC Land.
    pine(-9, -42, 1.1), pine(-14.6, -36.6, 1.05), pine(-22, -40, 1.15), pine(9.4, -44.6), pine(23.6, -40, 1.1), pine(-3.4, -46), bush(-6.8, -36.6), gold(7.4, -42),
  ],
  distantTrees: [
    { x: -34, z: 20, yaw: 40, scale: 1.15 }, { x: -37, z: 6, yaw: 120, scale: 1.25 }, { x: -33, z: -10, yaw: 200, scale: 1.1 },
    { x: -36, z: -26, yaw: 80, scale: 1.3 }, { x: -32, z: -40, yaw: 10, scale: 1.2 }, { x: 33, z: 15, yaw: 300, scale: 1.2 },
    { x: 37, z: 0, yaw: 60, scale: 1.3 }, { x: 33, z: -14, yaw: 150, scale: 1.1 }, { x: 36, z: -30, yaw: 220, scale: 1.25 },
    { x: 32, z: -44, yaw: 20, scale: 1.2 }, { x: -18, z: -54, yaw: 90, scale: 1.2 }, { x: -6, z: -58, yaw: 180, scale: 1.3 },
    { x: 8, z: -55, yaw: 270, scale: 1.15 }, { x: 20, z: -57, yaw: 330, scale: 1.3 },
  ],
  start: { x: 0, z: 25, yaw: 24 },
  letter: { letter: 'm', x: 1.9, z: 24.2 },
  bounds: hill.bounds,
  evenGrass: true,
};
