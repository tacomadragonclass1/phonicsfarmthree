import type { CameraProbe, Vec3 } from '../core/contracts';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { HomeView } from './viewField';

export interface FollowCameraOptions {
  distance?: number;
  minDistance?: number;
  /** Radians down from horizontal. */
  pitch?: number;
  /** Height above the target's feet the camera looks at. */
  lookHeight?: number;
  lead?: number;
  leadRate?: number;
  fullSpeed?: number;
  deadzone?: number;
  followRate?: number;
  /** World yaw the camera looks along when the stick is idle. */
  homeYaw?: number;
  yawRange?: number;
  yawSpeed?: number;
  /** How fast resetView, and the return of a camera left turned, eases back. */
  homeRate?: number;
  /** Limits and speed of the tilt the player may add, radians and radians/second. */
  pitchMin?: number;
  pitchMax?: number;
  pitchSpeed?: number;
  /** Limits and speed of the zoom the player may add, metres and metres/second. */
  distanceMin?: number;
  distanceMax?: number;
  zoomSpeed?: number;
  probeRadius?: number;
  pullInRate?: number;
  pushOutRate?: number;
  probe?: CameraProbe;
  /** Seconds a camera the player has moved stays there once let go. Left out, it stays for good. */
  snapBack?: SnapBack;
}

export interface SnapBack { walking: number; standing: number }

export interface CameraPose {
  position: Vec3;
  lookAt: Vec3;
  yaw: number;
  distance: number;
}

/** A closer view the rig eases into and back out of. It is seen from the home side unless it is given a yaw. */
export interface CloseUpShot {
  distance: number;
  /** Radians down from horizontal. */
  pitch: number;
  lookHeight: number;
}

export interface CloseUpOptions {
  /** Someone or something to frame together with the target; read every frame, so it may move. */
  subject?: Vec3;
  /** Leave a camera the player has turned where it is: this shot reads well from any side. */
  anySide?: boolean;
  /** World yaw to look along, where the home side would put something in the way. */
  yaw?: number;
}

/** Seconds to ease into a close-up, and out again. */
export const CLOSE_UP_EASE = 0.9;
/** How fast one shot turns into another when the second starts before the first is over. */
const SHOT_RATE = 3.5;
/** How fast the home view turns into that of the next place: a drift, not a swing. */
const PLACE_RATE = 2;
/** Metres the player may still zoom out from a home view that is already far back. */
const ZOOM_ROOM = 3;

const smooth = (t: number) => t * t * (3 - 2 * t);
const finite = (v: number) => Number.isFinite(v);
const nonNegative = (v: number) => finite(v) && v >= 0;
const positive = (v: number) => finite(v) && v > 0;

/**
 * Where the camera should be and what it should look at. Pure maths: it has no
 * idea about rendering, so gameplay can ask for a pose without a scene.
 */
export class FollowCameraRig {
  private readonly opts: Required<Omit<FollowCameraOptions, 'probe' | 'snapBack'>>;
  private readonly snapBack: SnapBack | null;
  /** 0..1 of the time the player's own view may still stay; null when there is nothing to come back from. */
  private astray: number | null = null;
  /** The close-up the player turned away from, to go back to if it is still wanted. */
  private interrupted: { shot: CloseUpShot; options: CloseUpOptions } | null = null;
  private readonly probe: CameraProbe | null;

  /** The view it comes home to, and the one that is turning into. */
  private readonly home: HomeView;
  private readonly homeWanted: HomeView;
  private offset = 0;
  /** Metres the camera has been pulled in by something in the way. */
  private blockedBy = 0;
  /** The tilt and full distance the player has chosen; they start at the options' values. */
  private pitchNow: number;
  private distanceNow: number;
  /** Set by resetView: everything eases back to the home view until the next input. */
  private homing = false;
  /** The player has chosen a tilt or zoom that nothing brings back. */
  private moved = false;
  private started = false;

  private shot: CloseUpShot | null = null;
  private subject: Vec3 | null = null;
  /** The shot as drawn: it slides from one to the next when a new shot starts inside another. */
  private readonly drawn: CloseUpShot = { distance: 1, pitch: 0, lookHeight: 0 };
  /** How much the subject shares the frame, 0..1. */
  private subjectShare = 0;
  private subjectWanted = 0;
  /** The yaw the shot asks for, and how much it has its way, 0..1. */
  private shotYaw = 0;
  private yawWanted: number | null = null;
  private yawShare = 0;
  /** 0 is the player's own view, 1 the close-up; linear in time, smoothed when read. */
  private closeness = 0;
  /** Asked to end; it still finishes arriving first. */
  private ending = false;
  private easingOut = false;
  /** What the player's view must still make up after they took over mid-shot; fades to nothing. */
  private readonly carryOver: Vec3 = { x: 0, y: 0, z: 0 };
  private carryOverLeft = 0;
  private pitchDrawn = 0;

