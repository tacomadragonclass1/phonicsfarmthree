import { describe, expect, it } from 'vitest';
import { FollowCameraRig } from '../src/camera/FollowCameraRig';
import { CLOSE_UP, SNAP_BACK, SNAP_RATE, WALKING_VIEW } from '../src/camera/views';
import { SteadyStick } from '../src/input/SteadyStick';

const DT = 1 / 60;
const here = { x: 0, y: 0, z: 0 };
const still = { x: 0, y: 0, z: 0 };
const walk = { x: 0, y: 0, z: -5 };

function turned(shot = false) {
  const rig = new FollowCameraRig({ ...WALKING_VIEW, snapBack: SNAP_BACK, homeRate: SNAP_RATE });
  rig.snap(here);
  const run = (seconds: number, velocity = still, yaw = 0, zoom = 0): void => { for (let t = 0; t < seconds; t += DT) rig.update(here, velocity, yaw, DT, 0, zoom); };
  if (shot) { rig.startCloseUp(CLOSE_UP); run(1.2); }
  run(0.8, still, 1, 0.5);
  return { rig, run, off: () => Math.abs(Math.atan2(Math.sin(rig.pose.yaw - Math.PI), Math.cos(rig.pose.yaw - Math.PI))) };
}

describe('a camera the player has turned', () => {
  it('stays while he stands and looks about, then comes home, zoom and all', () => {
    const { rig, run, off } = turned();
    const before = off();
    expect(before).toBeGreaterThan(1);
    run(SNAP_BACK.standing - 0.3);
    expect(off()).toBeCloseTo(before);
    run(2);
    expect(off()).toBeLessThan(0.05);
    expect(rig.pose.distance).toBeCloseTo(WALKING_VIEW.distance, 1);
  });

  it('comes home sooner once he walks', () => {
    const { run, off } = turned();
    run(SNAP_BACK.walking + 1.5, walk);
    expect(off()).toBeLessThan(0.05);
  });

  it('is never pulled away while the player is still turning it', () => {
    const { run, off } = turned();
    run(SNAP_BACK.standing - 1);
    run(0.1, still, -0.2);
    const before = off();
    run(SNAP_BACK.standing - 1);
    expect(off()).toBeCloseTo(before);
  });

  it('comes home at once for a close-up, but not for a view that is good from any side', () => {
    const { rig, run, off } = turned();
    const before = off();
    rig.startCloseUp(CLOSE_UP, { anySide: true });
    run(1);
    expect(off()).toBeCloseTo(before);
    rig.startCloseUp(CLOSE_UP);
    run(1.5);
    expect(off()).toBeLessThan(0.05);
  });

  it('goes back to the close-up he turned away from, unless that is over', () => {
    const a = turned(true);
    expect(a.rig.inCloseUp).toBe(false);
    a.run(SNAP_BACK.standing + 2);
    expect(a.rig.inCloseUp).toBe(true);
    expect(a.rig.pose.distance).toBeCloseTo(CLOSE_UP.distance, 1);
    const b = turned(true);
    b.rig.endCloseUp();
    b.run(SNAP_BACK.standing + 2);
    expect(b.rig.inCloseUp).toBe(false);
  });
});

describe('SteadyStick', () => {
  it('keeps a held stick going the same way while the camera swings home', () => {
    const stick = new SteadyStick();
    expect(stick.yaw(0, -1, 1.5, false)).toBe(1.5);
    expect(stick.yaw(0, -1, 1.2, true)).toBe(1.5);
    expect(stick.yaw(0.1, -1, 0, false)).toBe(1.5);
    // Let go, or pushed another way, it means what the picture shows.
    expect(stick.yaw(1, 0, 0, false)).toBe(0);
    stick.yaw(0, 0, 0.5, true);
    expect(stick.yaw(0, -1, 0.4, true)).toBe(0.4);
  });
});
