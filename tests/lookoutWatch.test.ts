import { describe, expect, it } from 'vitest';
import { LookoutWatch } from '../src/camera/LookoutWatch';
import type { Lookout } from '../src/world/scenePlan';

const shot = { distance: 10, pitch: 0.2, lookHeight: 2 };
const bridge: Lookout = { name: 'bridge', west: 0, east: 10, north: 0, south: 2, shot };
const hill: Lookout = { name: 'hill', west: 20, east: 22, north: 0, south: 2, shot, seconds: 2, rest: 30 };

describe('LookoutWatch', () => {
  it('holds a bridge view while he is on it, every time', () => {
    const watch = new LookoutWatch([bridge, hill]);
    for (let visit = 0; visit < 2; visit++) {
      expect(watch.update(-1, 1, 0.1, false)).toBeNull();
      expect(watch.update(1, 1, 0.1, false)).toBe(bridge);
      expect(watch.update(9, 1, 5, false)).toBe(bridge);
      expect(watch.update(11, 1, 0.1, false)).toBeNull();
    }
  });

  it('plays a timed view to its end though he walks on, then rests it', () => {
    const watch = new LookoutWatch([bridge, hill]);
    expect(watch.update(21, 1, 0.1, false)).toBe(hill);
    expect(watch.update(25, 1, 1, false)).toBe(hill);
    expect(watch.update(25, 1, 1.1, false)).toBeNull();
    expect(watch.update(21, 1, 5, false)).toBeNull();
    expect(watch.update(21, 1, 30, false)).toBe(hill);
  });

  it('ends a timed view while he stands still in it, and does not start it again', () => {
    const watch = new LookoutWatch([hill]);
    watch.update(21, 1, 0.1, false);
    expect(watch.update(21, 1, 2.1, false)).toBeNull();
    expect(watch.update(21, 1, 0.1, false)).toBeNull();
  });

  it('plays a timed view with no rest every time he comes back, but never while he just stands there', () => {
    const foot: Lookout = { ...hill, rest: undefined };
    const watch = new LookoutWatch([foot]);
    for (let visit = 0; visit < 3; visit++) {
      expect(watch.update(21, 1, 0.1, false)).toBe(foot);
      expect(watch.update(21, 1, 2.1, false)).toBeNull();
      expect(watch.update(21, 1, 10, false)).toBeNull();
      expect(watch.update(25, 1, 0.1, false)).toBeNull();
    }
  });

  it('gives way to a letter', () => {
    const watch = new LookoutWatch([bridge]);
    watch.update(1, 1, 0.1, false);
    expect(watch.update(1, 1, 0.1, true)).toBeNull();
  });
});
