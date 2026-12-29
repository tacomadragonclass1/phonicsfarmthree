import { describe, expect, it } from 'vitest';
import { LAKE_LINES, SOUNDS } from '../src/assets/manifest';
import { PhonemeSequencer, type ClipBackend } from '../src/audio/PhonemeSequencer';
import { Cutaway } from '../src/camera/Cutaway';
import type { Vec3 } from '../src/core/contracts';
import { Crossing } from '../src/game/Crossing';
import { LakeTrip, type Stage } from '../src/game/LakeTrip';
import type { NoteLine } from '../src/game/Notebook';
import { ScrollHunt } from '../src/game/ScrollHunt';
import { crossingRows, freshTrip, LOCKS, mark, nextRound, trickyKeys, trickyWords, type TripProgress } from '../src/game/trickyWords';
import { seededRandom } from '../src/world/GrassRug';
import { LAKE } from '../src/world/lakeScene';

const spots = { rows: [13.2, 10.6, 8, 5.4, 2.8], columns: [-2.55, 0, 2.55] };
const right = (words: readonly string[]) => words.map((word) => ({ word, right: true }));

describe('the tricky words', () => {
  it('are UFLI\'s 21 kindergarten words with this and that, each once, each with a clip of its own', () => {
    expect(trickyWords).toHaveLength(23);
    expect(new Set(trickyWords).size).toBe(23);
    expect(trickyWords).toEqual(expect.arrayContaining(['this', 'that']));
    for (const key of trickyKeys) expect(SOUNDS[key]?.url).toMatch(/tricky\//);
  });

  it('come five at a time in the order they are taught', () => {
    const progress = freshTrip();
    const met: string[] = [];
    for (let round = 0; round < 5; round++) {
      const words = nextRound(progress);
      met.push(...words);
      expect(words.length).toBeLessThanOrEqual(5);
      // One lock for each round without a mistake, and the dragon after the last.
      expect(mark(progress, right(words))).toEqual([round]);
      expect(progress.free).toBe(round === 4);
    }
    expect(met).toEqual(trickyWords);
    expect(nextRound(progress)).toEqual([]);
  });

  it('puts missed words at the head of the next round, until they are known', () => {
    const progress = freshTrip();
    const first = nextRound(progress);
    mark(progress, first.map((word, i) => ({ word, right: i !== 1 && i !== 3 })));
    expect(progress.again).toEqual([first[1], first[3]]);
    const second = nextRound(progress);
    expect(second).toEqual([first[1], first[3], ...trickyWords.slice(5, 8)]);
    mark(progress, right(second));
    expect(progress.again).toEqual([]);
    // A word he knew and then missed is to be learned again, but no lock closes.
    const { locks } = progress;
    mark(progress, [{ word: first[0], right: false }]);
    expect(nextRound(progress)[0]).toBe(first[0]);
    expect(progress.locks).toBe(locks);
  });

  it('sets out rows that call every word of the round, on stones that hold only words already met', () => {
    for (let round = 0; round < 5; round++) {
      const known = trickyWords.slice(0, round * 5), words = trickyWords.slice(round * 5, round * 5 + 5);
      for (let seed = 1; seed < 60; seed++) {
        const rows = crossingRows(words, known, 5, 3, seededRandom(seed));
        const called = rows.map((row) => row.words[row.answer]);
        expect(new Set(called).size).toBe(5);
        for (const word of words) expect(called).toContain(word);
        rows.forEach((row, i) => {
          expect(new Set(row.words).size).toBe(3);
          for (const word of row.words) expect([...known, ...words]).toContain(word);
          if (i > 0) expect(row.answer).not.toBe(rows[i - 1].answer);
        });
      }
    }
  });

  it('has a keeper in eight places, well apart, enough for a round and more', () => {
    const keepers = LAKE.tricky?.keepers ?? [];
    expect(keepers).toHaveLength(8);
    keepers.forEach((a, i) => { for (const b of keepers.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(8); });
    expect(LAKE.crossing?.locks).toHaveLength(LOCKS);
  });
});

describe('Crossing', () => {
  const words = [{ words: ['a', 'the', 'is'], answer: 1 }, { words: ['I', 'and', 'the'], answer: 0 }];

  /** Standing somewhere for a while, or the first answer he gets there. */
  const stay = (c: Crossing, x: number, z: number, seconds = 0.5) => {
    for (let t = 0; t < seconds; t += 0.05) { const step = c.step({ x, z }, 0.05); if (step) return step; }
    return null;
  };

  it('answers only once he is well on a stone, one row at a time', () => {
    const c = new Crossing(words, spots);
    expect(stay(c, 0, 15)).toBeNull();
    expect(c.step({ x: 0, z: 13.4 }, 0.05)).toEqual({ row: 0, column: 1, right: true });
    expect(c.safe).toEqual({ x: 0, z: 13.2 });
    expect(c.wanted).toBe('I');
    expect(stay(c, 0, 10.7)).toEqual({ row: 1, column: 1, right: false });
    expect(c.wanted).toBe('I');
    expect(stay(c, -2.5, 10.8)).toEqual({ row: 1, column: 0, right: true });
    expect(c.done).toBe(true);
    expect(stay(c, 0, 0)).toBeNull();
  });

  it('forgives running over the stone beside the right one', () => {
    const c = new Crossing([{ words: ['a', 'the', 'is'], answer: 2 }], spots);
    // Slantwise from the left at a run, 6.4 m a second, over the middle one and on to the right.
    for (let x = -2.55; x < 1.7; x += 6.4 / 60) expect(c.step({ x, z: 13.2 }, 1 / 60)?.right ?? true).toBe(true);
    c.row = 0;
    expect(stay(c, 0, 13.2, 0.2)).toBeNull();
    expect(c.step({ x: 2.4, z: 13.2 }, 0.05)?.right).toBe(true);
  });

  it('cannot be got round by walking between two stones', () => {
    expect(new Crossing(words, spots).step({ x: 1.3, z: 12.2 }, 0.05)).not.toBeNull();
  });
});

/** The whole lake without a picture: every clip ends as soon as it is asked for. */
function lake(progress: TripProgress = freshTrip()) {
  const spoken: string[] = [], did: string[] = [], pages: string[] = [];
  let ended: (() => void) | null = null;
  const backend: ClipBackend = { has: () => true, play: (key, onEnded) => { spoken.push(key); ended = onEnded; return { stop: () => { ended = null; } }; } };
  const sound = new PhonemeSequencer(backend);
  const note = (name: string) => (...args: unknown[]): void => { did.push([name, ...args.filter((a) => typeof a !== 'object')].join(' ')); };
  const stage: Stage = {
    restore: note('restore'), raise: note('raise'), setOpen: note('open'), lower: note('lower'), light: note('light'), right: note('right'),
    sink: note('sink'), refloat: note('refloat'), openLock: note('lock'), wake: note('wake'), release: note('release'),
  };
  const notebook = {
    show: (lines: readonly NoteLine[], known: number) => { pages.push(`${lines.map((l) => `${l.word}:${l.state}`).join(' ')} ${known}`); },
    close: () => { pages.push('closed'); },
  };
  const shot = { eye: [0, 0, 0], at: [0, 0, 1] } as const;
  const camera = new Cutaway();
  const keepers = Array.from({ length: 8 }, (_, i) => ({ x: 50 + 5 * i, y: 0, z: 50 }));
  const hunt: ScrollHunt = new ScrollHunt({
    keepers, notebook, progress, sound, lines: LAKE_LINES, annette: { x: -4, y: 0, z: 20 }, random: seededRandom(7),
    scrolls: { deal: note('deal'), unroll: note('unroll'), roll: note('roll'), give: note('give') }, onRight: () => undefined, onDone: () => game.huntDone(),
  });
  const game: LakeTrip = new LakeTrip({
    progress, sound, stage, camera, notebook, lines: LAKE_LINES, spots, shore: { x: 0, z: 17 }, groundY: () => 0,
    shots: { stones: shot, locks: spots.rows.map(() => shot), giant: shot, dragon: shot },
    startHunt: (words) => hunt.begin(words), onCheer: () => undefined, onCheck: () => undefined, random: seededRandom(4),
  });
  const at: Vec3 = { x: 0, y: 0, z: 22 };
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 0.05) {
      const end = ended;
      ended = null;
      end?.();
      camera.update(0.05);
      if (game.phase === 'hunting') hunt.step(0.05, at);
      game.step(0.05, at);
      if (game.hop) Object.assign(at, game.hop);
    }
  };
  const until = (done: () => boolean): void => { for (let i = 0; i < 900 && !done(); i++) wait(0.1); expect(done()).toBe(true); };
  const open = (word: string | null): void => { hunt.open.find((one) => one.id === `keeper ${hunt.held.indexOf(word)}`)?.activate(); };
  const findAll = (): void => { while (game.phase === 'hunting') { open(hunt.wanted); wait(8); } };
  const answer = (): number => { const row = game.crossing?.words[game.crossing.row]; return row ? row.answer : -1; };
  const stand = (row: number, column: number): void => { at.x = spots.columns[column]; at.z = spots.rows[row]; };
  /** Over the stones, stepping wrong first in these rows. */
  const cross = (wrong: readonly number[] = []): void => {
    until(() => game.phase === 'crossing');
    for (let row = 0; row < 5; row++) {
      if (wrong.includes(row)) { stand(row, (answer() + 1) % 3); wait(1.6); }
      stand(row, answer());
      wait(0.3);
    }
  };
  return { game, hunt, progress, spoken, did, pages, at, wait, until, open, findAll, answer, stand, cross };
}

