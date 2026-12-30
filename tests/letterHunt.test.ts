import { describe, expect, it } from 'vitest';
import type { BlockState, SoundEvents, SoundPlayer } from '../src/core/contracts';
import { deal, LetterHunt } from '../src/game/LetterHunt';

const block = (letter: string): BlockState => ({ id: `block-${letter}`, letter, position: { x: 9, y: 0, z: 9 }, carried: false, pedestalId: null, silentDrops: false });

function play(letters: string[]) {
  const said: string[][] = [];
  const sound = { busy: false, playSequence: (keys: readonly string[]) => { said.push([...keys]); }, stop: () => undefined, on: (_: keyof SoundEvents) => () => undefined };
  const blocks = letters.map(block);
  let held: BlockState | null = null;
  let complete = 0;
  const hunt = new LetterHunt({
    blocks, carried: () => held, sound: sound as SoundPlayer, askKeys: ['ask'], praiseKeys: ['good'], groundY: () => 0, random: () => 0,
    path: [{ x: 0, z: 0 }, { x: 10, z: 0 }],
    onFound: (id) => { held = null; blocks.splice(blocks.findIndex((b) => b.id === id), 1); },
    onComplete: () => { complete += 1; },
  });
  return { hunt, said, sound, blocks, hold: (letter: string | null) => { held = blocks.find((b) => b.letter === letter) ?? null; }, held: () => held, completed: () => complete };
}
const far = { x: 5, z: 0 }, near = { x: 1, z: 0 };

describe('LetterHunt', () => {
  it('asks, takes the right letter from a child who just walks up, and asks for the next', () => {
    const g = play(['a', 's']);
    g.hunt.begin();
    expect(g.said).toEqual([['ask', 'a']]);
    g.hold('a');
    g.hunt.step(0.1, far);
    g.hunt.step(0.1, near);
    expect(g.said[1]).toEqual(['good', 'ask', 's']);
    expect(g.held()).toBeNull();
    g.hunt.step(0.1, near);
    expect(g.said).toHaveLength(2);
  });

  it('names a wrong letter, asks again, and leaves it in his hands', () => {
    const g = play(['a', 's']);
    g.hunt.begin();
    g.hold('s');
    g.hunt.annette.activate();
    expect(g.said[1]).toEqual(['s', 'ask', 'a']);
    expect(g.held()?.letter).toBe('s');
  });

  it('takes the right letter from a pile at her feet without his walking off first', () => {
    const g = play(['a', 's']);
    g.hunt.begin();
    g.hold('s');
    g.hunt.step(0.1, near);
    expect(g.said[1]).toEqual(['s', 'ask', 'a']);
    g.hold(null);
    g.hunt.step(0.1, near);
    expect(g.said).toHaveLength(2);
    g.hold('a');
    g.hunt.step(0.1, near);
    expect(g.said[2]).toEqual(['good', 'ask', 's']);
  });

  it('is not cut off by an eager second press, and still answers once she has finished', () => {
    const g = play(['a']);
    g.hunt.begin();
    g.sound.busy = true;
    g.hunt.annette.activate();
    g.hunt.step(0.1, far);
    g.hunt.step(0.1, near);
    expect(g.said).toHaveLength(1);
    g.sound.busy = false;
    g.hunt.step(0.1, near);
    expect(g.said).toHaveLength(2);
  });

  it('reminds a child who comes back empty-handed after a long wander', () => {
    const g = play(['a']);
    g.hunt.begin();
    g.hunt.step(25, { x: 20, z: 0 });
    g.hunt.step(0.1, { x: 3, z: 0 });
    expect(g.said).toHaveLength(2);
  });

  it('finishes when the last is home, walks to the gate, and can start over at home', () => {
    const g = play(['a']);
    g.hunt.begin();
    g.hold('a');
    g.hunt.annette.activate();
    expect(g.completed()).toBe(1);
    expect(g.said[1]).toEqual(['good']);
    g.hunt.lead();
    for (let i = 0; i < 60; i++) g.hunt.step(0.1, g.hunt.annette.position);
    expect(g.hunt.atGate).toBe(true);
    expect(g.hunt.annette.position.x).toBe(10);
    g.blocks.push(block('a'));
    g.hunt.reset();
    g.hunt.begin();
    expect(g.hunt.annette.position.x).toBe(0);
    expect(g.hunt.wanted).toBe('a');
  });

  it('goes on somewhere else when she has moved', () => {
    const g = play(['a']);
    g.hunt.moveTo([{ x: 40, z: -5 }, { x: 44, z: -5 }]);
    g.hunt.begin();
    expect(g.hunt.annette.position).toMatchObject({ x: 40, z: -5 });
    g.hold('a');
    g.hunt.annette.activate();
    g.hunt.lead();
    for (let i = 0; i < 60; i++) g.hunt.step(0.1, g.hunt.annette.position);
    expect(g.hunt.annette.position.x).toBe(44);
  });

  it('has asked in at least five different ways before any comes round again', () => {
    const said: string[] = [];
    const asks = Array.from({ length: 8 }, (_, i) => `ask${i}`);
    const sound = { busy: false, playSequence: (keys: readonly string[]) => { said.push(keys[0]); }, stop: () => undefined, on: () => () => undefined };
    const hunt = new LetterHunt({
      blocks: [block('a')], carried: () => null, sound: sound as SoundPlayer, askKeys: asks, praiseKeys: ['good'], groundY: () => 0,
      path: [{ x: 0, z: 0 }], onFound: () => undefined, onComplete: () => undefined,
    });
    hunt.begin();
    for (let i = 0; i < 60; i++) hunt.annette.activate();
    for (let i = 4; i < said.length; i++) expect(new Set(said.slice(i - 4, i + 1)).size).toBe(5);
    expect(new Set(said).size).toBe(8);
  });

  it('deals the same places in some order', () => {
    expect(deal([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});
