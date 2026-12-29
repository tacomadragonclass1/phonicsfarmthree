import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/math';
import { EYES, GIANT, SETTINGS } from '../game/giantMoves';

/** Metres to one of the sculptor's units: lake.json's scale of him. */
const SIZE = 1.8;
/** From his wrist to what he holds: along the hand, and out from its palm, where the bent fingers close. */
const GRIP = 1.45 * SIZE;
const PALM = 0.55 * SIZE;
/** Bends, radians. */
const LEAN = 0.86;
const LID_TURN = -1.35;
/** His arm is stone, but a little magic: it may grow by this much on a long reach. */
export const STRETCH = 1.32;
const CUPPED = 0.62;
const OPEN = 0.12;
const GRASP = 0.72;

type Side = -1 | 1;
interface Arm {
  side: Side;
  upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D; fingers: THREE.Object3D; tips: THREE.Object3D;
  /** The shoulder, from his hip while he sits up. */
  shoulder: THREE.Vector3;
  upperLength: number; foreLength: number;
  /** Now: where the wrist is, which way the fingers point, which way the palm looks, how far the fingers are bent. */
  wrist: THREE.Vector3; along: THREE.Vector3; palm: THREE.Vector3; curl: number;
}
interface Hold { wrist: THREE.Vector3; along: THREE.Vector3; palm: THREE.Vector3; curl: number }