describe('ScrollHunt', () => {
  it('writes the right word in the notebook and asks for the next', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.wait(0.5);
    expect(t.hunt.wanted).toBe('the');
    expect(t.hunt.open).toHaveLength(5);
    t.open('the');
    expect(t.did.at(-1)).toMatch(/^unroll/);
    t.wait(8);
    expect(t.pages).toContain('the:written and:empty a:empty is:empty I:empty 0');
    expect(t.pages.at(-1)).toBe('closed');
    expect(t.hunt.wanted).toBe('and');
    expect(t.hunt.open).toHaveLength(4);
  });

  it('reads a wrong scroll to him, rolls it up and still wants the same word', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.wait(0.5);
    t.spoken.length = 0;
    t.open('is');
    t.wait(6);
    expect(t.spoken.slice(0, 4)).toEqual([LAKE_LINES.says, 'word_is', LAKE_LINES.keep[1], 'word_the']);
    expect(t.did.at(-1)).toMatch(/^roll/);
    expect(t.pages).toEqual([]);
    expect(t.hunt.wanted).toBe('the');
    expect(t.hunt.open).toHaveLength(5);
  });

  it('gives known words to a few keepers once there are any', () => {
    const progress = { ...freshTrip(), told: true };
    mark(progress, right(trickyWords.slice(0, 5)));
    const t = lake(progress);
    t.game.begin();
    expect(t.hunt.open).toHaveLength(7);
    expect(t.hunt.held.filter((word) => word === null)).toHaveLength(1);
  });
});

