import { describe, expect, it } from 'vitest';
import type { SoundEvents, SoundPlayer } from '../src/core/contracts';
import { besideBoard, Stroll } from '../src/game/Stroll';
import { freshTrip, mark, trickyWords } from '../src/game/trickyWords';
import { WordList } from '../src/game/WordList';
import { GORGE } from '../src/world/gorgeScene';
import { LAKE } from '../src/world/lakeScene';

describe('Stroll', () => {
  it('takes Annette to the board and home again, over the ground', () => {
    const at = { x: 0, y: 0, z: 0 };
    const walk = new Stroll(at, { x: 3, z: 0 }, (x) => x / 10);
    expect(walk.walking).toBe(false);
    walk.toBoard();
    walk.step(0.1);
    expect(walk.walking).toBe(true);
    expect(walk.yaw).toBeCloseTo(Math.PI / 2);
    for (let i = 0; i < 20; i++) walk.step(0.1);
    expect(walk.walking).toBe(false);
    expect(at).toEqual({ x: 3, y: 0.3, z: 0 });
    walk.goHome();
    for (let i = 0; i < 20; i++) walk.step(0.1);
    expect(at.x).toBeCloseTo(0);
    walk.goHome();
    walk.step(0.1);
    expect(walk.walking).toBe(false);
  });

  it('finds the places before a turned board', () => {
    const at = besideBoard({ x: 1, z: 2, yaw: 90 }, 1, 3);
    expect(at.x).toBeCloseTo(4);
    expect(at.z).toBeCloseTo(1);
  });
});

/** The notebook opened by himself, with what he heard. */
function open(known: number, written: string[] = []) {
  const progress = freshTrip();
  mark(progress, trickyWords.slice(0, known));
  const said: string[] = [], turned: number[] = [];
  let closed = 0;
  const sound: SoundPlayer = { busy: false, playSequence: (keys: readonly string[]) => { said.push(...keys); }, stop: () => undefined, on: (_: keyof SoundEvents) => () => undefined };
  const list = new WordList({ progress, written, sound, onChange: () => undefined, onTurn: (by) => { turned.push(by); }, onClose: () => { closed += 1; } });
  return { list, said, turned, closed: () => closed };
}

describe('WordList', () => {
  it('falls open at the words being worked on, and keeps those not found yet a secret', () => {
    const { list, said } = open(5, [trickyWords[5]]);
    expect(list.page).toBe(1);
    expect(list.lines.map(({ state }) => state)).toEqual(['written', 'empty', 'empty', 'empty', 'empty']);
    expect(list.items).toEqual(['back', 'word 0', 'next', 'close']);
    list.hear(0);
    list.hear(1);
    expect(said).toEqual([`word_${trickyWords[5]}`]);
  });

  it('turns through every page and no further, and shuts once', () => {
    const { list, turned, closed } = open(0);
    // An eager second press turns the page; it does not shut the book.
    list.press();
    expect(turned).toEqual([1]);
    for (let i = 0; i < 9; i++) list.turn(1);
    expect(list.page).toBe(list.count - 1);
    expect(list.lines).toHaveLength(3);
    list.moveCursor(1);
    list.cursor = 'close';
    list.press();
    list.press();
    expect(closed()).toBe(1);
  });

  it('opens at the last page with every word checked when all are known', () => {
    const { list } = open(trickyWords.length);
    expect(list.page).toBe(list.count - 1);
    expect(list.lines.every(({ state }) => state === 'right')).toBe(true);
  });
});

describe('the community board', () => {
  it('stands a short walk from Annette wherever she is', () => {
    for (const { board, annette } of [GORGE, GORGE.beyond, LAKE].flatMap((place) => place ?? [])) {
      const gap = Math.hypot((board?.x ?? 99) - (annette?.[0].x ?? 0), (board?.z ?? 99) - (annette?.[0].z ?? 0));
      expect(gap).toBeGreaterThan(2.5);
      expect(gap).toBeLessThan(6);
    }
  });

  it('is by the lake where the way home is not: that lies far from everything he is sent to', () => {
    const home = LAKE.home ?? { x: 0, z: 0 };
    for (const spot of [...(LAKE.tricky?.keepers ?? []), LAKE.start, LAKE.board ?? home, ...(LAKE.annette ?? [])]) expect(Math.hypot(spot.x - home.x, spot.z - home.z)).toBeGreaterThan(8);
  });
});
