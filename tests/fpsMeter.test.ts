import { describe, expect, it } from 'vitest';
import { FpsMeter } from '../src/ui/FpsCounter';

describe('FpsMeter', () => {
  it('reports the average rate twice a second', () => {
    const meter = new FpsMeter();
    const readings = Array.from({ length: 41 }, (_, i) => meter.frame(i * 25)).filter((r) => r !== null);
    expect(readings).toEqual([{ fps: 40, slowest: 25 }, { fps: 40, slowest: 25 }]);
  });

  it('shows a stutter that the average hides', () => {
    const meter = new FpsMeter();
    let now = 0;
    meter.frame(now);
    let reading = null;
    while (reading === null) reading = meter.frame(now += now === 160 ? 180 : 16);
    expect(reading.slowest).toBe(180);
  });
});