const smooth = (from: number, to: number, t: number): number => {
  const k = clamp((t - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
const UP = new THREE.Vector3(0, 1, 0);

/**
 * The stone giant, moved joint by joint. Asleep he only breathes. `reach` has him wake, lean out over the lake, take the
 * heart off a lock and set it in his necklace; each one leaves him with his eyes wider open and more of his old colours back.
 */
export class StoneGiant {
  /** 0..1 now, for his paint and the wheel behind his head: how much of him has come back. */
  restored = 0;
  /** How far a reach has stretched his arm; 1 is its own length. */
  stretch = 1;
  /** The heart while he holds it. */
  readonly held = new THREE.Group();
  private readonly torso: THREE.Object3D;
  private readonly head: THREE.Object3D;
  private readonly eyes: THREE.Object3D[];
  private readonly lids: THREE.Object3D[];
  private readonly slots: THREE.Object3D[];
  private readonly arms: readonly [Arm, Arm];
  private readonly restHead: THREE.Vector3;
  private readonly hip: THREE.Vector3;
  private locks = 0;
  private awake = false;
  private job: { time: number; lock: number; heart: THREE.Vector3; arm: Arm } | null = null;
  private clock = 0;
  private lids_ = 0;
  private beat: number | null = null;
  private dancing = 0;
  private lean = 0;
  private turn = 0;
  private nod = 0.2;
  private look = 0;
  private readonly spare = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  private readonly basis = new THREE.Matrix4();
  private readonly turned = new THREE.Quaternion();
  private readonly bend = new THREE.Euler(0, 0, 0, 'YXZ');

  /** `rider` is what grows on his head. `heart` makes a heart to set in his necklace. */
  constructor(private readonly root: THREE.Object3D, heart: () => THREE.Object3D, rider?: THREE.Object3D) {
    const part = (name: string): THREE.Object3D => {
      const node = root.getObjectByName(name);
      if (!node) throw new Error(`lake_giant.glb has no "${name}"`);
      return node;
    };
    root.updateMatrixWorld(true);
    this.torso = part('torso');
    this.head = part('head');
    this.hip = this.torso.position.clone();
    this.restHead = this.head.position.clone().sub(this.hip);
    this.eyes = [part('eye-1'), part('eye1')];
    this.lids = [part('lid-1'), part('lid1')];
    this.slots = [0, 1, 2, 3, 4].map((i) => part(`slot${i}`));
    this.arms = [this.arm(-1, part), this.arm(1, part)];
    for (const node of [...this.eyes, ...this.lids]) this.head.attach(node);
    if (rider) this.head.attach(rider);
    for (const node of [this.head, part('halo'), ...this.slots]) this.torso.attach(node);
    for (const slot of this.slots) {
      const own = heart();
      own.position.z = 0.16;
      own.visible = false;
      own.name = 'won';
      slot.add(own);
    }
    this.held.add(heart());
    this.held.visible = false;
    root.add(this.held);
    this.update(0, null);
  }

  /** As it was left. */
  restore(locks: number, awake: boolean): void {
    this.job = null;
    this.held.visible = false;
    this.locks = locks;
    this.awake = awake;
    this.restored = locks / SETTINGS.length;
    this.lids_ = EYES[locks];
    this.showHearts();
  }

  /** He goes for the heart of this lock, which hangs here. */
  reach(lock: number, heart: THREE.Vector3): void {
    this.job = { time: 0, lock, heart: heart.clone(), arm: this.arms[heart.x < 0 ? 0 : 1] };
  }

  /** Awake for good: he sits up, looks about him and lifts a hand. */
  wake(): void {
    this.awake = true;
  }

  get busy(): boolean {
    return this.job !== null;
  }

  /** What the fingers close on, for the hand on this side. */
  grip(side: Side, out: THREE.Vector3): THREE.Vector3 {
    const { wrist, along, palm } = this.arms[side < 0 ? 0 : 1];
    return out.copy(wrist).addScaledVector(along, GRIP).addScaledVector(palm, PALM);
  }

  slotAt(lock: number, out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.slots[SETTINGS[lock]].getWorldPosition(out);
  }

  /** `seen` is whom he looks at once he can; `beat` counts the music's beats, null without any. */
  update(dt: number, seen: { x: number; y: number; z: number } | null, beat: number | null = null): void {
    this.beat = this.job ? null : beat;
    this.dancing = damp(this.dancing, this.beat === null ? 0 : 1, 2.5, dt);
    this.clock += dt;
    const { job, clock } = this;
    if (job) {
      job.time += dt;
      if (job.time >= GIANT.done) this.job = null;
    }
    const t = job?.time ?? 0;
    const out = job ? smooth(GIANT.reach, GIANT.grab, t) * (1 - smooth(GIANT.pull + 0.2, GIANT.set - 0.2, t)) : 0;
    const stir = job ? smooth(0.2, GIANT.look + 0.8, t) * (1 - smooth(GIANT.set + 0.6, GIANT.done, t)) : 0;
    const open = EYES[this.awake ? EYES.length - 1 : this.locks];

    // Stone shaking itself loose before he moves.
    const shudder = job ? smooth(0, 0.4, t) * (1 - smooth(GIANT.look, GIANT.reach, t)) * 0.012 * Math.sin(clock * 44) : 0;
    const breath = (0.008 + 0.012 * open) * Math.sin(clock * (0.8 + 0.3 * open));
    this.lean = LEAN * out + breath;
    this.turn = (job ? job.arm.side * 0.30 * out : 0) + shudder;
    const blink = open > 0.3 && !job && clock % 5.3 < 0.16 ? 0 : 1;
    const wide = Math.max(open, 0.72 * stir) * blink;
    this.lids_ = damp(this.lids_, wide, blink ? (job ? 3 : 9) : 30, dt);

    // Asleep his chin is on his chest; he looks at the lock he goes for, at the heart he brings back, or at Chuck.
    const aim = job && t > GIANT.look ? (t < GIANT.pull ? job.heart : this.grip(job.arm.side, this.spare[0])) : open > 0.45 ? seen : null;
    this.torso.position.copy(this.hip);
    // As much of a dance as can be had sitting down: a bob on the beat, and a sway from side to side over two.
    const bob = this.dancing * Math.abs(Math.sin(Math.PI * (beat ?? 0))), swing = this.dancing * Math.sin(Math.PI * 0.5 * (beat ?? 0));
    this.torso.position.y += 0.28 * bob;
    this.torso.quaternion.setFromEuler(this.bend.set(this.lean + 0.05 * bob, this.turn + 0.10 * swing, shudder + 0.13 * swing));
    const neck = this.spare[1].copy(this.restHead).applyQuaternion(this.torso.quaternion).add(this.hip);
    let look = 0, nod = lerp(0.2, 0.0, open);
    if (aim) {
      const dx = aim.x - neck.x, dy = aim.y - neck.y - 4, dz = aim.z - neck.z;
      look = clamp(Math.atan2(dx, Math.max(dz, 0.1)), -0.6, 0.6);
      nod = clamp(Math.atan2(-dy, Math.hypot(dx, dz)), -0.1, job ? 0.5 : 0.24);
    }
    this.look = damp(this.look, look, 2.5, dt);
    this.nod = damp(this.nod, nod, 2.5, dt);
    this.turned.copy(this.torso.quaternion).invert();
    this.head.quaternion.setFromEuler(this.bend.set(this.nod + breath + 0.09 * bob, this.look, -0.10 * swing)).premultiply(this.turned);
    for (const eye of this.eyes) eye.rotation.set(aim ? 0.18 : 0.1, aim ? clamp(look - this.look, -0.3, 0.3) : 0, 0);
    for (const lid of this.lids) lid.rotation.x = LID_TURN * this.lids_;

    this.root.updateMatrixWorld(true);
    for (const arm of this.arms) this.holdArm(arm, dt);
    this.carryHeart();
    const gained = job && t > GIANT.set ? job.lock + 1 : this.locks;
    this.restored = damp(this.restored, gained / SETTINGS.length, 1.6, dt);
  }

  private arm(side: Side, part: (name: string) => THREE.Object3D): Arm {
    const [upper, fore, hand, fingers, tips] = ['upper', 'fore', 'hand', 'fingers', 'tips'].map((name) => part(`${name}${side}`));
    const [upperLength, foreLength] = [upper.position.y - fore.position.y, fore.position.y - hand.position.y];
    const shoulder = upper.position.clone().sub(this.hip);
    fingers.attach(tips);
    hand.attach(fingers);
    return { side, upper, fore, hand, fingers, tips, shoulder, upperLength, foreLength, wrist: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3(), curl: CUPPED };
  }

  /** Round the bowl in his lap, from its side. */
  private bowlHold(side: Side): Hold {
    return { wrist: this.place(side * 1.72, -2.05, 2.5), along: new THREE.Vector3(-side * 0.10, -0.06, 1).normalize(), palm: new THREE.Vector3(-side, 0, -0.1).normalize(), curl: CUPPED };
  }

  /** The sculptor's measure (x, depth towards his back, height) as a place in the lake. */
  private place(x: number, back: number, height: number): THREE.Vector3 {
    // His hip is at (0, 0.5, 1.8) in it.
    return new THREE.Vector3(this.hip.x + x * SIZE, this.hip.y + (height - 1.8) * SIZE, this.hip.z - (back - 0.5) * SIZE);
  }

  private holdArm(arm: Arm, dt: number): void {
    const { side } = arm;
    const { job, clock } = this;
    const rest = this.bowlHold(side);
    if (this.beat !== null) {
      // One great fist up, then the other.
      const lift = 0.5 + 0.5 * side * Math.sin(Math.PI * 0.5 * this.beat);
      rest.wrist = this.place(side * (4.3 - 0.5 * lift), -2.0, 4.9 + 3.6 * lift * lift * (3 - 2 * lift));
      rest.along.set(-side * 0.25, 1, 0.1).normalize();
      rest.palm.set(-side * 0.35, 0, 1).normalize();
      rest.curl = 0.8;
    } else if (this.awake && !job && side > 0) {
      // Good day to you.
      rest.wrist = this.place(4.6, -1.6, 7.6);
      rest.along.set(0.12 + 0.13 * Math.sin(clock * 1.7), 1, 0.12).normalize();
      rest.palm.set(-0.15, 0, 1).normalize();
      rest.curl = 0.1;
    }
    if (job?.arm === arm) this.reaching(arm, rest);
    else {
      const k = dt === 0 ? 1 : 1 - Math.exp(-(this.beat === null ? 2.2 : 7) * dt);
      arm.wrist.lerp(rest.wrist, k);
      arm.along.lerp(rest.along, k).normalize();
      arm.palm.lerp(rest.palm, k).normalize();
      arm.curl = lerp(arm.curl, rest.curl, k);
    }
    this.bendArm(arm);
  }

  /** Bowl, up and out over the water, down on the heart; then to his chest, and back to the bowl. */
  private reaching(arm: Arm, rest: Hold): void {
    const { job } = this;
    if (!job) return;
    const { side } = arm;
    const [t, heart] = [job.time, job.heart];
    const shoulder = this.spare[2].copy(arm.shoulder).applyQuaternion(this.torso.quaternion).add(this.hip);
    const there: Hold = { wrist: new THREE.Vector3(), along: new THREE.Vector3().subVectors(heart, shoulder).normalize().add(new THREE.Vector3(0, -0.35, 0)).normalize(), palm: new THREE.Vector3(-side, 0, -0.25).normalize(), curl: 0 };
    there.wrist.copy(heart).addScaledVector(there.along, -GRIP).addScaledVector(there.palm, -PALM);
    const slot = this.slotAt(job.lock, new THREE.Vector3());
    const chest: Hold = { wrist: new THREE.Vector3(), along: new THREE.Vector3(-side * 0.86, 0.22, -0.16).normalize(), palm: new THREE.Vector3(0, 0, -1), curl: 0 };
    chest.wrist.copy(slot).addScaledVector(chest.along, -GRIP).addScaledVector(chest.palm, -PALM).add(new THREE.Vector3(0, 0, 0.4));
    const go = smooth(GIANT.reach - 0.5, GIANT.grab, t);
    const tug = smooth(GIANT.grab + 0.3, GIANT.pull, t) * (1 - smooth(GIANT.pull, GIANT.pull + 0.3, t));
    const back = smooth(GIANT.pull + 0.1, GIANT.set - 0.3, t);
    const home = smooth(GIANT.set + 0.3, GIANT.done - 0.1, t);
    arm.wrist.lerpVectors(rest.wrist, there.wrist, go);
    // Clear of his own knees on the way.
    arm.wrist.y += 3.4 * Math.sin(Math.PI * go);
    arm.wrist.x += side * 2.2 * Math.sin(Math.PI * go);
    arm.wrist.y += 0.25 * tug + 0.05 * tug * Math.sin(this.clock * 40);
    arm.wrist.lerp(chest.wrist, back);
    arm.wrist.z += 0.8 * Math.sin(Math.PI * back) * (1 - home);
    arm.wrist.lerp(rest.wrist, home);
    arm.wrist.z += 1.6 * Math.sin(Math.PI * home);
    const mixed = (key: 'along' | 'palm'): void => { arm[key].copy(rest[key]).lerp(there[key], go).lerp(chest[key], back).lerp(rest[key], home).normalize(); };
    mixed('along');
    mixed('palm');
    const closing = smooth(GIANT.grab - 0.35, GIANT.grab + 0.15, t) * (1 - smooth(GIANT.set - 0.1, GIANT.set + 0.4, t));
    arm.curl = lerp(lerp(rest.curl, OPEN, smooth(GIANT.reach, GIANT.reach + 0.8, t) * (1 - home)), GRASP, closing);
  }

  /** Two bones from the shoulder to the wrist, the elbow out to his side. */
  private bendArm(arm: Arm): void {
    const { side, upper, fore, hand } = arm;
    const [shoulder, way, pole, elbow, hinge, down] = this.spare;
    shoulder.copy(arm.shoulder).applyQuaternion(this.torso.quaternion).add(this.hip);
    way.subVectors(arm.wrist, shoulder);
    const far = way.length();
    way.divideScalar(far);
    const grow = clamp(far / ((arm.upperLength + arm.foreLength) * 0.992), 1, STRETCH);
    if (this.job?.arm === arm || !this.job) this.stretch = Math.max(this.job ? this.stretch : 1, grow);
    const a = arm.upperLength * grow, b = arm.foreLength * grow;
    const reach = Math.min(far, (a + b) * 0.9999);
    const cos = clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1);
    pole.set(side * 1.0, -0.55, -0.35);
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    elbow.copy(shoulder).addScaledVector(way, a * cos).addScaledVector(pole, a * Math.sqrt(1 - cos * cos));
    hinge.crossVectors(pole, way).normalize();
    const place = (node: THREE.Object3D, at: THREE.Vector3, to: THREE.Vector3): void => {
      const back = down.subVectors(at, to).normalize();
      node.position.copy(at);
      this.basis.makeBasis(hinge, back, new THREE.Vector3().crossVectors(hinge, back));
      node.quaternion.setFromRotationMatrix(this.basis);
      node.scale.y = grow;
    };
    const wrist = new THREE.Vector3().copy(shoulder).addScaledVector(way, reach);
    place(upper, shoulder, elbow);
    place(fore, elbow, wrist);
    hand.position.copy(wrist);
    // As modelled the hand hangs down, its palm towards his middle and its thumb in front.
    const y = new THREE.Vector3().copy(arm.along).negate();
    const x = new THREE.Vector3().copy(arm.palm).multiplyScalar(-side);
    x.addScaledVector(y, -x.dot(y));
    if (x.lengthSq() < 1e-4) x.crossVectors(y, UP);
    x.normalize();
    this.basis.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
    hand.quaternion.setFromRotationMatrix(this.basis);
    arm.fingers.rotation.z = -side * arm.curl;
    arm.tips.rotation.z = -side * arm.curl * 1.15;
  }

  private carryHeart(): void {
    const { job, held } = this;
    const holding = job !== null && job.time >= GIANT.pull && job.time < GIANT.set;
    held.visible = holding;
    if (job && holding) {
      const settle = smooth(GIANT.set - 0.6, GIANT.set, job.time);
      this.grip(job.arm.side, held.position).lerp(this.slotAt(job.lock, this.spare[0]), settle);
      held.position.z += 0.5 * (1 - settle) + 0.16;
      held.rotation.y = 0.5 * Math.sin(job.time * 3) * (1 - settle);
    }
    if (job && job.time >= GIANT.set && this.locks <= job.lock) {
      this.locks = job.lock + 1;
      this.showHearts();
    }
  }

  private showHearts(): void {
    this.slots.forEach((slot, i) => {
      const own = slot.getObjectByName('won');
      if (own) own.visible = SETTINGS.indexOf(i) < this.locks;
    });
  }
}
