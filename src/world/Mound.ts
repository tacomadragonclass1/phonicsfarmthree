import * as THREE from 'three';

/** A round hill with a flat top, laid over whatever ground is already there. */
export interface MoundSpec {
  x: number;
  z: number;
  /** Height of the flat top, metres above the world's zero. */
  height: number;
  /** Radius of the flat top. */
  topRadius: number;
  /** Where the slope has run out into the ground as it was. */
  outerRadius: number;
}

/** How much of the mound applies at this distance from its centre: 1 on top, 0 past the foot. */
export function moundWeight(distance: number, mound: MoundSpec): number {
  if (distance <= mound.topRadius) return 1;
  if (distance >= mound.outerRadius) return 0;
  const t = (distance - mound.topRadius) / (mound.outerRadius - mound.topRadius);
  // Smoothstep: the slope leaves the top and meets the ground without a crease.
  return 1 - t * t * (3 - 2 * t);
}

/**
 * The ground height with the mound on it. It only ever lifts: ground already
 * above the top is left alone.
 */
export function moundHeight(x: number, z: number, groundY: number, mound: MoundSpec): number {
  if (groundY >= mound.height) return groundY;
  const weight = moundWeight(Math.hypot(x - mound.x, z - mound.z), mound);
  return groundY + (mound.height - groundY) * weight;
}

/** The steepest the slope gets, as rise over run, over ground at `groundY`. */
export function moundMaxSlope(mound: MoundSpec, groundY = 0): number {
  return (1.5 * (mound.height - groundY)) / (mound.outerRadius - mound.topRadius);
}

/**
 * Lifts a ground mesh's vertices onto the mound. `matrixWorld` places the mesh;
 * it may mirror it but must leave heights alone. Returns the geometry to draw:
 * the one given when the mound does not reach it, otherwise a raised copy (the
 * original is shared by every tile).
 */
export function raiseMound(
  geometry: THREE.BufferGeometry,
  matrixWorld: THREE.Matrix4,
  mound: MoundSpec,
): THREE.BufferGeometry {
  const source = geometry.getAttribute('position');
  const world = new THREE.Vector3();
  const touched: number[] = [];
  for (let i = 0; i < source.count; i += 1) {
    world.fromBufferAttribute(source, i).applyMatrix4(matrixWorld);
    if (Math.hypot(world.x - mound.x, world.z - mound.z) < mound.outerRadius) touched.push(i);
  }
  if (touched.length === 0) return geometry;

  const raised = geometry.clone();
  const position = raised.getAttribute('position');
  for (const i of touched) {
    world.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
    position.setY(i, position.getY(i) + moundHeight(world.x, world.z, world.y, mound) - world.y);
  }
  position.needsUpdate = true;

  // New normals only where the ground moved: the rest keep the modelled ones,
  // so the seams between tiles shade exactly as before.
  const modelled = geometry.getAttribute('normal');
  if (modelled) {
    raised.computeVertexNormals();
    const normal = raised.getAttribute('normal');
    const moved = new Set(touched);
    for (let i = 0; i < normal.count; i += 1) {
      if (!moved.has(i)) normal.setXYZ(i, modelled.getX(i), modelled.getY(i), modelled.getZ(i));
    }
    normal.needsUpdate = true;
  }
  raised.computeBoundingBox();
  raised.computeBoundingSphere();
  return raised;
}
