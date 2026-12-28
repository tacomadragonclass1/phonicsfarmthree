import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CLEAR_MORNING } from '../src/assets/look/Daylight';
import { findLamps, GLOW_MARK, LAMP_SLOTS, lightNearest, NIGHT } from '../src/assets/look/night';
import { DayCycle, TIMES } from '../src/world/DayCycle';

describe('DayCycle', () => {
  it('is plain daylight by day, moonlit with lamps at night, and lamps come on before dark', () => {
    const cycle = new DayCycle(CLEAR_MORNING);
    expect(cycle.set(TIMES.day)).toMatchObject({ night: 0, lamps: 0 });
    expect(cycle.set(TIMES.night)).toMatchObject({ night: 1, lamps: 1 });
    const dusk = cycle.set(TIMES.dusk);
    expect(dusk.lamps).toBeGreaterThan(dusk.night);
  });

  it('comes round to the same morning, and never jumps on the way', () => {
    const cycle = new DayCycle(CLEAR_MORNING, 100);
    cycle.set(0);
    let last = cycle.look.night;
    for (let i = 0; i < 1000; i++) {
      const { night } = cycle.update(0.1);
      expect(Math.abs(night - last)).toBeLessThan(0.03);
      last = night;
    }
    expect(last).toBeCloseTo(0, 5);
  });
});

describe('lamps', () => {
  const glowing = (x: number): THREE.Mesh => {
    const geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const n = geometry.attributes.position.count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0.5), 3));
    geometry.setAttribute('_shade', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [GLOW_MARK + 0.4, 0.2, 0.1]).flat(), 3));
    const mesh = new THREE.Mesh(geometry);
    mesh.position.x = x;
    return mesh;
  };

  it('finds one lamp per glowing cluster', () => {
    const lamps = findLamps([glowing(0), glowing(5)]);
    expect(lamps.map((l) => Math.round(l.position.x))).toEqual([0, 5]);
  });

  it('lights the nearest, and the last slot is already dim when it changes hands', () => {
    const lamps = findLamps(Array.from({ length: LAMP_SLOTS + 3 }, (_, i) => glowing(i * 2)));
    lightNearest(lamps, { x: 0, y: 0, z: 0 });
    const slots = NIGHT.uLamps.value;
    expect(slots[0].x).toBeCloseTo(0);
    expect(slots[LAMP_SLOTS - 1].w).toBeLessThan(slots[0].w);
  });
});
