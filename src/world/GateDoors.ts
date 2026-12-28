import * as THREE from 'three';
import { damp } from '../core/math';

/** How far each door swings into the grotto, radians, and how fast. */
const SWING = 1.5;
const RATE = 1.4;

/** The moon gate's two doors, hung at the ring's sides. */
export class GateDoors {
  open = false;
  private swing = 0;
  private readonly left: THREE.Object3D | undefined;
  private readonly right: THREE.Object3D | undefined;

  constructor(readonly root: THREE.Object3D) {
    this.left = root.getObjectByName('doorL');
    this.right = root.getObjectByName('doorR');
  }

  /** Shut at once, with nobody looking. */
  slam(): void {
    this.open = false;
    this.swing = 0;
  }

  update(dt: number): void {
    this.swing = damp(this.swing, this.open ? SWING : 0, RATE, dt);
    if (this.left) this.left.rotation.y = this.swing;
    if (this.right) this.right.rotation.y = -this.swing;
  }
}
