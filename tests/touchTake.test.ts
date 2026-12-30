import { describe, expect, it } from 'vitest';
import { TouchTake, type Touchable } from '../src/game/TouchTake';

const thing = (id: string, x: number): Touchable => ({ id, position: { x, y: 0, z: 0 } });
const at = (x: number): { x: number; y: number; z: number } => ({ x, y: 0, z: 0 });

describe('TouchTake', () => {
  it('takes what he walks into, not what is only in reach', () => {
    const touch = new TouchTake();
    const a = thing('a', 0);
    expect(touch.step(at(1.5), [a], a, false, true)).toBe(false);
    expect(touch.step(at(1), [a], a, false, true)).toBe(true);
  });

  it('leaves a letter where he put it until he has stepped away and come back', () => {
    const touch = new TouchTake();
    const a = thing('a', 0);
    touch.step(at(1), [a], null, true, true);
    for (let i = 0; i < 100; i++) expect(touch.step(at(1), [a], a, false, true)).toBe(false);
    touch.step(at(2), [a], null, false, true);
    expect(touch.step(at(1), [a], a, false, true)).toBe(true);
  });

  it('does not hand him the next letter of a pile when he puts one down', () => {
    const touch = new TouchTake();
    const pile = [thing('a', 0), thing('b', 0.9)];
    touch.step(at(1), pile, null, true, true);
    expect(touch.step(at(1), pile, pile[1], false, true)).toBe(false);
  });

  it('reads a scroll once, not over and over while he stands there', () => {
    const touch = new TouchTake();
    const keeper = thing('keeper 0', 0);
    expect(touch.step(at(1), [keeper], keeper, false, true)).toBe(true);
    expect(touch.step(at(1), [keeper], keeper, false, true)).toBe(false);
  });

  it('waits its turn, and takes nothing with full hands', () => {
    const touch = new TouchTake();
    const a = thing('a', 0);
    expect(touch.step(at(1), [a], a, false, false)).toBe(false);
    expect(touch.step(at(1), [a], a, false, true)).toBe(true);
    const b = thing('b', 0);
    expect(touch.step(at(1), [b], b, true, true)).toBe(false);
  });
});
