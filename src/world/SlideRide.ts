import * as THREE from 'three';

/** Metres per second he settles to, and how quickly he gets there. */
const SPEED = 8;
const PICK_UP = 7;
/** How near the top he must come to sit down on it. */
const REACH = 0.75;

/** The way down: once he steps on at the top it carries him to the bottom. */
export class SlideRide {
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly length: number;
  private readonly spot = new THREE.Vector3();
  private readonly heading = new THREE.Vector3();
  private travelled = 0;
  private speed = 0;
  riding = false;

  /** `points` are x, z, height, from the top. */
  constructor(points: readonly (readonly number[])[]) {
    this.curve = new THREE.CatmullRomCurve3(points.map(([x, z, y]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.5);
    this.length = this.curve.getLength();
  }

  /** Starts the ride if he is standing at its top. */
  tryStart(at: { x: number; y: number; z: number }): boolean {
    const top = this.curve.points[0];
    if (this.riding || Math.abs(at.y - top.y) > 1 || Math.hypot(at.x - top.x, at.z - top.z) > REACH) return false;
    this.riding = true;
    this.travelled = 0;
    this.speed = 1.5;
    return true;
  }

  /** Where he is after `dt` more seconds, which way he faces, and how steeply he tips forward. */
  step(dt: number): { position: THREE.Vector3; yaw: number; pitch: number } {
    this.speed = Math.min(SPEED, this.speed + PICK_UP * dt);
    this.travelled = Math.min(this.length, this.travelled + this.speed * dt);
    const u = this.travelled / this.length;
    this.curve.getPointAt(u, this.spot);
    this.curve.getTangentAt(u, this.heading);
    if (u >= 1) this.riding = false;
    return { position: this.spot, yaw: Math.atan2(this.heading.x, this.heading.z), pitch: -Math.asin(this.heading.y) };
  }
}