  private readonly focus: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly leadVec: Vec3 = { x: 0, y: 0, z: 0 };
  readonly pose: CameraPose = {
    position: { x: 0, y: 0, z: 0 },
    lookAt: { x: 0, y: 0, z: 0 },
    yaw: 0,
    distance: 0,
  };

  constructor(options: FollowCameraOptions = {}) {
    const opts: Required<Omit<FollowCameraOptions, 'probe' | 'snapBack'>> = {
      distance: options.distance ?? 11,
      minDistance: options.minDistance ?? 3.5,
      pitch: options.pitch ?? (24 * Math.PI) / 180,
      lookHeight: options.lookHeight ?? 1.0,
      lead: options.lead ?? 1.6,
      leadRate: options.leadRate ?? 4,
      fullSpeed: options.fullSpeed ?? 6.4,
      deadzone: options.deadzone ?? 0.35,
      followRate: options.followRate ?? 7.5,
      homeYaw: options.homeYaw ?? 0,
      yawRange: options.yawRange ?? (55 * Math.PI) / 180,
      yawSpeed: options.yawSpeed ?? 1.6,
      homeRate: options.homeRate ?? 2.0,
      pitchMin: options.pitchMin ?? Math.min((14 * Math.PI) / 180, options.pitch ?? 1),
      pitchMax: options.pitchMax ?? Math.max((65 * Math.PI) / 180, options.pitch ?? 0),
      pitchSpeed: options.pitchSpeed ?? 0.9,
      distanceMin: options.distanceMin ?? Math.min(6, options.distance ?? 11),
      distanceMax: options.distanceMax ?? Math.max(18, options.distance ?? 11),
      zoomSpeed: options.zoomSpeed ?? 7,
      probeRadius: options.probeRadius ?? 0.3,
      pullInRate: options.pullInRate ?? 12.5,
      pushOutRate: options.pushOutRate ?? 1.67,
    };
    const rules: Array<[string, number, (value: number) => boolean]> = [
      ['distance', opts.distance, positive],
      ['minDistance', opts.minDistance, (v) => nonNegative(v) && v <= opts.distance],
      ['pitch', opts.pitch, (v) => finite(v) && v > 0 && v < Math.PI / 2],
      ['lookHeight', opts.lookHeight, nonNegative],
      ['lead', opts.lead, nonNegative],
      ['leadRate', opts.leadRate, nonNegative],
      ['fullSpeed', opts.fullSpeed, positive],
      ['deadzone', opts.deadzone, nonNegative],
      ['followRate', opts.followRate, nonNegative],
      ['homeYaw', opts.homeYaw, finite],
      ['yawRange', opts.yawRange, nonNegative],
      ['yawSpeed', opts.yawSpeed, nonNegative],
      ['homeRate', opts.homeRate, nonNegative],
      // May be below zero: the camera then sits lower than what it looks at, looking up.
      ['pitchMin', opts.pitchMin, (v) => finite(v) && v > -Math.PI / 2 && v <= opts.pitch],
      ['pitchMax', opts.pitchMax, (v) => finite(v) && v >= opts.pitch && v < Math.PI / 2],
      ['pitchSpeed', opts.pitchSpeed, nonNegative],
      ['distanceMin', opts.distanceMin, (v) => positive(v) && v <= opts.distance],
      ['distanceMax', opts.distanceMax, (v) => finite(v) && v >= opts.distance],
      ['zoomSpeed', opts.zoomSpeed, nonNegative],
      ['probeRadius', opts.probeRadius, positive],
      ['pullInRate', opts.pullInRate, nonNegative],
      ['pushOutRate', opts.pushOutRate, nonNegative],
    ];
    for (const [name, value, ok] of rules) {
      if (!ok(value)) throw new RangeError(`FollowCameraRig ${name} is out of range, got ${value}`);
    }
    this.opts = opts;
    this.probe = options.probe ?? null;
    this.snapBack = options.snapBack ?? null;
    this.home = { yaw: wrapAngle(opts.homeYaw), distance: opts.distance, pitch: opts.pitch, lookHeight: opts.lookHeight, asideX: 0, asideZ: 0 };
    this.homeWanted = { ...this.home };
    this.pitchNow = opts.pitch;
    this.distanceNow = opts.distance;
  }

