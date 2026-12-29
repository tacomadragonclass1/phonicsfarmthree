import lake from './lake.json';

export interface Spot { x: number; z: number; r: number }
export interface Place { x: number; y: number; z: number }

const SAMPLES = 150;
/** Metres from his neck to the end of his tail, as modelled. */
export const LENGTH = 46;

/** One smooth value through all of these, `u` from 0 to 1. */
function through(values: readonly number[], u: number): number {
  const at = (i: number): number => values[Math.max(0, Math.min(values.length - 1, i))];
  const along = u * (values.length - 1);
  const k = Math.min(Math.floor(along), values.length - 2), t = along - k;
  const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
}

/** His back as he sleeps, from tail to neck: places and half-widths. */
export const BACK: readonly Spot[] = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const part = (key: 0 | 1 | 2): number => through(lake.sleeper.map((point) => point[key]), i / SAMPLES);
  return { x: part(0), z: part(1), r: part(2) };
});
/** Middle of his head. */
export const HEAD: Spot = BACK[SAMPLES];

/** Points along a way, one every STEP metres. */
const STEP = 0.25;
function paced(points: readonly Place[]): Place[] {
  const out = [points[0]];
  let left = STEP;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    let at = left;
    for (; at <= long; at += STEP) out.push({ x: a.x + ((b.x - a.x) * at) / long, y: a.y + ((b.y - a.y) * at) / long, z: a.z + ((b.z - a.z) * at) / long });
    left = at - long;
  }
  return out;
}

/** Where he goes round for good once he is free: along the south side to the west, back along the north side, arching over the stepping stones each time. */
const LOOP = { reach: 10.5, north: 4.4, south: 9.6 } as const;
const ARCH = { height: 5.3, flat: 4.2, foot: 9.2 } as const;
const LOW = -1.0;
const smooth = (from: number, to: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

function round(): Place[] {
  const { reach, north, south } = LOOP, turn = (south - north) / 2, middle = (south + north) / 2;
  const points: Place[] = [];
  const add = (x: number, z: number): void => { points.push({ x, z, y: lake.water + LOW + (ARCH.height - LOW) * (1 - smooth(ARCH.flat, ARCH.foot, Math.abs(x))) }); };
  for (let i = 0; i < 60; i++) add(-reach - turn * Math.sin((Math.PI * i) / 60), middle + turn * Math.cos((Math.PI * i) / 60));
  for (let i = 0; i < 160; i++) add(-reach + (2 * reach * i) / 160, north);
  for (let i = 0; i < 60; i++) add(reach + turn * Math.sin((Math.PI * i) / 60), middle - turn * Math.cos((Math.PI * i) / 60));
  for (let i = 0; i <= 160; i++) add(reach - (2 * reach * i) / 160, south);
  return points;
}

const ring = paced(round());
const swim = [...BACK.map(({ x, z }) => ({ x, z, y: lake.water - 1.2 })).filter((_, i) => i % 6 === 0), ...lake.swim.map(([x, z, h]) => ({ x, z, y: lake.water + h })), ring[0], ring[6]];
const way = paced(Array.from({ length: 1600 }, (_, i) => {
  const u = (i / 1600) * ((swim.length - 2) / (swim.length - 1));
  return { x: through(swim.map((p) => p.x), u), y: through(swim.map((p) => p.y), u), z: through(swim.map((p) => p.z), u) };
}));

/** Metres along his way at which his head lies asleep, and at which the round begins that never ends. */
export const ASLEEP = nearestTo(HEAD);
export const ROUND_FROM = (way.length - 1) * STEP;

function nearestTo({ x, z }: Spot): number {
  let best = 0;
  // Only the first part: he comes past the same place again later.
  for (let i = 0; i < way.length / 2; i++) if (Math.hypot(way[i].x - x, way[i].z - z) < Math.hypot(way[best].x - x, way[best].z - z)) best = i;
  return best * STEP;
}

/** A place on his way, this many metres along. */
export function wayAt(metres: number, out: Place): Place {
  const early = metres < ROUND_FROM;
  const at = Math.max(0, early ? metres : metres - ROUND_FROM) / STEP;
  const i = Math.floor(at), t = at - i;
  const a = early ? way[i] : ring[i % ring.length], b = early ? way[Math.min(i + 1, way.length - 1)] : ring[(i + 1) % ring.length];
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  return out;
}
