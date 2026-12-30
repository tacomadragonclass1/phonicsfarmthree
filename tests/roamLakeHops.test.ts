import { describe, it } from 'vitest';
import { LAKE } from '../src/world/lakeScene';
import { roam } from './roaming';

describe('hopping about the lake', () => {
  it('never takes him over a fence or into a trap, the stones up or down', async () => {
    await roam(LAKE, true, { cell: 2.6, jumps: true });
    await roam(LAKE, false, { cell: 3, jumps: true });
  }, 300_000);
});