describe('LakeTrip', () => {
  it('tells of the lake first, and only once', () => {
    const t = lake();
    t.game.begin();
    t.wait(14);
    expect(t.spoken.slice(0, 3)).toEqual([LAKE_LINES.intro, LAKE_LINES.story, LAKE_LINES.how]);
    const again = lake(t.progress);
    again.game.begin();
    again.wait(0.2);
    expect(LAKE_LINES.ask).toContain(again.spoken[0]);
  });

  it('puts him back on his last stone after a wrong one, and says the same word again', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.until(() => t.game.phase === 'crossing');
    t.stand(0, t.answer());
    t.wait(0.3);
    const word = t.game.crossing?.wanted;
    t.stand(1, (t.answer() + 1) % 3);
    t.wait(0.4);
    expect(t.game.holding).toBe(true);
    t.wait(1.5);
    expect(t.game.phase).toBe('crossing');
    expect(t.at.z).toBeCloseTo(spots.rows[0]);
    expect(t.spoken.at(-1)).toBe(`word_${word}`);
  });

  it('checks each word stepped on at once, and brings the missed ones back in the next round', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.cross([1, 3]);
    const missed = [1, 3].map((row) => { const { words, answer } = t.game.crossing!.words[row]; return words[answer]; }); // the crossing is there: it was just walked
    t.until(() => t.game.phase === 'returning');
    const page = t.pages.filter((one) => one !== 'closed').at(-1) ?? '';
    expect(page.match(/:right/g)).toHaveLength(3);
    for (const word of missed) expect(page).toContain(`${word}:again`);
    expect(t.spoken).toContain(LAKE_LINES.some);
    // Three words are not enough for a lock.
    expect(t.did.filter((one) => one.startsWith('lock'))).toEqual([]);
    expect(t.spoken.at(-1)).toBe(LAKE_LINES.back);
    t.at.z = 20;
    t.wait(0.5);
    expect(t.game.phase).toBe('hunting');
    expect(t.hunt.wanted).toBe(missed[0]);
    for (const word of missed) expect(t.hunt.held).toContain(word);
  });

  it('opens the locks as the checks add up, and frees the dragon when every word is known', () => {
    const t = lake();
    t.game.begin();
    t.until(() => t.game.phase === 'hunting');
    for (let round = 0; round < 5; round++) {
      t.findAll();
      t.cross();
      t.until(() => t.game.phase === 'returning' || t.game.phase === 'free');
      expect(t.did).toContain(`lock ${round}`);
      expect(t.progress.known).toHaveLength(Math.min(23, 5 * (round + 1)));
      t.at.z = 22;
      t.wait(0.5);
    }
    expect(t.did.indexOf('wake')).toBeLessThan(t.did.indexOf('release'));
    expect(t.game.phase).toBe('free');
    expect(t.spoken).toContain(LAKE_LINES.free);
  });

  it('remembers the checks even if he leaves before walking back', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.cross();
    expect(t.progress.known).toHaveLength(5);
  });
});
