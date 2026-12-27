import * as THREE from 'three';
import type { Disposable } from '../core/contracts';
import { createPaintedMaterial } from '../assets/look/PaintedMaterial';
import type { LetterTextureCache } from './LetterTexture';

export const FACE_NAMES = ['Front', 'Right', 'Back', 'Left', 'Top'] as const;
export type FaceName = (typeof FACE_NAMES)[number];

/** Block-space axes a face's texture runs along: `u` to the reader's right, `v` up the letter. */
interface FaceAxes {
  u: 'x' | 'z';
  uSign: 1 | -1;
  v: 'y' | 'z';
  vSign: 1 | -1;
}

/**
 * Each face is read from outside the block, so `u` is the reader's right hand
 * there. The top's letter stands toward -Z, so it reads upright to a viewer on
 * the +Z side looking down.
 */
const FACE_AXES: Record<FaceName, FaceAxes> = {
  Front: { u: 'x', uSign: 1, v: 'y', vSign: 1 },
  Right: { u: 'z', uSign: -1, v: 'y', vSign: 1 },
  Back: { u: 'x', uSign: -1, v: 'y', vSign: 1 },
  Left: { u: 'z', uSign: 1, v: 'y', vSign: 1 },
  Top: { u: 'x', uSign: 1, v: 'z', vSign: -1 },
};

/** Warm fill added to every lettered face, scaled by its own paint. */
const SHADE_WARMTH = new THREE.Color(0.14, 0.085, 0.03);

const COMPONENT = { x: 0, y: 1, z: 2 } as const;

/**
 * Lays a panel's texture across its own bounds, flat along the face. The
 * panels are modelled without UVs, and the geometry is shared by every copy of
 * the block, so this is written once and marked.
 */
export function projectFaceUv(geometry: THREE.BufferGeometry, face: FaceName): void {
  if (geometry.userData.letterFace === face) return;
  const position = geometry.getAttribute('position');
  if (!position) return;

  const axes = FACE_AXES[face];
  const iu = COMPONENT[axes.u];
  const iv = COMPONENT[axes.v];
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const u = position.getComponent(i, iu);
    const v = position.getComponent(i, iv);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const spanU = maxU - minU || 1;
  const spanV = maxV - minV || 1;

  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const u = (position.getComponent(i, iu) - minU) / spanU;
    const v = (position.getComponent(i, iv) - minV) / spanV;
    uv[i * 2] = axes.uSign > 0 ? u : 1 - u;
    uv[i * 2 + 1] = axes.vSign > 0 ? v : 1 - v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.userData.letterFace = face;
}

/**
 * The block's five lettered faces. The letter is painted on the model's own
 * panels rather than laid over them: one material, in the same painted look as
 * the rest of the block, so the letter is lit, shaded and curved with the wood
 * and cannot drift off it at any angle.
 */
export class LetterFaces implements Disposable {
  /** One per block: it carries this block's letter and its focus tint. */
  readonly material: THREE.MeshToonMaterial;
  private readonly cache: LetterTextureCache;
  private disposed = false;

  constructor(cache: LetterTextureCache) {
    this.cache = cache;
    this.material = createPaintedMaterial(null);
    this.material.name = 'LetterFace';
    // A face turned from the sun is lit by the sky alone and goes a cool grey.
    // A little of the face's own paint glowing warm keeps the cream cream.
    this.material.emissive.copy(SHADE_WARMTH);
  }

  /** Takes over the model's named panels. Returns how many it found. */
  adopt(model: THREE.Object3D): number {
    let adopted = 0;
    for (const name of FACE_NAMES) {
      const mesh = model.getObjectByName(name);
      if (!(mesh instanceof THREE.Mesh)) continue;
      projectFaceUv(mesh.geometry, name);
      mesh.material = this.material;
      adopted += 1;
    }
    return adopted;
  }

  setLetter(letter: string): void {
    this.material.map = this.cache.get(letter);
    // The glow follows the paint, so the letter itself stays dark.
    this.material.emissiveMap = this.material.map;
    // A null-to-texture map change needs the shader recompiled.
    this.material.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    // The cached textures outlive this instance: they are shared by every block.
    this.material.dispose();
  }
}
