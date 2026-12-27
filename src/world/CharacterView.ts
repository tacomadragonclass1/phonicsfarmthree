import * as THREE from 'three';
import type { Disposable, Updatable, Vec3 } from '../core/contracts';
import { PlayerTuning } from '../core/contracts';
import { clamp, damp, dampAngle, lerp, wrapAngle } from '../core/math';

/** Seconds the idle/walk cross-fade takes. */
const CROSSFADE = 0.15;
/** Arms straight out in front, and how fast they get there. */
const CARRY_POSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.35, 0, 0));
/** Arms up, holding a block above the hat. */
const HOLD_UP_POSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.7, 0, 0));
const HOLD_UP_RATE = 9;
/** Cosine of the angle off straight-away at which the block starts to rise, and how much more until it is up. */
const HOLD_UP_FROM = 0;
const HOLD_UP_SPAN = 0.35;
const CARRY_RATE = 14;
const DEFAULT_CARRY_OFFSET: [number, number, number] = [0, 0.9, 0.7];

export interface CharacterViewOptions {
  model: THREE.Object3D;
  clips: ReadonlyMap<string, THREE.AnimationClip>;
  carryOffset?: [number, number, number];
  /** Where a block goes while his back is to the camera, so he does not hide the letter. */
  holdUpOffset?: [number, number, number];
}

/** Draws a character. Yaw is world space, so `root` must be a direct child of the scene. */
export class CharacterView implements Updatable, Disposable {
  readonly root = new THREE.Group();
  /** Where a carried block hangs: hands, a little ahead of the chest. */
  readonly carryAnchor = new THREE.Object3D();
  /** Public so tests can read blend weights without reaching into privates. */
  readonly mixer: THREE.AnimationMixer;
  private readonly idle: THREE.AnimationAction;
  private readonly walk: THREE.AnimationAction;
  /** Arms of a puppet model, raised to hold a block; missing on a model without them. */
  private readonly arms: THREE.Object3D[];
  /** Each arm as the clip left it, before the carrying pose was laid over it. */
  private readonly clipPose: THREE.Quaternion[];
  private reach = 0;
  private readonly carryAt: THREE.Vector3;
  private readonly holdUpAt: THREE.Vector3;
  private readonly armPose = new THREE.Quaternion();
  private holdUp = 0;
  private cameraYaw: number | null = null;
  private carrying = false;
  private moving = false;
  private facing = 0;
  private facingTarget = 0;
  private facingSet = false;
  private disposed = false;

  constructor(options: CharacterViewOptions) {
    const idleClip = options.clips.get('idle');
    if (!idleClip) throw new Error('CharacterView is missing clip "idle"');
    const walkClip = options.clips.get('walk');
    if (!walkClip) throw new Error('CharacterView is missing clip "walk"');

    this.root.name = 'CharacterView';
    this.carryAnchor.name = 'CarryAnchor';
    this.carryAt = new THREE.Vector3(...(options.carryOffset ?? DEFAULT_CARRY_OFFSET));
    this.holdUpAt = options.holdUpOffset ? new THREE.Vector3(...options.holdUpOffset) : this.carryAt;
    this.carryAnchor.position.copy(this.carryAt);
    this.root.add(options.model);
    this.root.add(this.carryAnchor);

    this.mixer = new THREE.AnimationMixer(options.model);
    this.arms = ['armL', 'armR'].flatMap((name) => options.model.getObjectByName(name) ?? []);
    this.clipPose = this.arms.map((arm) => arm.quaternion.clone());
    this.idle = this.mixer.clipAction(idleClip);
    this.walk = this.mixer.clipAction(walkClip);
    this.idle.play();
    this.walk.play();
    // Both actions stay active so a fade can run on either; the pose that is
    // not wanted is held at zero weight rather than stopped.
    this.walk.enabled = false;
  }

  /** Two physics states plus the frame's blend factor: the drawn pose sits between them. */
  setPose(prev: Vec3, curr: Vec3, alpha: number): void {
    const t = clamp(alpha, 0, 1);
    this.root.position.set(lerp(prev.x, curr.x, t), lerp(prev.y, curr.y, t), lerp(prev.z, curr.z, t));
  }

  setFacing(yaw: number): void {
    this.facingTarget = wrapAngle(yaw);
    // The first facing snaps: a character should not swing round when it spawns.
    if (!this.facingSet) {
      this.facingSet = true;
      this.facing = this.facingTarget;
      this.root.rotation.y = this.facing;
    }
  }

  setMoving(moving: boolean): void {
    if (moving === this.moving) return;
    this.moving = moving;
    const fadingOut = moving ? this.idle : this.walk;
    const fadingIn = moving ? this.walk : this.idle;
    fadingOut.fadeOut(CROSSFADE);
    fadingIn.enabled = true;
    fadingIn.fadeIn(CROSSFADE);
  }

  setCarrying(carrying: boolean): void {
    this.carrying = carrying;
  }

  /** The way the camera looks, so a carried letter can be kept in its sight. */
  setCameraYaw(yaw: number): void {
    this.cameraYaw = yaw;
  }

  update(frameDt: number): void {
    // The mixer does not rewrite a value it thinks is unchanged, so it must find its own pose here, not ours.
    this.arms.forEach((arm, i) => arm.quaternion.copy(this.clipPose[i]));
    this.mixer.update(frameDt);
    this.arms.forEach((arm, i) => this.clipPose[i].copy(arm.quaternion));
    // Laid over whatever the clip just posed, so walking and holding need no third clip.
    this.reach = damp(this.reach, this.carrying ? 1 : 0, CARRY_RATE, frameDt);
    // 1 when he walks straight away from the camera, 0 from side-on round to facing it.
    const away = this.cameraYaw === null ? 0 : clamp((Math.cos(this.facing - this.cameraYaw) - HOLD_UP_FROM) / HOLD_UP_SPAN, 0, 1);
    this.holdUp = damp(this.holdUp, this.carrying ? away : 0, HOLD_UP_RATE, frameDt);
    this.carryAnchor.position.lerpVectors(this.carryAt, this.holdUpAt, this.holdUp);
    this.armPose.slerpQuaternions(CARRY_POSE, HOLD_UP_POSE, this.holdUp);
    if (this.reach > 0.001) {
      for (const arm of this.arms) arm.quaternion.slerp(this.armPose, this.reach);
    }
    if (this.facingSet) {
      this.facing = dampAngle(this.facing, this.facingTarget, PlayerTuning.turnRate, frameDt);
      this.root.rotation.y = this.facing;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.root.removeFromParent();
  }
}