  /** World yaw of screen up: the direction a push up the screen walks. */
  get forwardYaw(): number {
    return this.pose.yaw;
  }

  /** Another place, another view to come home to; null for the usual one. A camera the player has moved stays theirs until it comes home. */
  setHome(view: HomeView | null): void {
    const { homeYaw, distance, pitch, lookHeight } = this.opts;
    Object.assign(this.homeWanted, view ?? { yaw: homeYaw, distance, pitch, lookHeight, asideX: 0, asideZ: 0 });
  }

  private stepHome(dt: number): void {
    const { home, homeWanted: to } = this;
    home.yaw = wrapAngle(home.yaw + wrapAngle(to.yaw - home.yaw) * (1 - Math.exp(-PLACE_RATE * dt)));
    for (const key of ['distance', 'pitch', 'lookHeight', 'asideX', 'asideZ'] as const) home[key] = damp(home[key], to[key], PLACE_RATE, dt);
    if (this.astray !== null || this.homing || this.moved) return;
    this.pitchNow = home.pitch;
    this.distanceNow = home.distance;
  }

  /** How much of the home view's look to the side is left: none close up, or he would be out of the picture. */
  private get aside(): number {
    return clamp(this.distanceNow / this.home.distance, 0, 1) ** 2;
  }

  snap(target: Vec3): void {
    Object.assign(this.home, this.homeWanted);
    this.focus.x = target.x;
    this.focus.y = target.y;
    this.focus.z = target.z;
    this.leadVec.x = 0;
    this.leadVec.y = 0;
    this.leadVec.z = 0;
    this.offset = 0;
    this.pitchNow = this.home.pitch;
    this.pitchDrawn = this.home.pitch;
    this.distanceNow = this.home.distance;
    this.homing = false;
    this.moved = false;
    this.astray = null;
    this.interrupted = null;
    this.blockedBy = 0;
    this.shot = null;
    this.subject = null;
    this.closeness = 0;
    this.carryOverLeft = 0;
    this.started = true;
    this.pose.yaw = this.home.yaw;
    this.setLookAt(0);
    this.placeAt(this.home.distance);
    this.pose.distance = this.home.distance;
  }

  /** Ease back to the home view: yaw, tilt and zoom. Any camera input takes over again. */
  resetView(): void {
    this.handOver();
    this.homing = true;
    this.astray = null;
    this.interrupted = null;
  }

  /** True while the camera is turning by itself: swinging home, or into the view of another place. */
  get returning(): boolean {
    return (this.shot !== null && this.yawShare > 0.02 && this.closeness < 1) || (this.homing && Math.abs(this.offset) > 0.02) || Math.abs(wrapAngle(this.homeWanted.yaw - this.home.yaw)) > 0.02;
  }

  /** Ease into a close-up. It holds until endCloseUp or the player moves the camera. */
  startCloseUp(shot: CloseUpShot, options: CloseUpOptions = {}): void {
    this.interrupted = null;
    if (this.snapBack && this.astray !== null && !options.anySide) {
      this.astray = null;
      this.homing = true;
    }
    this.subjectWanted = options.subject ? 1 : 0;
    this.yawWanted = options.yaw ?? null;
    if (!this.shot) this.yawShare = options.yaw === undefined ? 0 : 1;
    if (options.yaw !== undefined && (!this.shot || this.yawShare === 0)) this.shotYaw = options.yaw;
    if (!this.shot) {
      Object.assign(this.drawn, shot);
      this.subject = options.subject ?? null;
      this.subjectShare = this.subjectWanted;
    } else if (options.subject) {
      if (!this.subject) this.subjectShare = 0;
      this.subject = options.subject;
    }
    this.shot = shot;
    this.ending = false;
    this.easingOut = false;
  }

  /** Ease back to the player's view. One that is still easing in arrives first, so it never jerks. */
  endCloseUp(): void {
    this.interrupted = null;
    this.ending = true;
  }

  /** True from the start of a close-up until the camera is back. */
  get inCloseUp(): boolean {
    return this.shot !== null;
  }

  private get steepest(): number {
    return Math.max(this.opts.pitchMax, this.home.pitch);
  }

  private get farthest(): number {
    return Math.max(this.opts.distanceMax, this.home.distance + ZOOM_ROOM);
  }

