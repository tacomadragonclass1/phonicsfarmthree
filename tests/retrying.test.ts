import { describe, expect, it } from 'vitest';
import { retrying } from '../src/core/retrying';

/** Fails `times` times, then answers. */
function flaky(times: number) {
  let calls = 0;
  return { calls: () => calls, task: () => (++calls <= times ? Promise.reject(new Error(`drop ${calls}`)) : Promise.resolve('here')) };
}

describe('retrying', () => {
  it('asks once when all is well', async () => {
    const f = flaky(0);
    expect(await retrying(f.task, [1, 1])).toBe('here');
    expect(f.calls()).toBe(1);
  });
  it('gets there after dropped downloads', async () => {
    expect(await retrying(flaky(2).task, [1, 1])).toBe('here');
  });
  it('gives up after the last wait, with the last reason', async () => {
    const f = flaky(9);
    await expect(retrying(f.task, [1, 1])).rejects.toThrow('drop 3');
    expect(f.calls()).toBe(3);
  });
});
