import * as THREE from 'three';
import type { Atmosphere, Hour } from '../assets/look/Daylight';

/** What the air and light are like at one moment. */
export interface SkyLook {
  /** 0 by day, 1 in full moonlight. */
  night: number;
  /** 0 unlit, 1 every lantern and window glowing. */
  lamps: number;
  /** The sun's colour over everything: white at noon, peach at dusk. */
  tint: THREE.Color;
  haze: THREE.Color;
  skyTop: THREE.Color;
}

/** Seconds from one morning to the next. */
export const DAY_LENGTH = 600;

interface Key extends Hour { at: number }

const DUSK = { night: 0.12, lamps: 0.75, tint: '#ffd2a8', haze: '#ffdcb8', skyTop: '#93b4dc' };
const NIGHT = { night: 1, lamps: 1, tint: '#ffffff', haze: '#3d6485', skyTop: '#14264f' };
const DAWN = { night: 0.15, lamps: 0.5, tint: '#ffd9d2', haze: '#ffe0dc', skyTop: '#a3c4e6' };

/** Names for the address bar and the tests. */
export const TIMES = { day: 0.2, dusk: 0.54, night: 0.75, dawn: 0.94 } as const;

/** The round of a day. `phase` runs 0..1 from morning to morning; nearly half of it is plain daylight. */
export class DayCycle {
  phase: number = TIMES.day;
  readonly look: SkyLook = { night: 0, lamps: 0, tint: new THREE.Color(), haze: new THREE.Color(), skyTop: new THREE.Color() };
  private readonly keys: Key[];
  private readonly other = new THREE.Color();

  constructor(air: Atmosphere, readonly length: number = DAY_LENGTH) {
    const day = { night: air.night ?? 0, lamps: air.lamps ?? 0, tint: air.tint ?? '#ffffff', haze: air.haze, skyTop: air.skyTop };
    this.keys = [{ at: 0, ...day }, { at: 0.46, ...day }, { at: TIMES.dusk, ...(air.dusk ?? DUSK) }, { at: 0.63, ...NIGHT }, { at: 0.87, ...NIGHT }, { at: TIMES.dawn, ...(air.dawn ?? DAWN) }, { at: 1, ...day }];
    this.set(this.phase);
  }

  update(dt: number): SkyLook {
    return this.set(this.phase + dt / this.length);
  }

  set(phase: number): SkyLook {
    this.phase = ((phase % 1) + 1) % 1;
    const after = this.keys.findIndex((k) => k.at > this.phase);
    const a = this.keys[after - 1], b = this.keys[after];
    const u = (this.phase - a.at) / (b.at - a.at);
    const t = u * u * (3 - 2 * u);
    const look = this.look;
    look.night = a.night + (b.night - a.night) * t;
    look.lamps = a.lamps + (b.lamps - a.lamps) * t;
    look.tint.set(a.tint).lerp(this.other.set(b.tint), t);
    look.haze.set(a.haze).lerp(this.other.set(b.haze), t);
    look.skyTop.set(a.skyTop).lerp(this.other.set(b.skyTop), t);
    return look;
  }
}