  /** Drop the close-up where it stands: the view on screen becomes the player's own, with no jump. */
  private handOver(): void {
    if (!this.shot) return;
    if (!this.ending) {
      this.interrupted = { shot: this.shot, options: { ...(this.subject && this.subjectWanted ? { subject: this.subject } : {}), ...(this.yawWanted !== null ? { yaw: this.yawWanted } : {}) } };
    }
    if (this.yawShare > 0) this.offset = wrapAngle(this.pose.yaw - this.home.yaw);
    const opts = this.opts;
    const t = smooth(this.closeness);
    this.pitchNow = clamp(lerp(this.pitchNow, this.drawn.pitch, t), opts.pitchMin, this.steepest);
    this.distanceNow = clamp(lerp(this.distanceNow, this.drawn.distance, t), opts.distanceMin, this.farthest);
    this.carryOver.x = this.pose.lookAt.x - this.focus.x - this.home.asideX * this.aside;
    this.carryOver.y = this.pose.lookAt.y - this.focus.y - this.home.lookHeight;
    this.carryOver.z = this.pose.lookAt.z - this.focus.z - this.home.asideZ * this.aside;
    this.carryOverLeft = 1;
    this.shot = null;
    this.subject = null;
    this.closeness = 0;
  }

  private stepCloseUp(dt: number): void {
    this.carryOverLeft = Math.max(0, this.carryOverLeft - dt / CLOSE_UP_EASE);
    if (!this.shot) return;
    this.drawn.distance = damp(this.drawn.distance, this.shot.distance, SHOT_RATE, dt);
    this.drawn.pitch = damp(this.drawn.pitch, this.shot.pitch, SHOT_RATE, dt);
    this.drawn.lookHeight = damp(this.drawn.lookHeight, this.shot.lookHeight, SHOT_RATE, dt);
    this.subjectShare = damp(this.subjectShare, this.subjectWanted, SHOT_RATE, dt);
    this.yawShare = damp(this.yawShare, this.yawWanted === null ? 0 : 1, SHOT_RATE, dt);
    if (this.yawWanted !== null) this.shotYaw += wrapAngle(this.yawWanted - this.shotYaw) * (1 - Math.exp(-SHOT_RATE * dt));
    if (this.ending && this.closeness >= 1) this.easingOut = true;
    this.closeness = clamp(this.closeness + (this.easingOut ? -dt : dt) / CLOSE_UP_EASE, 0, 1);
    if (this.easingOut && this.closeness === 0) {
      this.shot = null;
      this.subject = null;
    }
  }

  /** A camera left turned comes home: soon while he walks, later while he stands and looks about. */
  private stepAstray(walking: boolean, dt: number): void {
    if (!this.snapBack || this.astray === null) return;
    this.astray += dt / (walking ? this.snapBack.walking : this.snapBack.standing);
    if (this.astray < 1) return;
    this.astray = null;
    this.homing = true;
    if (this.interrupted) this.startCloseUp(this.interrupted.shot, this.interrupted.options);
  }

