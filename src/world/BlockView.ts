import * as THREE from 'three';
import type { BlockState, Disposable, Updatable } from '../core/contracts';
import { Bobber } from './Bobber';
import type { GouacheMaterial } from '../assets/look/GouacheMaterial';
import { damp } from '../core/math';

/** Wash of gold over a focused block. Low on purpose: the letter must stay as dark as ever. */
const FOCUS_GLOW = 0.22;
const FOCUS_RATE = 14;

/** Inner group scale while focused, and the rate it is eased at. Colour alone read too faint. */
const FOCUS_SCALE = 1.12;
const FOCUS_SCALE_RATE = 14;
/** Drawn smaller in his arms, or it would hide his face from the camera. */
const CARRIED_SCALE = 0.68;
const ALOFT_SCALE = 0.95;

/** `pulse` pop and `celebrate` hops. Both start and end at 0, so they never snap. */
const PULSE_HEIGHT = 0.18;
const PULSE_DURATION = 0.35;
const HOP_HEIGHT = 0.3;
const HOP_DURATION = 0.3;
const HOP_COUNT = 3;

export interface BlockViewOptions {
  state: BlockState;
  model: THREE.Object3D;
  /** This block's own material, so lighting it up cannot recolour another. */
  material: GouacheMaterial;
  /** Metres above his hands it is carried, turned to the player: a word in front of him would be hidden by his head. */
  aloft?: number;
}

/**
 * Draws one block. It decides nothing: the game writes state, this draws it.
 * `root` is the block, origin at its bottom centre, so `root.position` always
 * equals the state position — the bob runs on an inner group instead.
 */
export class BlockView implements Updatable, Disposable {
  readonly root = new THREE.Group();

  /** Reaction offset lives here so `root.position` stays the game state. */
  private readonly lift = new THREE.Group();

  /** The model lives here so the whole block bobs. */
  private readonly inner = new THREE.Group();
  private readonly bobber: Bobber;

  /** Hop animation on `lift`: `hopEnd` 0 means nothing is playing. */
  private hopHeight = 0;
  private hopDuration = 0;
  private hopEnd = 0;
  private hopDelay = 0;
  private hopTime = 0;

  private readonly material: GouacheMaterial;

  private readonly state: BlockState;
  private readonly aloft: number;
  private readonly turned = new THREE.Quaternion();
  private parent: THREE.Object3D | null = null;
  private attached = false;
  private focused = false;
  private innerScale = 1;
  private disposed = false;

  constructor(options: BlockViewOptions) {
    this.state = options.state;
    this.material = options.material;
    this.aloft = options.aloft ?? 0;

    this.root.name = 'BlockView';
    this.root.add(this.lift);
    this.lift.add(this.inner);
    this.inner.add(options.model);

    this.bobber = new Bobber(this.inner, { amplitude: 0.06, frequency: 1.4, spin: 0 });
    this.bobber.enabled = false;

    this.syncFromState();
  }

  /**
   * Draws the state. A carried block's state position is stale, so while
   * attached the anchor owns the transform and nothing is applied here.
   */
  syncFromState(): void {
    if (this.disposed || this.attached || this.state.carried) return;
    const p = this.state.position;
    this.root.position.set(p.x, p.y, p.z);
    // A resting block's world yaw is 0, and root is a direct child of the scene.
    this.root.rotation.set(0, 0, 0);
  }

  /** Carried: reparent under the anchor with the transform zeroed. Null: back to the remembered parent. */
  attachTo(anchor: THREE.Object3D | null): void {
    if (this.disposed) return;
    if (!this.parent) this.parent = this.root.parent;

    if (anchor) {
      this.attached = true;
      this.root.position.set(0, this.aloft, this.aloft ? -anchor.position.z : 0);
      this.root.rotation.set(0, 0, 0);
      anchor.add(this.root);
      return;
    }

    this.attached = false;
    if (this.parent) this.parent.add(this.root);
    this.syncFromState();
  }

  /** Focus lights up and bobs; the colour itself is eased in update(). */
  setFocused(on: boolean): void {
    if (this.disposed) return;
    this.focused = on;
    this.bobber.enabled = on;
  }

  /** A quick "this one is sounding" pop: the inner group jumps up 0.18 m and falls back over 0.35 s. */
  pulse(): void {
    this.startHop(PULSE_HEIGHT, PULSE_DURATION, 1, 0);
  }

  /** Word made: three hops, 0.3 m high, 0.3 s each, starting after `delay` seconds. */
  celebrate(delay = 0): void {
    this.startHop(HOP_HEIGHT, HOP_DURATION, HOP_COUNT, delay);
  }

  private startHop(height: number, duration: number, count: number, delay: number): void {
    if (this.disposed) return;
    const wait = delay > 0 ? delay : 0;
    this.hopHeight = height;
    this.hopDuration = duration;
    this.hopDelay = wait;
    this.hopTime = 0;
    this.hopEnd = wait + duration * count;
    this.lift.position.y = 0;
  }

  /** The block as drawn: bobbing, hopping and scaled. */
  get body(): THREE.Object3D {
    return this.inner;
  }

  update(dt: number): void {
    if (this.disposed || dt <= 0) return;
    this.bobber.update(dt);
    // Only the inner group grows, so root stays at the state position.
    if (this.attached && this.aloft && this.root.parent) this.root.quaternion.copy(this.root.parent.getWorldQuaternion(this.turned)).invert();
    this.innerScale = damp(this.innerScale, this.attached ? (this.aloft ? ALOFT_SCALE : CARRIED_SCALE) : this.focused ? FOCUS_SCALE : 1, FOCUS_SCALE_RATE, dt);
    this.inner.scale.setScalar(this.innerScale);
    this.material.glow = damp(this.material.glow, this.focused ? FOCUS_GLOW : 0, FOCUS_RATE, dt);

    if (this.hopEnd > 0) {
      this.hopTime += dt;
      if (this.hopTime > this.hopEnd) {
        this.hopEnd = 0;
        this.lift.position.y = 0;
      } else {
        // Hop shape starts and ends at 0, so the block never snaps off the ground.
        const elapsed = this.hopTime - this.hopDelay;
        if (elapsed >= 0) {
          const u = (elapsed % this.hopDuration) / this.hopDuration;
          this.lift.position.y = this.hopHeight * Math.sin(Math.PI * u);
        }
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.bobber.dispose();
    this.material.dispose();
    this.root.removeFromParent();
  }
}
