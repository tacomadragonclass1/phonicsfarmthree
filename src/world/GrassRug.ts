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
}

/** Thick underfoot; fewer and bigger tufts further out, where nobody can count them. */
export const RUG_RINGS: readonly RugRing[] = [
  { from: 0, to: 15, density: 11, scale: 1 },
  { from: 15, to: 27, density: 2.6, scale: 1.9 },
  { from: 27, to: 46, density: 0.7, scale: 3.4 },
];

export interface Tuft {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  colour: [number, number, number];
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

/** Multipliers on the tuft's own colours: a warm-to-cool drift, and a few fresh bright patches. */
function tuftColour(x: number, z: number, random: () => number): [number, number, number] {
  const d = drift(x, z);
  const value = 0.97 + 0.06 * random();
  if (drift(x * 1.7 + 31, z * 1.7 - 12) > 0.80) return [1.0 * value, 1.2 * value, 0.62 * value];
  return [(1 + 0.09 * d) * value, (1 + 0.015 * d) * value, (1 + 0.15 * d) * value];
}

/**
 * Scatter tufts evenly over the triangles of the grass mesh, so the rug follows
 * the ground and stops where the ground does: the path needs no mention here.
 */
export function scatterTufts(ground: THREE.BufferGeometry, rings: readonly RugRing[] = RUG_RINGS, seed = 7): Tuft[] {
  const position = ground.getAttribute('position');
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
      tufts.push({
        x, y: ay + by * u + cy * v, z,
        yaw: random() * Math.PI * 2,
        scale: ring.scale * (0.85 + 0.35 * random()),
        colour: tuftColour(x, z, random),
      });
    }
  }
  return tufts;
}

/** One InstancedMesh per tile, so grass behind the camera costs nothing. */
export function buildRug(tuft: THREE.BufferGeometry, material: THREE.Material, tufts: readonly Tuft[]): THREE.Group {
  const tiles = new Map<string, Tuft[]>();
  for (const t of tufts) {
    const key = `${Math.floor(t.x / TILE)},${Math.floor(t.z / TILE)}`;
    const tile = tiles.get(key);
    if (tile) tile.push(t);
    else tiles.set(key, [t]);
  }
  const group = new THREE.Group();
  group.name = 'grassRug';
  const node = new THREE.Object3D();
  const colour = new THREE.Color();
  for (const [key, tile] of tiles) {
    const mesh = new THREE.InstancedMesh(tuft, material, tile.length);
    mesh.name = `rug ${key}`;
    tile.forEach((t, i) => {
      node.position.set(t.x, t.y, t.z);
      node.rotation.set(0, t.yaw, 0);
      node.scale.set(t.scale, t.scale * 0.9, t.scale);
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
