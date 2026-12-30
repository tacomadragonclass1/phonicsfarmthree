import * as THREE from 'three';

/** Side of one culled square of grass, metres. */
const TILE = 8;

export interface RugRing {
  /** Tufts are placed between these distances from the centre. */
  from: number;
  to: number;
  /** Tufts per square metre. */
  density: number;
  scale: number;
  /** Use the cheap tuft. */
  far: boolean;
}

/** Thick underfoot; fewer, bigger and simpler tufts further out, where nobody can count them. */
export const RUG_RINGS: readonly RugRing[] = [
  { from: 0, to: 15, density: 8, scale: 1.12, far: false },
  { from: 15, to: 27, density: 3, scale: 1.6, far: true },
  { from: 27, to: 46, density: 0.8, scale: 2.2, far: true },
];

/** A wide place seen from the walking camera: the same all over, so no ring shows as Chuck walks. */
export const EVEN_RUG: readonly RugRing[] = [{ from: 0, to: 45, density: 3.2, scale: 1.45, far: true }];

export interface Tuft {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  colour: [number, number, number];
  far: boolean;
}

/** Small seeded generator: the rug must be the same on every load. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth blotches in about -1..1. */
function drift(x: number, z: number): number {
  return (Math.sin(x * 0.43 + 1.7 * Math.sin(z * 0.21)) + Math.sin(z * 0.51 + 1.3 * Math.sin(x * 0.29 + 2))) / 2;
}

/** Tufts grow in clumps: stretches of big ones among small ones, never one even height. */
function tuftSize(x: number, z: number, random: () => number): number {
  const clump = 0.5 + 0.5 * drift(x * 3.1 + 5, z * 3.1 - 9);
  return 0.62 + 0.5 * clump * clump + 0.45 * random() * random();
}

/**
 * Scatter tufts evenly over the triangles of the grass mesh, so the rug follows
 * the ground and stops where the ground does: the path needs no mention here.
 * Each tuft takes the ground's own colour where it stands, so the patches painted on
 * the ground in Blender show through the rug. `isCovered` keeps it from growing up through a building.
 */
export function scatterTufts(
  ground: THREE.BufferGeometry,
  isCovered: (x: number, z: number, y: number) => boolean = () => false,
  rings: readonly RugRing[] = RUG_RINGS,
  seed = 7,
): Tuft[] {
  const position = ground.getAttribute('position');
  const paint = ground.getAttribute('color');
  const index = ground.index;
  const random = seededRandom(seed);
  const tufts: Tuft[] = [];
  const count = index ? index.count : position.count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  for (let i = 0; i + 2 < count; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a);
    const bx = position.getX(b) - ax, by = position.getY(b) - ay, bz = position.getZ(b) - az;
    const cx = position.getX(c) - ax, cy = position.getY(c) - ay, cz = position.getZ(c) - az;
    const distance = Math.hypot(ax + (bx + cx) / 3, az + (bz + cz) / 3);
    const ring = rings.find((r) => distance >= r.from && distance < r.to);
    if (!ring) continue;
    // The remainder is a chance of one more, so small triangles still get their share.
    const wanted = (Math.abs(bx * cz - bz * cx) / 2) * ring.density;
    const n = Math.floor(wanted) + (random() < wanted % 1 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      let u = random(), v = random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const x = ax + bx * u + cx * v;
      const z = az + bz * u + cz * v;
      if (isCovered(x, z, ay + by * u + cy * v)) continue;
      const value = 0.965 + 0.07 * random();
      const channel = (p: number, q: number, w: number): number => (p + (q - p) * u + (w - p) * v) * value;
      tufts.push({
        x, y: ay + by * u + cy * v, z,
        // Never turned far from the home camera: edge-on, a leaf fan is only a line.
        yaw: (random() - 0.5) * 1.1,
        scale: ring.scale * tuftSize(x, z, random),
        colour: paint ? [channel(paint.getX(a), paint.getX(b), paint.getX(c)), channel(paint.getY(a), paint.getY(b), paint.getY(c)),
          channel(paint.getZ(a), paint.getZ(b), paint.getZ(c))] : [1, 1, 1],
        far: ring.far,
      });
    }
  }
  return tufts;
}

/** One InstancedMesh per tile, so grass behind the camera costs nothing. */
export function buildRug(tuft: THREE.BufferGeometry, farTuft: THREE.BufferGeometry, material: THREE.Material, tufts: readonly Tuft[]): THREE.Group {
  const tiles = new Map<string, Tuft[]>();
  for (const t of tufts) {
    const key = `${Math.floor(t.x / TILE)},${Math.floor(t.z / TILE)}${t.far ? ' far' : ''}`;
    const tile = tiles.get(key);
    if (tile) tile.push(t);
    else tiles.set(key, [t]);
  }
  const group = new THREE.Group();
  group.name = 'grassRug';
  const node = new THREE.Object3D();
  const colour = new THREE.Color();
  for (const [key, tile] of tiles) {
    const mesh = new THREE.InstancedMesh(tile[0].far ? farTuft : tuft, material, tile.length);
    mesh.name = `rug ${key}`;
    tile.forEach((t, i) => {
      node.position.set(t.x, t.y, t.z);
      node.rotation.set(0, t.yaw, 0);
      node.scale.set(t.scale, t.scale, t.scale);
      node.updateMatrix();
      mesh.setMatrixAt(i, node.matrix);
      mesh.setColorAt(i, colour.setRGB(t.colour[0], t.colour[1], t.colour[2]));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}
