import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FollowCameraRig } from '../src/camera/FollowCameraRig';
import type { HomeView } from '../src/camera/viewField';
import { SNAP_BACK, SNAP_RATE, WALKING_VIEW } from '../src/camera/views';
import { crosses } from '../src/world/openRocks';

const FALLS: HomeView = { yaw: Math.PI - 0.6, distance: 20, pitch: 1, lookHeight: 1.2, asideX: 3, asideZ: 2 };
const here = { x: 0, y: 0, z: 0 }, still = { x: 0, y: 0, z: 0 };
const rigAt = (): FollowCameraRig => {
  const rig = new FollowCameraRig({ ...WALKING_VIEW, snapBack: SNAP_BACK, homeRate: SNAP_RATE });
  rig.snap(here);
  return rig;
};
const wait = (rig: FollowCameraRig, seconds: number, yaw = 0, pitch = 0, zoom = 0): void => {
  for (let i = 0; i < seconds * 60; i++) rig.update(here, still, yaw, 1 / 60, pitch, zoom);
};

describe('the view of a place', () => {
  it('is drifted into without a jump, and out of again', () => {
    const rig = rigAt();
    rig.setHome(FALLS);
    let last = { ...rig.pose.position };
    for (let i = 0; i < 360; i++) {
      rig.update(here, still, 0, 1 / 60);
      const { x, y, z } = rig.pose.position;
      expect(Math.hypot(x - last.x, y - last.y, z - last.z)).toBeLessThan(0.45);
      last = { x, y, z };
      if (i === 10) expect(rig.returning).toBe(true);
    }
    expect(rig.returning).toBe(false);
    expect(rig.pose.yaw).toBeCloseTo(FALLS.yaw, 1);
    expect(rig.pose.distance).toBeCloseTo(20, 0);
    expect(rig.pose.lookAt.x).toBeCloseTo(3, 1);
    rig.setHome(null);
    wait(rig, 6);
    expect(rig.pose.distance).toBeCloseTo(WALKING_VIEW.distance, 1);
    expect(rig.pose.lookAt.x).toBeCloseTo(0, 1);
  });

  it('leaves a camera the child has turned alone, until that comes home', () => {
    const rig = rigAt();
    rig.setHome(FALLS);
    wait(rig, 6);
    wait(rig, 0.5, 1, 0, 1);
    const { distance } = rig.pose;
    expect(distance).toBeLessThan(18);
    wait(rig, 2);
    expect(rig.pose.distance).toBeCloseTo(distance, 1);
    wait(rig, 9);
    expect(rig.pose.distance).toBeCloseTo(20, 0);
    expect(rig.pose.yaw).toBeCloseTo(FALLS.yaw, 1);
  });

  it('keeps him in the middle once the child zooms right in', () => {
    const rig = rigAt();
    rig.setHome(FALLS);
    wait(rig, 6);
    wait(rig, 3, 0, 0, 1);
    expect(rig.pose.distance).toBeCloseTo(WALKING_VIEW.distanceMin, 1);
    expect(Math.abs(rig.pose.lookAt.x)).toBeLessThan(0.2);
  });
});

describe('rock in the way', () => {
  const box = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  const at = (x: number): THREE.Vector3 => new THREE.Vector3(x, 0, 0);
  it('is only what stands between the camera and him, or round one of them', () => {
    expect(crosses(box, at(5), at(-5))).toBe(true);
    expect(crosses(box, at(5), at(0))).toBe(true);
    expect(crosses(box, at(0), at(5))).toBe(true);
    expect(crosses(box, at(5), at(2))).toBe(false);
    expect(crosses(box, at(2), at(5))).toBe(false);
  });
});
