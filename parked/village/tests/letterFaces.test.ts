import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  LetterTextureCache,
  loadLetterFont,
  type CanvasLike,
  type Ctx2DLike,
} from '../src/world/LetterTexture';
import { FACE_NAMES, LetterFaces, projectFaceUv } from '../src/world/LetterFaces';

interface DrawCall {
  text: string;
  x: number;
  y: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  fillStyle: string;
}

class FakeCtx implements Ctx2DLike {
  font = '';
  textAlign: CanvasTextAlign = 'start';
  textBaseline: CanvasTextBaseline = 'alphabetic';
  fillStyle = '';
  globalAlpha = 1;

  fillRect(_x: number, _y: number, _width: number, _height: number): void {}
  readonly calls: DrawCall[] = [];

  fillText(text: string, x: number, y: number): void {
    // Snapshot the state at draw time, not the values set afterwards.
    this.calls.push({
      text,
      x,
      y,
      font: this.font,
      textAlign: this.textAlign,
      textBaseline: this.textBaseline,
      fillStyle: this.fillStyle,
    });
  }
}

class FakeCanvas implements CanvasLike {
  readonly ctx = new FakeCtx();

  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  getContext(type: '2d'): Ctx2DLike | null {
    return type === '2d' ? this.ctx : null;
  }
}

/** A cache plus the canvases it made, so the test can read what was drawn. */
function fakeCache(): { cache: LetterTextureCache; canvases: FakeCanvas[] } {
  const canvases: FakeCanvas[] = [];
  const cache = new LetterTextureCache({
    createCanvas: (size) => {
      const canvas = new FakeCanvas(size, size);
      canvases.push(canvas);
      return canvas;
    },
  });
  return { cache, canvases };
}

function callFor(canvases: FakeCanvas[], letter: string): DrawCall {
  // The ink is drawn last, over its pale lip.
  const call = canvases.flatMap((c) => c.ctx.calls).reverse().find((c) => c.text === letter);
  if (!call) throw new Error(`no draw recorded for "${letter}"`);
  return call;
}

describe('LetterTextureCache', () => {
  it('returns the same texture for the same letter, whatever the case', () => {
    const { cache } = fakeCache();
    expect(cache.get('a')).toBe(cache.get('A'));
    expect(cache.get('a')).not.toBe(cache.get('b'));
  });

  it('draws once per letter', () => {
    const { cache, canvases } = fakeCache();
    cache.get('a');
    cache.get('a');
    expect(canvases).toHaveLength(1);
    // The pale lip, then the ink over it.
    expect(canvases[0].ctx.calls.map((call) => call.fillStyle)).toEqual(['#fffdf6', '#b3261e']);
  });

  it('presses the lip down and to the right of the ink', () => {
    const { cache, canvases } = fakeCache();
    cache.get('a');
    const [lip, ink] = canvases[0].ctx.calls;
    expect(lip.x).toBeGreaterThan(ink.x);
    expect(lip.y).toBeGreaterThan(ink.y);
  });

  it('rejects anything that is not one a-z character', () => {
    const { cache } = fakeCache();
    for (const bad of ['', 'ab', '1', ' ', '.', 'é']) {
      expect(() => cache.get(bad)).toThrow(RangeError);
    }
  });

  it('uses the weight and family in the font string', () => {
    const { cache, canvases } = fakeCache();
    cache.get('a');
    const call = callFor(canvases, 'a');
    expect(call.font).toContain('600');
    expect(call.font).toContain('Fredoka');
    expect(call.textAlign).toBe('center');
    expect(call.textBaseline).toBe('alphabetic');
    // A vowel: red. Consonants are dark ink.
    expect(call.fillStyle).toBe('#b3261e');
    cache.get('b');
    expect(callFor(canvases, 'b').fillStyle).toBe('#2a211c');
  });

  it('keeps one baseline for every letter so ascenders and descenders line up', () => {
    const { cache, canvases } = fakeCache();
    for (const letter of ['a', 'b', 'g']) cache.get(letter);
    const baselines = ['a', 'b', 'g'].map((letter) => callFor(canvases, letter).y);
    expect(baselines[0]).toBeCloseTo(0.72 * 384, 10);
    expect(baselines).toEqual([baselines[0], baselines[0], baselines[0]]);
  });

  it('sets the texture properties the renderer needs', () => {
    const { cache } = fakeCache();
    const texture = cache.get('a');
    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(texture.anisotropy).toBe(8);
    expect(texture.generateMipmaps).toBe(true);
  });

  it('disposes its own textures', () => {
    const { cache } = fakeCache();
    const texture = cache.get('a');
    let disposed = false;
    texture.addEventListener('dispose', () => {
      disposed = true;
    });
    cache.dispose();
    expect(disposed).toBe(true);
  });

  it('resolves immediately where there is no font API', async () => {
    await expect(loadLetterFont('https://example.test/fredoka.woff2')).resolves.toBeUndefined();
  });
});

/** A flat panel like the model's: no UVs, spanning the given block-space box. */
function panel(name: string, min: [number, number, number], max: [number, number, number]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  const corners: number[] = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) corners.push(x, y, z);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  mesh.name = name;
  return mesh;
}

function blockModel(): THREE.Group {
  const model = new THREE.Group();
  model.add(panel('Front', [-0.32, 0.08, 0.365], [0.32, 0.72, 0.413]));
  model.add(panel('Back', [-0.32, 0.08, -0.413], [0.32, 0.72, -0.365]));
  model.add(panel('Right', [0.365, 0.08, -0.32], [0.413, 0.72, 0.32]));
  model.add(panel('Left', [-0.413, 0.08, -0.32], [-0.365, 0.72, 0.32]));
  model.add(panel('Top', [-0.32, 0.765, -0.32], [0.32, 0.813, 0.32]));
  return model;
}

