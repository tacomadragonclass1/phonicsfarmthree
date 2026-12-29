import type * as THREE from 'three';
import type { ModelId } from '../assets/manifest';
import type { Vec3 } from '../core/contracts';
import { damp } from '../core/math';

/** Something in a place that moves by itself, and may answer when he comes near or presses the button. */
export interface Living {
  update(time: number, dt: number, chuck: Vec3): void;
  /** He pressed the button beside it. */
  ring?(): void;
}

const near = (model: THREE.Object3D, chuck: Vec3, reach: number): boolean =>
  Math.hypot(chuck.x - model.position.x, chuck.z - model.position.z) < reach;

const parts = (model: THREE.Object3D, name: string): THREE.Object3D[] => {
  const found: THREE.Object3D[] = [];
  model.traverse((node) => { if (node.name.startsWith(name)) found.push(node); });
  return found;
};

/** What each special place of the lake does. */
export function enliven(id: ModelId, model: THREE.Object3D): Living | null {
  if (id === 'pinwheels') {
    const heads = parts(model, 'spin');
    let speed = 1.5;
    const turned = heads.map((_, i) => i);
    return {
      update: (time, dt, chuck) => {
        // They race when he runs up to them.
        speed = damp(speed, near(model, chuck, 4) ? 9 : 1.6 + Math.sin(time * 0.5), 1.5, dt);
        heads.forEach((head, i) => {
          turned[i] -= dt * speed * (0.8 + 0.12 * (i % 4));
          head.rotation.z = turned[i];
        });
      },
    };
  }
  if (id === 'koiPond') {
    const fish = parts(model, 'koi');
    let hurry = 0, way = 0;
    return {
      update: (_, dt, chuck) => {
        hurry = damp(hurry, near(model, chuck, 3.2) ? 1 : 0, 2, dt);
        way += dt * (0.35 + 0.7 * hurry);
        fish.forEach((one, i) => {
          const a = way * (i % 2 ? 1 : 0.8) + i * 1.7;
          const r = 1.72 + 0.28 * Math.sin(way * 1.3 + i * 2);
          one.position.set(-0.1 + r * Math.cos(a), 0.05, r * Math.sin(a));
          one.rotation.y = -a + 0.25 * Math.sin(way * 7 + i);
        });
      },
    };
  }
  if (id === 'stoneTurtle') {
    const [head] = parts(model, 'head');
    let up = 0;
    return {
      update: (time, dt, chuck) => {
        up = damp(up, near(model, chuck, 5) ? 1 : 0, 2, dt);
        if (head) head.rotation.set(0.12 * Math.sin(time * 1.1) * up, 0.2 * up * Math.sin(time * 0.7), -0.32 * up + 0.03 * Math.sin(time * 0.6));
      },
    };
  }
  if (id === 'bellHouse') {
    const [bell] = parts(model, 'bell');
    let swing = 0, clock = 0;
    return {
      ring: () => { swing = 1; clock = 0; },
      update: (time, dt) => {
        clock += dt;
        swing = damp(swing, 0, 0.55, dt);
        if (bell) bell.rotation.x = 0.42 * swing * Math.sin(clock * 3.6) + 0.015 * Math.sin(time * 0.8);
      },
    };
  }
  if (id === 'lakeDock') {
    const [boat] = parts(model, 'boat');
    const rest = boat?.position.y ?? 0;
    return {
      update: (time) => {
        if (!boat) return;
        boat.position.y = rest + 0.05 * Math.sin(time * 1.1);
        boat.rotation.set(0.05 * Math.sin(time * 0.9), 0.05 * Math.sin(time * 0.31), 0.03 * Math.sin(time * 0.7));
      },
    };
  }
  return null;
}
