import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { moundHeight, moundMaxSlope, moundWeight, raiseMound, type MoundSpec } from '../src/world/Mound';
import { PROPS, VILLAGE_BLOCKS, VILLAGE_FENCE, WINDMILL_MOUND } from '../src/world/layout';

const MOUND: MoundSpec = { x: 10, z: -4, height: 2, topRadius: 3, outerRadius: 8 };

/** A flat grid of ground, 1 m squares, from -20 to 20 on both axes. */
function ground(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(40, 40, 40, 40);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

describe('mound shape', () => {
  it('is level across the top and gone past the foot', () => {
    expect(moundWeight(0, MOUND)).toBe(1);
    expect(moundWeight(3, MOUND)).toBe(1);
    expect(moundWeight(8, MOUND)).toBe(0);
    expect(moundWeight(30, MOUND)).toBe(0);
    expect(moundHeight(10, -4, 0, MOUND)).toBe(2);
    expect(moundHeight(12, -5, 0.4, MOUND)).toBe(2);
    expect(moundHeight(30, 30, 0.4, MOUND)).toBe(0.4);
  });

  it('falls steadily from the top to the foot', () => {
    let last = 1;
    for (let d = 3.25; d <= 8; d += 0.25) {
      const weight = moundWeight(d, MOUND);
      expect(weight).toBeLessThan(last);
      last = weight;
    }
  });

  it('never lowers ground that is already higher than the top', () => {
    expect(moundHeight(10, -4, 3, MOUND)).toBe(3);
  });

  it('reports its steepest slope', () => {
    // Measured on the curve itself, a centimetre at a time.
    let steepest = 0;
    for (let d = 3; d < 8; d += 0.01) {
      const rise = moundHeight(10 + d, -4, 0, MOUND) - moundHeight(10 + d + 0.01, -4, 0, MOUND);
      steepest = Math.max(steepest, rise / 0.01);
    }
    expect(moundMaxSlope(MOUND)).toBeCloseTo(steepest, 2);
  });
});

describe('raiseMound', () => {
  it('returns the same geometry when the mound does not reach it', () => {
    const geometry = ground();
    const far = new THREE.Matrix4().makeTranslation(200, 0, 0);
    expect(raiseMound(geometry, far, MOUND)).toBe(geometry);
  });

  it('lifts a copy and leaves the shared original flat', () => {
    const geometry = ground();
    const raised = raiseMound(geometry, new THREE.Matrix4(), MOUND);
    expect(raised).not.toBe(geometry);

    const before = geometry.getAttribute('position');
    const after = raised.getAttribute('position');
    let top = 0;
    for (let i = 0; i < after.count; i += 1) {
      expect(before.getY(i)).toBeCloseTo(0, 10);
      expect(after.getX(i)).toBe(before.getX(i));
      expect(after.getZ(i)).toBe(before.getZ(i));
      top = Math.max(top, after.getY(i));
    }
    expect(top).toBeCloseTo(2, 6);
  });

  it('follows a mirrored tile to where it really is', () => {
    const geometry = ground();
    const mirrored = new THREE.Matrix4().makeScale(-1, 1, 1);
    const raised = raiseMound(geometry, mirrored, MOUND).getAttribute('position');
    // World (10, -4) is this tile's own (-10, -4).
    let found = false;
    for (let i = 0; i < raised.count; i += 1) {
      if (raised.getX(i) === -10 && Math.abs(raised.getZ(i) + 4) < 1e-6) {
        expect(raised.getY(i)).toBeCloseTo(2, 6);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('keeps the modelled normals away from the mound and tilts them on its slope', () => {
    const geometry = ground();
    const raised = raiseMound(geometry, new THREE.Matrix4(), MOUND);
    const position = raised.getAttribute('position');
    const normal = raised.getAttribute('normal');
    let tilted = 0;
    for (let i = 0; i < normal.count; i += 1) {
      const d = Math.hypot(position.getX(i) - MOUND.x, position.getZ(i) - MOUND.z);
      if (d > MOUND.outerRadius + 1.5) expect(normal.getY(i)).toBeCloseTo(1, 6);
      if (d > 4 && d < 7 && normal.getY(i) < 0.99) tilted += 1;
    }
    expect(tilted).toBeGreaterThan(0);
  });
});

describe('the windmill knoll', () => {
  it('is a slope Chuck can walk up: no steeper than 25 degrees', () => {
    expect(Math.atan(moundMaxSlope(WINDMILL_MOUND)) * (180 / Math.PI)).toBeLessThan(25);
  });

  it('has the windmill in the middle of its level top, with room to walk round', () => {
    const mill = PROPS.find((prop) => prop.model === 'windmill');
    if (!mill) throw new Error('no windmill');
    expect(mill.x).toBe(WINDMILL_MOUND.x);
    expect(mill.z).toBe(WINDMILL_MOUND.z);
    expect(WINDMILL_MOUND.topRadius).toBeGreaterThan(3.5);
  });

  it('has the w block on the level top', () => {
    const block = VILLAGE_BLOCKS.find((entry) => entry.letter === 'w');
    if (!block) throw new Error('no w block');
    expect(Math.hypot(block.x - WINDMILL_MOUND.x, block.z - WINDMILL_MOUND.z)).toBeLessThan(WINDMILL_MOUND.topRadius);
  });

  it('stays inside the village on the west', () => {
    expect(WINDMILL_MOUND.x - WINDMILL_MOUND.outerRadius).toBeGreaterThan(VILLAGE_FENCE.west);
  });
});