/** The UV written for the vertex nearest `point`. */
function uvAt(mesh: THREE.Mesh, point: [number, number, number]): [number, number] {
  const position = mesh.geometry.getAttribute('position');
  const uv = mesh.geometry.getAttribute('uv');
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const d = Math.hypot(position.getX(i) - point[0], position.getY(i) - point[1], position.getZ(i) - point[2]);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  }
  return [uv.getX(best), uv.getY(best)];
}

describe('projectFaceUv', () => {
  it('runs each side face left to right as its reader sees it, bottom to top', () => {
    const model = blockModel();
    for (const name of FACE_NAMES) projectFaceUv((model.getObjectByName(name) as THREE.Mesh).geometry, name);

    // Reader's left-bottom corner is (0, 0); right-top is (1, 1).
    expect(uvAt(model.getObjectByName('Front') as THREE.Mesh, [-0.32, 0.08, 0.413])).toEqual([0, 0]);
    expect(uvAt(model.getObjectByName('Front') as THREE.Mesh, [0.32, 0.72, 0.413])).toEqual([1, 1]);
    // From +X the reader's right hand is -Z.
    expect(uvAt(model.getObjectByName('Right') as THREE.Mesh, [0.413, 0.08, 0.32])).toEqual([0, 0]);
    expect(uvAt(model.getObjectByName('Right') as THREE.Mesh, [0.413, 0.72, -0.32])).toEqual([1, 1]);
    expect(uvAt(model.getObjectByName('Back') as THREE.Mesh, [0.32, 0.08, -0.413])).toEqual([0, 0]);
    expect(uvAt(model.getObjectByName('Left') as THREE.Mesh, [-0.413, 0.08, -0.32])).toEqual([0, 0]);
  });

  it('stands the top letter toward -Z so it reads upright from the +Z side', () => {
    const top = blockModel().getObjectByName('Top') as THREE.Mesh;
    projectFaceUv(top.geometry, 'Top');
    expect(uvAt(top, [-0.32, 0.813, 0.32])).toEqual([0, 0]);
    expect(uvAt(top, [0.32, 0.813, -0.32])).toEqual([1, 1]);
  });

  it('writes a shared geometry only once', () => {
    const top = blockModel().getObjectByName('Top') as THREE.Mesh;
    projectFaceUv(top.geometry, 'Top');
    const first = top.geometry.getAttribute('uv');
    projectFaceUv(top.geometry, 'Top');
    expect(top.geometry.getAttribute('uv')).toBe(first);
  });
});

describe('LetterFaces', () => {
  function makeFaces(): { faces: LetterFaces; cache: LetterTextureCache; canvases: FakeCanvas[] } {
    const { cache, canvases } = fakeCache();
    return { faces: new LetterFaces(cache), cache, canvases };
  }

  it('paints the model’s own five panels with one material', () => {
    const { faces } = makeFaces();
    const model = blockModel();
    expect(faces.adopt(model)).toBe(5);
    for (const name of FACE_NAMES) {
      const mesh = model.getObjectByName(name) as THREE.Mesh;
      expect(mesh.material).toBe(faces.material);
      expect(mesh.geometry.getAttribute('uv')).toBeDefined();
    }
  });

  it('uses the painted look, so the letter is lit with the block and never sorted or cut out', () => {
    const { faces } = makeFaces();
    expect(faces.material).toBeInstanceOf(THREE.MeshToonMaterial);
    expect(faces.material.transparent).toBe(false);
    expect(faces.material.alphaTest).toBe(0);
  });

  it('adopts nothing from a model with no panels', () => {
    const { faces } = makeFaces();
    const bare = new THREE.Group();
    bare.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
    expect(faces.adopt(bare)).toBe(0);
  });

  it('warms the face with its own paint, so the letter stays dark', () => {
    const { faces } = makeFaces();
    faces.setLetter('a');
    expect(faces.material.emissive.r).toBeGreaterThan(faces.material.emissive.b);
    expect(faces.material.emissiveMap).toBe(faces.material.map);
  });

  it('gives each block its own material', () => {
    const { cache } = fakeCache();
    expect(new LetterFaces(cache).material).not.toBe(new LetterFaces(cache).material);
  });

  it('setLetter changes the map', () => {
    const { faces, cache } = makeFaces();
    expect(faces.material.map).toBeNull();
    faces.setLetter('a');
    expect(faces.material.map).toBe(cache.get('a'));
    faces.setLetter('b');
    expect(faces.material.map).toBe(cache.get('b'));
  });

  it('disposes its material but not the cached textures', () => {
    const { cache, canvases } = fakeCache();
    const faces = new LetterFaces(cache);
    const texture = cache.get('a');
    faces.setLetter('a');

    let textureDisposed = false;
    let materialDisposed = false;
    texture.addEventListener('dispose', () => {
      textureDisposed = true;
    });
    faces.material.addEventListener('dispose', () => {
      materialDisposed = true;
    });

    faces.dispose();
    expect(materialDisposed).toBe(true);
    expect(textureDisposed).toBe(false);

    // The cache still owns the texture: it is shared by every block.
    expect(cache.get('a')).toBe(texture);
    expect(canvases).toHaveLength(1);
    cache.dispose();
    expect(textureDisposed).toBe(true);
  });
});
