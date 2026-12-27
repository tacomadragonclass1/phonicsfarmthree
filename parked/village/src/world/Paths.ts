import * as THREE from 'three';
import { createPaintedMaterial } from '../assets/look/PaintedMaterial';

export interface PathPoint {
  x: number;
  z: number;
}

/** What a path is made of. Default dirt. */
export type PathSurface = 'dirt' | 'cobble';

export interface PathSpec {
  surface?: PathSurface;
  width: number;
  points: readonly PathPoint[];
}

export interface PatchSpec {
  surface?: PathSurface;
  x: number;
  z: number;
  radius: number;
}

export type GroundY = (x: number, z: number) => number;

/** How far above the ground the dirt is drawn, so it never fights the grass for depth. */
export const PATH_LIFT = 0.05;
/** Distance between cross-sections along a path, and vertices across each one. */
const STEP = 0.5;
const ACROSS = 5;
const PATCH_RINGS = 6;
const PATCH_SEGMENTS = 48;
/** Metres of path one repeat of the texture covers. */
const TEXTURE_LENGTH = 2;

interface Builder {
  positions: number[];
  uvs: number[];
  indices: number[];
}

/**
 * A ribbon along a smooth curve through `points`, draped on the ground. Both ends
 * are rounded, so a path that stops at a door ends like a path and not like a cut.
 */