  /** `pitchInput` (+ lifts the camera) and `zoomInput` (+ moves it closer) are rates in [-1, 1]. */
  update(target: Vec3, velocity: Vec3, yawInput: number, dt: number, pitchInput = 0, zoomInput = 0): CameraPose {
    const opts = this.opts;
    if (!this.started) this.snap(target);

    const steering = Math.abs(yawInput) > 0.05 || Math.abs(pitchInput) > 0.05 || Math.abs(zoomInput) > 0.05;
    // Before anything moves: the take-over starts from exactly the picture that is on screen.
    if (steering) this.handOver();

    const speed = Math.hypot(velocity.x, velocity.z);
    if (speed > 0.5) {
      const scale = (opts.lead * Math.min(speed / opts.fullSpeed, 1)) / speed;
      this.leadVec.x = damp(this.leadVec.x, velocity.x * scale, opts.leadRate, dt);
      this.leadVec.z = damp(this.leadVec.z, velocity.z * scale, opts.leadRate, dt);
    } else {
      this.leadVec.x = damp(this.leadVec.x, 0, opts.leadRate, dt);
      this.leadVec.z = damp(this.leadVec.z, 0, opts.leadRate, dt);
    }

    const gapX = target.x + this.leadVec.x - this.focus.x;
    const gapZ = target.z + this.leadVec.z - this.focus.z;
    const gap = Math.hypot(gapX, gapZ);
    if (gap > opts.deadzone) {
      const step = (gap - opts.deadzone) / gap;
      this.focus.x += gapX * step * (1 - Math.exp(-opts.followRate * dt));
      this.focus.z += gapZ * step * (1 - Math.exp(-opts.followRate * dt));
    }
    this.focus.y = damp(this.focus.y, target.y, opts.followRate, dt);

    if (steering) {
      this.homing = false;
      this.moved = true;
      this.astray = 0;
      if (Math.abs(yawInput) > 0.05) {
        const swung = this.offset + yawInput * opts.yawSpeed * dt;
        // A range of half a turn or more is a full orbit: go round instead of stopping at the back.
        this.offset = opts.yawRange >= Math.PI ? wrapAngle(swung) : clamp(swung, -opts.yawRange, opts.yawRange);
      }
      if (Math.abs(pitchInput) > 0.05) {
        this.pitchNow = clamp(this.pitchNow + pitchInput * opts.pitchSpeed * dt, opts.pitchMin, this.steepest);
      }
      if (Math.abs(zoomInput) > 0.05) {
        this.distanceNow = clamp(this.distanceNow - zoomInput * opts.zoomSpeed * dt, opts.distanceMin, this.farthest);
      }
    } else if (this.homing) {
      this.offset = damp(this.offset, 0, opts.homeRate, dt);
      this.pitchNow = damp(this.pitchNow, this.home.pitch, opts.homeRate, dt);
      this.distanceNow = damp(this.distanceNow, this.home.distance, opts.homeRate, dt);
    }
    if (!steering) this.stepAstray(speed > 0.5, dt);
    this.stepHome(dt);
    const own = wrapAngle(this.home.yaw + this.offset);

    this.stepCloseUp(dt);
    const t = smooth(this.closeness);
    this.pose.yaw = this.shot ? wrapAngle(own + wrapAngle(this.shotYaw - own) * this.yawShare * t) : own;
    this.setLookAt(t, target);
    this.pitchDrawn = this.shot ? lerp(this.pitchNow, this.drawn.pitch, t) : this.pitchNow;

    // The sweep is measured against the full distance, so the fraction it
    // returns is directly the fraction of the distance the camera may use.
    const full = this.shot ? lerp(this.distanceNow, this.drawn.distance, t) : this.distanceNow;
    this.placeAt(full);
    const fraction = this.probe ? clamp(this.probe.sweep(this.pose.lookAt, this.pose.position, opts.probeRadius), 0, 1) : 1;
    const nearest = Math.min(opts.minDistance, full);
    const blocked = full - Math.max(nearest, fraction * full);
    // Only the part lost to an obstacle is eased here; zoom and close-ups keep their own timing.
    this.blockedBy = damp(this.blockedBy, blocked, blocked > this.blockedBy ? opts.pullInRate : opts.pushOutRate, dt);
    this.pose.distance = Math.max(nearest, full - this.blockedBy);
    this.placeAt(this.pose.distance);
    return this.pose;
  }

  /** `t` is how far into the close-up; it frames `target` and the subject, midway between them. */
  private setLookAt(t: number, target: Vec3 = this.focus): void {
    const look = this.pose.lookAt;
    const left = smooth(this.carryOverLeft);
    look.x = this.focus.x + this.home.asideX * this.aside + this.carryOver.x * left;
    look.y = this.focus.y + this.home.lookHeight + this.carryOver.y * left;
    look.z = this.focus.z + this.home.asideZ * this.aside + this.carryOver.z * left;
    if (!this.shot) return;
    const other = this.subject ?? target;
    const share = this.subjectShare / 2;
    look.x = lerp(look.x, lerp(target.x, other.x, share), t);
    look.y = lerp(look.y, this.focus.y + this.drawn.lookHeight, t);
    look.z = lerp(look.z, lerp(target.z, other.z, share), t);
  }

  /** Camera sits behind lookAt along yaw, raised by pitch, at distance d. */
  private placeAt(d: number): void {
    const horizontal = Math.cos(this.pitchDrawn) * d;
    this.pose.position.x = this.pose.lookAt.x - Math.sin(this.pose.yaw) * horizontal;
    this.pose.position.z = this.pose.lookAt.z - Math.cos(this.pose.yaw) * horizontal;
    this.pose.position.y = this.pose.lookAt.y + Math.sin(this.pitchDrawn) * d;
  }
}

/** Turn a screen-space stick (x right, y DOWN) into a world direction. */
export function screenToWorld(moveX: number, moveY: number, cameraYaw: number): { x: number; z: number } {
  // Screen up walks along the way the camera looks; screen right is that turned
  // -90 degrees about +Y, which is -X when the camera looks along +Z.
  const upX = Math.sin(cameraYaw);
  const upZ = Math.cos(cameraYaw);
  const rightX = -upZ;
  const rightZ = upX;
  return { x: rightX * moveX - upX * moveY, z: rightZ * moveX - upZ * moveY };
}
