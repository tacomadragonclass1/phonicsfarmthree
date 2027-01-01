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
/** What he carries comes down with him when he sits, and then this much further, into his lap and clear of his chin: metres down and forward. */
const LAP_DOWN = 0.14;
const LAP_OUT = 0.1;
/** Something long under his right arm: the arm held a little out over it. */
const TUCK_POSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, -0.5));
/** Below the shoulder and a little outside it, in shares of the shoulder's own place. */
const TUCK_OUT = 1.12;
const TUCK_DOWN = 0.17;
/** In the water: arms going round over his head by turns, legs kicking, all of him rocking. */
const FLAIL_SPEED = 17;
const FLAIL_REACH = 0.75;
const FLAIL_ROCK = 0.34;
/** Dancing: a bounce and a sway on every beat, fists in the air, then both arms over to one side and the other, then once round. */
const DANCE_HOP = 0.11;
const DANCE_SWAY = 0.13;
const DANCE_RATE = 6;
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
  /** Where that is while he stands. */
  private readonly carryAt = new THREE.Vector3();
  /** Where a scroll goes under his arm, lying fore and aft. */
  readonly tuckAnchor = new THREE.Object3D();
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
  private tucking = false;
  private tucked = 0;
  private flailing = false;
  private flailTime = 0;
  private readonly flung = new THREE.Quaternion();
  private readonly fling = new THREE.Euler();
  private beat: number | null = null;
  private danced = 0;
  private lastBeat = 0;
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
    this.carryAt.set(offset[0], offset[1], offset[2]);
    this.carryAnchor.position.copy(this.carryAt);
    this.model = options.model;
    this.root.add(options.model);
    this.root.add(this.carryAnchor);

    this.mixer = new THREE.AnimationMixer(options.model);
    this.arms = ['armL', 'armR'].flatMap((name) => options.model.getObjectByName(name) ?? []);
    this.head = options.model.getObjectByName('head') ?? null;
    if (this.head) this.headPose.copy(this.head.quaternion);
    const right = this.arms[1];
    if (right?.parent) {
      this.tuckAnchor.position.set(right.position.x * TUCK_OUT, right.position.y - TUCK_DOWN, 0.04);
      right.parent.add(this.tuckAnchor);
    }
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

  /** One arm closed over something at his side. */
  setTucking(tucking: boolean): void {
    this.tucking = tucking;
  }

  /** Fallen in the water. */
  setFlailing(flailing: boolean): void {
    this.flailing = flailing;
  }

  /** `beat` counts the music's beats; null stops him. */
  setDancing(beat: number | null): void {
    this.beat = beat;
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
    this.tucked = damp(this.tucked, this.tucking ? 1 : 0, CARRY_RATE, frameDt);
    if (this.tucked > 0.001) this.arms[1]?.quaternion.slerp(TUCK_POSE, this.tucked);
    this.cheerLeft = this.flailing ? 0 : Math.max(0, this.cheerLeft - frameDt);
    const cheer = 1 - this.cheerLeft / CHEER_SECONDS;
    this.model.position.y = this.cheerLeft > 0 ? CHEER_HOP * Math.abs(Math.sin(2 * Math.PI * cheer)) : 0;
    const drop = this.seated * (this.hip - SEAT);
    this.model.position.y -= drop;
    this.carryAnchor.position.set(this.carryAt.x, this.carryAt.y - drop - this.seated * LAP_DOWN, this.carryAt.z + this.seated * LAP_OUT);
    if (this.cheerLeft > 0) {
      const raise = Math.min(1, 6 * cheer, 6 * (1 - cheer));
      for (const arm of this.arms) arm.quaternion.slerp(CHEER_POSE, raise);
    }
    this.flailTime = this.flailing ? this.flailTime + frameDt : 0;
    this.root.rotation.z = this.flailing ? FLAIL_ROCK * Math.sin(this.flailTime * FLAIL_SPEED * 0.5) : 0;
    if (this.flailing) {
      this.arms.forEach((arm, i) => {
        const swing = Math.sin(this.flailTime * FLAIL_SPEED + i * Math.PI);
        arm.quaternion.setFromEuler(this.fling.set(-0.5 + 0.4 * swing, 0, (i ? -1 : 1) * (1.9 + FLAIL_REACH * swing)));
      });
      this.legs.forEach((leg, i) => leg.quaternion.copy(this.flung.setFromAxisAngle(ACROSS, 0.7 * Math.sin(this.flailTime * FLAIL_SPEED + i * Math.PI))));
    }
    this.dance(frameDt);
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

  private dance(frameDt: number): void {
    this.danced = damp(this.danced, this.beat === null ? 0 : 1, DANCE_RATE, frameDt);
    if (this.beat !== null) this.lastBeat = this.beat;
    this.model.rotation.y = 0;
    if (this.danced < 0.01) return;
    const share = this.danced, beat = this.lastBeat, bar = beat % 16;
    const swing = Math.sin(Math.PI * beat);
    this.model.position.y += share * DANCE_HOP * Math.abs(swing);
    this.root.rotation.z += share * DANCE_SWAY * Math.cos(Math.PI * beat);
    if (bar >= 14) this.model.rotation.y = share * Math.PI * (bar - 14);
    this.arms.forEach((arm, i) => {
      const out = i ? -1 : 1;
      if (bar < 8) this.fling.set(-1.5 - 1.2 * Math.max(0, i ? swing : -swing), 0, out * 0.35);
      else this.fling.set(-0.2, 0, out * 2.3 + 0.55 * swing);
      arm.quaternion.slerp(this.flung.setFromEuler(this.fling), share);
    });
    this.legs.forEach((leg, i) => leg.quaternion.slerp(this.flung.setFromAxisAngle(ACROSS, 0.55 * Math.max(0, i ? -swing : swing) * -1), share));
    this.head?.quaternion.multiply(this.nod.setFromAxisAngle(ACROSS, share * 0.14 * Math.cos(2 * Math.PI * beat)));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.root.removeFromParent();
  }
}