function addPath(out: Builder, path: PathSpec, groundY: GroundY): void {
  if (path.points.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(
    path.points.map((point) => new THREE.Vector3(point.x, 0, point.z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const rows = Math.max(2, Math.ceil(length / STEP));
  const centres = curve.getSpacedPoints(rows);
  const half = path.width / 2;
  const first = out.positions.length / 3;

  for (let row = 0; row <= rows; row++) {
    const here = centres[row];
    const before = centres[Math.max(0, row - 1)];
    const after = centres[Math.min(rows, row + 1)];
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    const span = Math.hypot(dx, dz) || 1;
    // Across the path: the direction of travel turned a quarter turn about Y.
    const sideX = dz / span;
    const sideZ = -dx / span;

    const along = (row / rows) * length;
    const fromEnd = Math.min(along, length - along);
    // A semicircle: full width once a half-width in from the end.
    const taper = fromEnd >= half ? 1 : Math.sqrt(Math.max(0, 1 - (1 - fromEnd / half) ** 2));

    for (let column = 0; column < ACROSS; column++) {
      const t = column / (ACROSS - 1);
      const offset = (t - 0.5) * path.width * taper;
      const x = here.x + sideX * offset;
      const z = here.z + sideZ * offset;
      out.positions.push(x, groundY(x, z) + PATH_LIFT, z);
      out.uvs.push(t, along / TEXTURE_LENGTH);
    }
  }

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < ACROSS - 1; column++) {
      const a = first + row * ACROSS + column;
      const b = a + 1;
      const c = a + ACROSS;
      const d = c + 1;
      // Wound so the face points up: columns run to the right of the direction of travel.
      out.indices.push(a, c, b, b, c, d);
    }
  }
}

/** A disc draped on the ground. u runs 0.5 at the centre to 1 at the rim, so the rim is the soft edge. */
function addPatch(out: Builder, patch: PatchSpec, groundY: GroundY): void {
  const first = out.positions.length / 3;
  out.positions.push(patch.x, groundY(patch.x, patch.z) + PATH_LIFT, patch.z);
  out.uvs.push(0.5, 0);

  for (let ring = 1; ring <= PATCH_RINGS; ring++) {
    const radius = (ring / PATCH_RINGS) * patch.radius;
    for (let segment = 0; segment <= PATCH_SEGMENTS; segment++) {
      const angle = (segment / PATCH_SEGMENTS) * Math.PI * 2;
      const x = patch.x + Math.sin(angle) * radius;
      const z = patch.z + Math.cos(angle) * radius;
      out.positions.push(x, groundY(x, z) + PATH_LIFT, z);
      // v is measured along the rim so the edge grain is the same size as a path's.
      out.uvs.push(0.5 + 0.5 * (ring / PATCH_RINGS), (angle * patch.radius) / TEXTURE_LENGTH);
    }
  }

  const ringStart = (ring: number): number => first + 1 + (ring - 1) * (PATCH_SEGMENTS + 1);
  for (let segment = 0; segment < PATCH_SEGMENTS; segment++) {
    out.indices.push(first, ringStart(1) + segment, ringStart(1) + segment + 1);
  }
  for (let ring = 1; ring < PATCH_RINGS; ring++) {
    for (let segment = 0; segment < PATCH_SEGMENTS; segment++) {
      const a = ringStart(ring) + segment;
      const b = a + 1;
      const c = ringStart(ring + 1) + segment;
      const d = c + 1;
      out.indices.push(a, c, b, b, c, d);
    }
  }
}

/** Where a paved circle's field of cobbles stops and its border of edging stones begins. */
const PAVED_FIELD = 0.8;

/**
 * The middle of a paved circle: a disc mapped flat from above, so the cobbles lie in
 * straight staggered rows instead of being pulled into spokes round the centre.
 */
function addFlatDisc(out: Builder, patch: PatchSpec, groundY: GroundY): void {
  const first = out.positions.length / 3;
  const radius = patch.radius * (PAVED_FIELD + 0.03); // tucked just under the border
  const place = (x: number, z: number): void => {
    out.positions.push(x, groundY(x, z) + PATH_LIFT, z);
    out.uvs.push(x / TEXTURE_LENGTH, z / TEXTURE_LENGTH);
  };
  place(patch.x, patch.z);
  for (let ring = 1; ring <= PATCH_RINGS; ring++) {
    for (let segment = 0; segment <= PATCH_SEGMENTS; segment++) {
      const angle = (segment / PATCH_SEGMENTS) * Math.PI * 2;
      const r = (ring / PATCH_RINGS) * radius;
      place(patch.x + Math.sin(angle) * r, patch.z + Math.cos(angle) * r);
    }
  }
  const ringStart = (ring: number): number => first + 1 + (ring - 1) * (PATCH_SEGMENTS + 1);
  for (let segment = 0; segment < PATCH_SEGMENTS; segment++) {
    out.indices.push(first, ringStart(1) + segment, ringStart(1) + segment + 1);
  }
  for (let ring = 1; ring < PATCH_RINGS; ring++) {
    for (let segment = 0; segment < PATCH_SEGMENTS; segment++) {
      const a = ringStart(ring) + segment;
      const c = ringStart(ring + 1) + segment;
      out.indices.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
}

/** The border of a paved circle: one band of edging stones set round the rim, ragged on the outside. */
function addBorder(out: Builder, patch: PatchSpec, groundY: GroundY): void {
  const first = out.positions.length / 3;
  const bands = 2;
  for (let band = 0; band <= bands; band++) {
    const t = band / bands;
    const radius = patch.radius * (PAVED_FIELD + (1 - PAVED_FIELD) * t);
    for (let segment = 0; segment <= PATCH_SEGMENTS; segment++) {
      const angle = (segment / PATCH_SEGMENTS) * Math.PI * 2;
      const x = patch.x + Math.sin(angle) * radius;
      const z = patch.z + Math.cos(angle) * radius;
      out.positions.push(x, groundY(x, z) + PATH_LIFT, z);
      // The last stone and a half of the texture's width: a whole stone, then the broken edge.
      out.uvs.push(0.7 + 0.3 * t, (angle * patch.radius) / TEXTURE_LENGTH);
    }
  }
  for (let band = 0; band < bands; band++) {
    for (let segment = 0; segment < PATCH_SEGMENTS; segment++) {
      const a = first + band * (PATCH_SEGMENTS + 1) + segment;
      const c = a + PATCH_SEGMENTS + 1;
      out.indices.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
}

function finish(out: Builder): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uvs, 2));
  geometry.setIndex(out.indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Paved paths, plus the border of every paved circle. */
export function buildCobbleGeometry(paths: readonly PathSpec[], patches: readonly PatchSpec[], groundY: GroundY): THREE.BufferGeometry {
  const out: Builder = { positions: [], uvs: [], indices: [] };
  for (const path of paths) addPath(out, path, groundY);
  for (const patch of patches) addBorder(out, patch, groundY);
  return finish(out);
}

/** The flat-mapped middles of the paved circles. */
export function buildCobbleFieldGeometry(patches: readonly PatchSpec[], groundY: GroundY): THREE.BufferGeometry {
  const out: Builder = { positions: [], uvs: [], indices: [] };
  for (const patch of patches) addFlatDisc(out, patch, groundY);
  return finish(out);
}

export function buildPathGeometry(
  paths: readonly PathSpec[],
  patches: readonly PatchSpec[],
  groundY: GroundY,
): THREE.BufferGeometry {
  const out: Builder = { positions: [], uvs: [], indices: [] };
  for (const path of paths) addPath(out, path, groundY);
  for (const patch of patches) addPatch(out, patch, groundY);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uvs, 2));
  geometry.setIndex(out.indices);
  geometry.computeVertexNormals();
  return geometry;
}

function hash(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** Smooth noise along the edge, so the rim wanders instead of sparkling. */
const EDGE_PERIODS = 8;
function periodicEdgeNoise(v: number): number {
  const cell = Math.floor(v);
  const f = v - cell;
  const eased = f * f * (3 - 2 * f);
  return hash(cell % EDGE_PERIODS, 7) * (1 - eased) + hash((cell + 1) % EDGE_PERIODS, 7) * eased;
}

/**
 * Packed earth: warm brown with a little speckle, opaque in the middle and fading
 * out through a wandering edge at u = 0 and u = 1. Repeats along v.
 */
export function createPathTexture(size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    // Whole periods fit in the texture, so the edge is seamless where it repeats.
    const wander = 0.03 + 0.07 * periodicEdgeNoise((y / size) * EDGE_PERIODS);
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const edge = Math.min(u, 1 - u);
      const alpha = Math.min(1, Math.max(0, (edge - wander) / 0.05));
      const speckle = hash(x, y);
      const shade = 0.92 + 0.14 * speckle + (speckle > 0.965 ? 0.12 : 0);
      const i = (y * size + x) * 4;
      data[i] = Math.min(255, Math.round(168 * shade));
      data[i + 1] = Math.min(255, Math.round(122 * shade));
      data[i + 2] = Math.min(255, Math.round(78 * shade));
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Cobbles: rounded grey stones in staggered rows with dark joints, five across the
 * path. The edge is ragged because whole stones are missing from it, not because it
 * fades. Repeats along v.
 */
export function createCobbleTexture(size = 128, solid = false): THREE.DataTexture {
  const across = 5;
  const along = 6;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const rowPosition = ((y + 0.5) / size) * along;
    const row = Math.floor(rowPosition);
    const fy = rowPosition - row;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const columnPosition = u * across + (row % 2 === 1 ? 0.5 : 0);
      const column = Math.floor(columnPosition);
      const fx = columnPosition - column;
      // Where this stone's middle is across the path: stones out at the edge come and go.
      const centre = (column + 0.5 - (row % 2 === 1 ? 0.5 : 0)) / across;
      const fromEdge = Math.min(centre, 1 - centre);
      const present = solid || fromEdge > 0.16 || (fromEdge > 0.03 && hash(column * 3 + 1, row * 5 + 2) > 0.45);
      const inStone = ((Math.abs(fx - 0.5) / 0.45) ** 4 + (Math.abs(fy - 0.5) / 0.43) ** 4) < 1;

      const i = (y * size + x) * 4;
      if (!present || (!solid && Math.min(u, 1 - u) < 0.02)) {
        data[i + 3] = 0;
        continue;
      }
      if (inStone) {
        const tone = 0.84 + 0.3 * hash(column + 11, row + 3);
        const warm = 0.06 * (hash(column + 5, row + 17) - 0.5);
        // Lit from the top left, like a pressed pebble.
        const dome = 1.06 - 0.22 * ((fx - 0.42) ** 2 + (fy - 0.42) ** 2) * 4;
        data[i] = Math.min(255, Math.round(172 * tone * dome * (1 + warm)));
        data[i + 1] = Math.min(255, Math.round(166 * tone * dome));
        data[i + 2] = Math.min(255, Math.round(154 * tone * dome * (1 - warm)));
      } else {
        data[i] = 104;
        data[i + 1] = 92;
        data[i + 2] = 78;
      }
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  // The solid kind tiles both ways (a field of cobbles); the edged kind runs along a path.
  texture.wrapS = solid ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function surfaceMesh(name: string, texture: THREE.Texture, geometry: THREE.BufferGeometry, order: number): THREE.Mesh {
  const material = createPaintedMaterial(texture);
  material.transparent = true;
  // It lies on the ground: it must not hide what stands on it, nor fight the grass.
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = order;
  return mesh;
}

/**
 * Every path and patch, in the game's painted look, drawn over the grass: one mesh
 * for the dirt and one for the cobbles, under a group named "Paths". Cobbles are
 * drawn after dirt, so where a lane meets a paved street the paving wins.
 */
export function buildPathMesh(
  paths: readonly PathSpec[],
  patches: readonly PatchSpec[],
  groundY: GroundY,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Paths';
  const of = (surface: PathSurface) => buildPathGeometry(
    paths.filter((path) => (path.surface ?? 'dirt') === surface),
    patches.filter((patch) => (patch.surface ?? 'dirt') === surface),
    groundY,
  );
  const paved = (surface: PathSurface | undefined): boolean => (surface ?? 'dirt') === 'cobble';
  const pavedPatches = patches.filter((patch) => paved(patch.surface));
  group.add(surfaceMesh('PathsDirt', createPathTexture(), of('dirt'), -3));
  group.add(surfaceMesh('PathsCobbleField', createCobbleTexture(128, true), buildCobbleFieldGeometry(pavedPatches, groundY), -2));
  group.add(surfaceMesh(
    'PathsCobble',
    createCobbleTexture(),
    buildCobbleGeometry(paths.filter((path) => paved(path.surface)), pavedPatches, groundY),
    -1,
  ));
  return group;
}
