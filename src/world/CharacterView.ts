import * as THREE from 'three';
import type { Disposable, Updatable, Vec3 } from '../core/contracts';
import { PlayerTuning } from '../core/contracts';
import { clamp, damp, dampAngle, lerp, wrapAngle } from '../core/math';

/** Seconds the idle/walk cross-fade takes. */
const CROSSFADE = 0.15;
/** Arms straight out in front, and how fast they get there. */
const CARRY_POSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.35, 0, 0));
const CARRY_RATE = 14;
/** A glance at something high: head tipped back, how fast, and seconds before it comes down again. */
const LOOK_UP = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, 0));
const LOOK_RATE = 9;
const GLANCE_SECONDS = 0.6;
/** Arms flung up, and two hops with it. */
const CHEER_POSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.7, 0, 0));
const CHEER_SECONDS = 1.3;
const CHEER_HOP = 0.16;
/** Sitting: legs out in front, arms flung wide, and how fast he gets down and up again. */
const SIT_LEGS = -1.5;
const SIT_ARMS = [2.1, -2.1].map((out) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0, out)));
/** On a slope he leans back: his body tips by this share of it, and his legs make up the rest. */
const LEAN = 0.3;
const SIT_RATE = 12;
/** Half a thigh: how high the hips are when he sits on the ground. */
const SEAT = 0.1;
/** Small nods while speaking, radians. */
const NOD = 0.07;
const STRAIGHT = new THREE.Quaternion();
const ACROSS = new THREE.Vector3(1, 0, 0);
const DEFAULT_CARRY_OFFSET: [number, number, number] = [0, 0.9, 0.7];

export interface CharacterViewOptions {
  model: THREE.Object3D;
  clips: ReadonlyMap<string, THREE.AnimationClip>;
  carryOffset?: [number, number, number];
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
  private readonly legs: THREE.Object3D[];
  private readonly legPose: THREE.Quaternion[];
  private readonly hip: number;
  private readonly head: THREE.Object3D | null;
  private readonly headPose = new THREE.Quaternion();
  private readonly tilt = new THREE.Quaternion();
  private readonly nod = new THREE.Quaternion();
  private readonly model: THREE.Object3D;
  private glanceLeft = 0;
  private sitting = false;
  private seated = 0;
  private readonly sitLegs = new THREE.Quaternion();
  private slope = 0;
  private talking = false;
  private talkTime = 0;
  private cheerLeft = 0;
  private lift = 0;
  private reach = 0;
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
    // Turned first and tipped after, so a slope tips him the way he faces.
    this.root.rotation.order = 'YXZ';
    this.carryAnchor.name = 'CarryAnchor';
    const offset = options.carryOffset ?? DEFAULT_CARRY_OFFSET;
    this.carryAnchor.position.set(offset[0], offset[1], offset[2]);
    this.model = options.model;
    this.root.add(options.model);
    this.root.add(this.carryAnchor);

    this.mixer = new THREE.AnimationMixer(options.model);
    this.arms = ['armL', 'armR'].flatMap((name) => options.model.getObjectByName(name) ?? []);
    this.head = options.model.getObjectByName('head') ?? null;
    if (this.head) this.headPose.copy(this.head.quaternion);
    this.clipPose = this.arms.map((arm) => arm.quaternion.clone());
    this.legs = ['legL', 'legR'].flatMap((name) => options.model.getObjectByName(name) ?? []);
    this.legPose = this.legs.map((leg) => leg.quaternion.clone());
    this.hip = this.legs[0]?.position.y ?? SEAT;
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

  /** A quick look up and back: enough to say why the camera moved. */
  glanceUp(): void {
    this.glanceLeft = GLANCE_SECONDS;
  }

  /** Down on his bottom, tipped forward by `slope` radians with whatever he sits on. */
  setSitting(sitting: boolean, slope = 0): void {
    this.sitting = sitting;
    this.slope = slope;
  }

  setTalking(talking: boolean): void {
    this.talking = talking;
  }

  /** Arms up and two happy hops. */
  cheer(): void {
    this.cheerLeft = CHEER_SECONDS;
  }

  update(frameDt: number): void {
    // The mixer does not rewrite a value it thinks is unchanged, so it must find its own pose here, not ours.
    this.arms.forEach((arm, i) => arm.quaternion.copy(this.clipPose[i]));
    this.legs.forEach((leg, i) => leg.quaternion.copy(this.legPose[i]));
    this.head?.quaternion.copy(this.headPose);
    this.mixer.update(frameDt);
    if (this.head) this.headPose.copy(this.head.quaternion);
    this.arms.forEach((arm, i) => this.clipPose[i].copy(arm.quaternion));
    this.legs.forEach((leg, i) => this.legPose[i].copy(leg.quaternion));
    this.seated = damp(this.seated, this.sitting ? 1 : 0, SIT_RATE, frameDt);
    this.root.rotation.x = damp(this.root.rotation.x, this.sitting ? this.slope * LEAN : 0, SIT_RATE, frameDt);
    if (this.seated > 0.001) {
      this.sitLegs.setFromAxisAngle(ACROSS, SIT_LEGS + this.slope * (1 - LEAN));
      for (const leg of this.legs) leg.quaternion.slerp(this.sitLegs, this.seated);
      this.arms.forEach((arm, i) => arm.quaternion.slerp(SIT_ARMS[i], this.seated));
    }
    // Laid over whatever the clip just posed, so walking and holding need no third clip.
    this.reach = damp(this.reach, this.carrying ? 1 : 0, CARRY_RATE, frameDt);
    if (this.reach > 0.001) {
      for (const arm of this.arms) arm.quaternion.slerp(CARRY_POSE, this.reach);
    }
    this.cheerLeft = Math.max(0, this.cheerLeft - frameDt);
    const cheer = 1 - this.cheerLeft / CHEER_SECONDS;
    this.model.position.y = this.cheerLeft > 0 ? CHEER_HOP * Math.abs(Math.sin(2 * Math.PI * cheer)) : 0;
    this.model.position.y -= this.seated * (this.hip - SEAT);
    if (this.cheerLeft > 0) {
      const raise = Math.min(1, 6 * cheer, 6 * (1 - cheer));
      for (const arm of this.arms) arm.quaternion.slerp(CHEER_POSE, raise);
    }
    this.talkTime = this.talking ? this.talkTime + frameDt : 0;
    if (this.talking) this.head?.quaternion.multiply(this.nod.setFromAxisAngle(ACROSS, NOD * Math.sin(this.talkTime * 8)));
    this.lift = damp(this.lift, this.glanceLeft > 0 ? 1 : 0, LOOK_RATE, frameDt);
    this.glanceLeft = Math.max(0, this.glanceLeft - frameDt);
    if (this.lift > 0.001) this.head?.quaternion.multiply(this.tilt.slerpQuaternions(STRAIGHT, LOOK_UP, this.lift));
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
