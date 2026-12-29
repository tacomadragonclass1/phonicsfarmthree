import { describe, expect, it } from 'vitest';
import { PhonemeSequencer, type ClipBackend } from '../src/audio/PhonemeSequencer';
import { Cutaway } from '../src/camera/Cutaway';
import type { Vec3 } from '../src/core/contracts';
import { Crossing } from '../src/game/Crossing';
import { freshTrip, LakeTrip, type Stage } from '../src/game/LakeTrip';
import { crossingRows, TRICKY_SETS, trickyKeys, trickyWords } from '../src/game/trickyWords';
import { LAKE_LINES, SOUNDS } from '../src/assets/manifest';
import { seededRandom } from '../src/world/GrassRug';
import { LAKE } from '../src/world/lakeScene';

const spots = { rows: [13.2, 10.6, 8, 5.4, 2.8], columns: [-2.55, 0, 2.55] };

describe('the tricky words', () => {
  it('are UFLI\'s 21 kindergarten words, each once, each with a clip of its own', () => {
    expect(trickyWords).toHaveLength(21);
    expect(new Set(trickyWords).size).toBe(21);
    for (const key of trickyKeys) expect(SOUNDS[key]?.url).toMatch(/tricky\//);
  });

  it.each(TRICKY_SETS.map((_, set) => [set] as const))('set %i: calls every word of the set, on stones that hold only words already met', (set) => {
    const known = TRICKY_SETS.slice(0, set + 1).flat();
    for (let seed = 1; seed < 60; seed++) {
      const rows = crossingRows(set, 5, 3, seededRandom(seed));
      const called = rows.map((row) => row.words[row.answer]);
      expect(called).toHaveLength(5);
      expect(new Set(called).size).toBe(5);
      for (const word of TRICKY_SETS[set]) expect(called).toContain(word);
      rows.forEach((row, i) => {
        expect(new Set(row.words).size).toBe(3);
        for (const word of row.words) expect(known).toContain(word);
        if (i > 0) expect(row.answer).not.toBe(rows[i - 1].answer);
      });
    }
  });

  it('hides every word somewhere of its own', () => {
    const places = LAKE.tricky?.places ?? [];
    expect(places.map((set) => set.length)).toEqual(TRICKY_SETS.map((set) => set.length));
    const all = places.flat();
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.x},${a.z} and ${b.x},${b.z}`).toBeGreaterThan(1.5);
      for (const p of LAKE.placements.filter((one) => one.y === undefined)) expect(Math.hypot(a.x - p.x, a.z - p.z), `${a.x},${a.z} and ${p.id}`).toBeGreaterThan(1.3);
    });
  });
});

describe('Crossing', () => {
  const words = [{ words: ['a', 'the', 'is'], answer: 1 }, { words: ['I', 'and', 'the'], answer: 0 }];

  it('answers only once he is well on a stone, one row at a time', () => {
    const c = new Crossing(words, spots);
    expect(c.step({ x: 0, z: 15 })).toBeNull();
    expect(c.step({ x: 0, z: 10.6 })?.row).toBe(0);
    expect(c.safe).toEqual({ x: 0, z: 13.2 });
    expect(c.wanted).toBe('I');
    expect(c.step({ x: 0, z: 10.7 })).toEqual({ row: 1, column: 1, right: false });
    expect(c.wanted).toBe('I');
    expect(c.step({ x: -2.5, z: 10.8 })).toEqual({ row: 1, column: 0, right: true });
    expect(c.done).toBe(true);
    expect(c.step({ x: 0, z: 0 })).toBeNull();
  });

  it('cannot be got round by walking between two stones', () => {
    const c = new Crossing(words, spots);
    expect(c.step({ x: 1.3, z: 13.1 })).not.toBeNull();
  });
});

function trip(progress = freshTrip()) {
  const spoken: string[] = [], did: string[] = [], hunts: number[] = [];
  let ended: (() => void) | null = null;
  const backend: ClipBackend = { has: () => true, play: (key, onEnded) => { spoken.push(key); ended = onEnded; return { stop: () => { ended = null; } }; } };
  const sound = new PhonemeSequencer(backend);
  const note = (name: string) => (...args: unknown[]): void => { did.push([name, ...args.filter((a) => typeof a !== 'object')].join(' ')); };
  const stage: Stage = {
    restore: note('restore'), raise: note('raise'), setOpen: note('open'), lower: note('lower'), light: note('light'), right: note('right'),
    sink: note('sink'), refloat: note('refloat'), openLock: note('lock'), wake: note('wake'), release: note('release'),
  };
  const shot = { eye: [0, 0, 0], at: [0, 0, 1] } as const;
  const camera = new Cutaway();
  const game = new LakeTrip({
    progress, sound, stage, camera, lines: LAKE_LINES, spots, shore: { x: 0, z: 17 }, groundY: () => 0,
    shots: { stones: shot, locks: TRICKY_SETS.map(() => shot), giant: shot, dragon: shot },
    startHunt: (set) => { hunts.push(set); }, onCheer: () => undefined, random: seededRandom(4),
  });
  const at: Vec3 = { x: 0, y: 0, z: 20 };
  /** Lets time pass, each clip ending as soon as it is asked for. */
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 0.05) {
      const end = ended;
      ended = null;
      end?.();
      camera.update(0.05);
      game.step(0.05, at);
      if (game.hop) Object.assign(at, game.hop);
    }
  };
  const stand = (row: number, column: number): void => { at.x = spots.columns[column]; at.z = spots.rows[row]; };
  const answer = (): number => { const row = game.crossing?.words[game.crossing.row]; return row ? row.answer : -1; };
  const cross = (): void => { for (let row = 0; row < 5; row++) { stand(row, answer()); wait(0.3); } };
  return { game, progress, spoken, did, hunts, at, wait, stand, answer, cross };
}

describe('LakeTrip', () => {
  it('tells of the lake first, and only once', () => {
    const t = trip();
    t.game.begin();
    t.wait(3);
    expect(t.spoken.slice(0, 2)).toEqual([LAKE_LINES.intro, LAKE_LINES.story]);
    expect(t.hunts).toEqual([0]);
    const again = trip(t.progress);
    again.game.begin();
    expect(again.spoken).toEqual([]);
    expect(again.hunts).toEqual([0]);
  });

  it('puts him back on his last stone after a wrong one, and says the same word again', () => {
    const t = trip({ set: 0, told: true, free: false });
    t.game.begin();
    t.game.huntDone();
    t.wait(12);
    expect(t.game.phase).toBe('crossing');
    t.stand(0, t.answer());
    t.wait(0.3);
    const word = t.game.crossing?.wanted;
    t.stand(1, (t.answer() + 1) % 3);
    t.wait(0.1);
    expect(t.game.holding).toBe(true);
    t.wait(1.5);
    expect(t.game.phase).toBe('crossing');
    expect(t.at.z).toBeCloseTo(spots.rows[0]);
    expect(t.game.crossing?.wanted).toBe(word);
    expect(t.spoken.at(-1)).toBe(`word_${word}`.toLowerCase());
  });

  it('goes back to the shore when the very first stone was wrong', () => {
    const t = trip({ set: 1, told: true, free: false });
    t.game.begin();
    t.game.huntDone();
    t.wait(12);
    t.stand(0, (t.answer() + 1) % 3);
    t.wait(1.6);
    expect(t.at.z).toBeCloseTo(17);
  });

  it('opens a lock for every set, sends him back for the next, and frees the dragon at the end', () => {
    const t = trip();
    t.game.begin();
    t.wait(3);
    for (let set = 0; set < 5; set++) {
      expect(t.hunts).toHaveLength(set + 1);
      t.game.huntDone();
      t.wait(12);
      t.cross();
      expect(t.game.phase).toBe('showing');
      t.wait(set < 4 ? 10 : 40);
      expect(t.did).toContain(`lock ${set}`);
      if (set < 4) {
        expect(t.game.phase).toBe('returning');
        t.at.z = 20;
        t.wait(0.5);
        expect(t.did.at(-1)).toBe('lower');
      }
    }
    expect(t.did.indexOf('wake')).toBeLessThan(t.did.indexOf('release'));
    expect(t.game.phase).toBe('free');
    expect(t.progress.free).toBe(true);
    expect(t.spoken).toContain(LAKE_LINES.free);
  });

  it('remembers an opened lock even if he leaves before walking back', () => {
    const t = trip({ set: 2, told: true, free: false });
    t.game.begin();
    t.game.huntDone();
    t.wait(12);
    t.cross();
    expect(t.progress.set).toBe(3);
  });
});
