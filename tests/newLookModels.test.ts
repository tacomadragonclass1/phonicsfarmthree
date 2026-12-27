import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODELS, allUrls, type ModelId } from '../src/assets/manifest';

interface Accessor { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }
interface Gltf {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
  animations?: { name: string }[];
}

/** Reads the exported file itself, so nothing three.js might repair can hide a bad export. */
function openGlb(id: ModelId): { json: Gltf; floats(accessor: number): number[][]; indices(accessor: number): number[] } {
  const file = readFileSync(`public/${MODELS[id].url}`);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as Gltf;
  const start = 20 + jsonLength + 8;
  const width: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  return {
    json,
    floats(index) {
      const a = json.accessors[index];
      expect(a.componentType).toBe(5126);
      const view = json.bufferViews[a.bufferView];
      const n = width[a.type];
      const base = start + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
      const stride = view.byteStride ?? n * 4;
      return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, k) => file.readFloatLE(base + i * stride + k * 4)));
    },
    indices(index) {
      const a = json.accessors[index];
      const base = start + (json.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
      return Array.from({ length: a.count }, (_, i) => a.componentType === 5125 ? file.readUInt32LE(base + i * 4)
        : a.componentType === 5123 ? file.readUInt16LE(base + i * 2) : file[base + i]);
    },
  };
}

const sub = (a: number[], b: number[]): number[] => a.map((v, i) => v - b[i]);
const dot = (a: number[], b: number[]): number => a.reduce((sum, v, i) => sum + v * b[i], 0);
const unit = (a: number[]): number[] => a.map((v) => v / (Math.hypot(...a) || 1));
const cross = (a: number[], b: number[]): number[] =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

describe('new-look models', () => {
  it('has every file the manifest names', () => {
    for (const url of allUrls()) expect(existsSync(`public/${url}`), url).toBe(true);
  });

  it.each(Object.keys(MODELS) as ModelId[])('%s carries sun and shade colours, normals and its clips', (id) => {
    const { json } = openGlb(id);
    for (const mesh of json.meshes) {
      for (const primitive of mesh.primitives) {
        expect(Object.keys(primitive.attributes)).toEqual(expect.arrayContaining(['POSITION', 'NORMAL', 'COLOR_0', '_SHADE']));
      }
    }
    expect((json.animations ?? []).map((a) => a.name)).toEqual(expect.arrayContaining([...MODELS[id].clips]));
  });

  it('keeps the bush leaves on the normals of their ball, not of their own flat card', () => {
    // Centres and sizes from BUSH_CLUMPS in make_models.py, turned from Blender's axes to the game's.
    const balls = [[0, 0.66, -0.05], [-0.58, 0.52, -0.05], [0.6, 0.5, 0.02], [0.08, 0.5, 0.34], [-0.16, 0.56, -0.42]];
    const glb = openGlb('bush');
    const { attributes, indices } = glb.json.meshes[0].primitives[0];
    const position = glb.floats(attributes.POSITION);
    const normal = glb.floats(attributes.NORMAL);

    const onBall = normal.filter((n, i) => balls.some((c) => {
      const out = unit(sub(position[i], c));
      return dot(n, unit([out[0], out[1] + 0.12, out[2]])) > 0.97;
    }));
    expect(onBall.length / normal.length).toBeGreaterThan(0.95);

    // A re-flattened export would make every corner agree with its triangle.
    const index = glb.indices(indices);
    let bent = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      const flat = unit(cross(sub(position[b], position[a]), sub(position[c], position[a])));
      if (Math.abs(dot(flat, normal[a])) < 0.97) bent++;
    }
    expect(bent / (index.length / 3)).toBeGreaterThan(0.4);
  });
});
