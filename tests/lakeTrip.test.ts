import { describe, expect, it } from 'vitest';
import { LAKE_LINES, SOUNDS } from '../src/assets/manifest';
import { PhonemeSequencer, type ClipBackend } from '../src/audio/PhonemeSequencer';
import { Cutaway } from '../src/camera/Cutaway';
import type { Vec3 } from '../src/core/contracts';
import { Crossing } from '../src/game/Crossing';
import { LakeTrip, type Stage } from '../src/game/LakeTrip';
import { FINALE, PARTY } from '../src/game/finale';
import type { NoteLine } from '../src/game/Notebook';
import { ScrollHunt } from '../src/game/ScrollHunt';
import { crossingRows, freshTrip, LOCKS, mark, nextRound, trickyKeys, trickyWords, type TripProgress } from '../src/game/trickyWords';
import { seededRandom } from '../src/world/GrassRug';
import { LAKE } from '../src/world/lakeScene';

const spots = { rows: [13.2, 10.6, 8, 5.4, 2.8], columns: [-2.55, 0, 2.55] };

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
      expect(mark(progress, words)).toEqual([round]);
      expect(progress.free).toBe(round === 4);
    }
    expect(met).toEqual(trickyWords);
    expect(nextRound(progress)).toEqual([]);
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
    expect(c.wanted).toBe('I');
    expect(stay(c, 0, 10.7)).toEqual({ row: 1, column: 1, right: false });
    expect(c.wanted).toBe('I');
    expect(stay(c, -2.5, 10.8)).toEqual({ row: 1, column: 0, right: true });
    expect(c.done).toBe(true);
    expect(stay(c, 0, 0)).toBeNull();
  });

  it('lets him stand on any stone of a row that is done', () => {
    const c = new Crossing(words, spots);
    expect(c.step({ x: 0, z: 13.2 }, 0.05)?.right).toBe(true);
    for (const x of spots.columns) expect(stay(c, x, 13.2, 1)).toBeNull();
    expect(c.row).toBe(1);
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
    restore: note('restore'), raise: note('raise'), setOpen: note('open'), lower: note('lower'), light: note('light'), clear: note('clear'), splash: note('splash'), whisk: note('whisk'),
    sink: note('sink'), refloat: note('refloat'), openLock: note('lock'), readyLever: note('lever'), reach: note('reach'), stir: note('stir'), wake: note('wake'), release: note('release'), celebrate: note('fireworks'), inviteAnnette: note('annette'), inviteKeeper: note('keeper'), dance: note('dance'),
  };
  const notebook = {
    show: (lines: readonly NoteLine[], known: number) => { pages.push(`${lines.map((l) => `${l.word}:${l.state}`).join(' ')} ${known}`); },
    close: () => { pages.push('closed'); },
  };
  const shot = { eye: [0, 0, 0], at: [0, 0, 1] } as const;
  const camera = new Cutaway();
  const keepers = Array.from({ length: 8 }, (_, i) => ({ x: 50 + 5 * i, y: 0, z: 50 }));
  const walk = { toBoard: note('to the board'), goHome: note('home'), walking: false };
  const hunt: ScrollHunt = new ScrollHunt({
    keepers, notebook, walk, progress, sound, lines: LAKE_LINES, annette: { x: -4, y: 0, z: 20 }, random: seededRandom(7),
    scrolls: { deal: note('deal'), nod: note('nod'), take: note('take'), handOver: note('handOver') }, onRight: () => undefined, onDone: () => game.huntDone(),
  });
  const game: LakeTrip = new LakeTrip({
    progress, sound, stage, camera, notebook, walk, lines: LAKE_LINES, spots, shore: { x: 0, z: 17 }, water: -0.5, groundY: () => 0,
    shots: { sleeper: [{ ...shot, seconds: 0 }, { ...shot, seconds: 6 }], stones: shot, board: shot, reach: spots.rows.map(() => [{ ...shot, seconds: 0 }, { ...shot, seconds: 7 }]), finale: [{ ...shot, seconds: FINALE.done }] },
    startHunt: (words) => hunt.begin(words), onCheer: () => undefined, onCheck: () => undefined, onLever: note('clunk'), onTuneUp: note('tuneUp'), onMusic: note('music'), toDance: note('toDance'), dancers: 8, onSplash: note('wet'), onStir: note('rumble'), onWhisk: () => undefined, random: seededRandom(4),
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
      if (game.fall) Object.assign(at, game.fall.at);
    }
  };
  const until = (done: () => boolean): void => { for (let i = 0; i < 1200 && !done(); i++) wait(0.1); expect(done()).toBe(true); };
  const open = (word: string | null): void => { hunt.open.find((one) => one.id === `keeper ${hunt.held.indexOf(word)}`)?.activate(); };
  /** Under his arm to Annette, and off again. */
  const deliver = (): void => { at.x = -4; at.z = 21; wait(8); at.x = 0; at.z = 24; };
  const findAll = (): void => { while (game.phase === 'hunting') { open(hunt.wanted); wait(3); deliver(); } };
  const answer = (): number => { const row = game.crossing?.words[game.crossing.row]; return row ? row.answer : -1; };
  const stand = (row: number, column: number): void => { at.x = spots.columns[column]; at.z = spots.rows[row]; };
  const cross = (): void => {
    until(() => game.phase === 'crossing');
    for (let row = 0; row < 5; row++) { stand(row, answer()); wait(0.3); }
  };
  /** Up the steps, and the lever. */
  const pull = (): void => { until(() => game.phase === 'lever'); at.x = 2.7; at.z = -3; game.pull(); };
  return { pull, game, hunt, progress, spoken, did, pages, at, wait, until, open, deliver, findAll, answer, stand, cross, walk, camera };
}

describe('ScrollHunt', () => {
  it('has him carry the right scroll to Annette, who writes it in the notebook', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.wait(0.5);
    expect(t.hunt.wanted).toBe('the');
    expect(t.hunt.open).toHaveLength(5);
    t.open('the');
    expect(t.hunt.holding).toBe(true);
    t.wait(3);
    expect(t.did.at(-1)).toMatch(/^take/);
    expect(t.hunt.carrying).toBe('the');
    expect(t.hunt.holding).toBe(false);
    expect(t.spoken.at(-1)).toBe(LAKE_LINES.bring);
    // One at a time, and nothing is written until she has it.
    expect(t.hunt.open).toHaveLength(0);
    expect(t.pages).toEqual([]);
    t.spoken.length = 0;
    t.deliver();
    // To the board with it, where the notebook is, and back.
    expect(t.did.slice(-3)).toEqual(['handOver', 'to the board', 'home']);
    expect(t.spoken.slice(0, 3)).toEqual([LAKE_LINES.yes[0], LAKE_LINES.write, 'word_the']);
    expect(t.pages).toContain('the:written and:empty a:empty is:empty I:empty 0');
    expect(t.pages.at(-1)).toBe('closed');
    expect(t.hunt.wanted).toBe('and');
    expect(t.hunt.open).toHaveLength(4);
  });

  it('reads a wrong scroll to him, leaves it open and still wants the same word', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.wait(0.5);
    t.spoken.length = 0;
    t.open('is');
    t.wait(6);
    expect(t.spoken.slice(0, 4)).toEqual([LAKE_LINES.says, 'word_is', LAKE_LINES.keep[1], 'word_the']);
    expect(t.did.at(-1)).toMatch(/^nod/);
    expect(t.pages).toEqual([]);
    expect(t.hunt.wanted).toBe('the');
    expect(t.hunt.open).toHaveLength(5);
  });

  it('sets the scrolls out before the first is asked for, and leaves them where they are then', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.hunt.setOut(trickyWords.slice(0, 5));
    expect(t.hunt.wanted).toBeNull();
    const held = [...t.hunt.held];
    t.game.begin();
    expect(t.hunt.held).toEqual(held);
    expect(t.did.filter((one) => one.startsWith('deal'))).toHaveLength(1);
  });

  it('gives known words to a few keepers once there are any', () => {
    const progress = { ...freshTrip(), told: true };
    mark(progress, trickyWords.slice(0, 5));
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
    t.wait(22);
    expect(t.did.filter((one) => one.startsWith('stir'))).toHaveLength(1);
    // Well under her voice.
    expect(t.did).toContain('rumble 7.2 0.35');
    expect(t.spoken.slice(0, 3)).toEqual([LAKE_LINES.intro, LAKE_LINES.story, LAKE_LINES.how]);
    const again = lake(t.progress);
    again.game.begin();
    again.wait(0.2);
    expect(LAKE_LINES.ask).toContain(again.spoken[0]);
  });

  it('drops him in the water after a wrong stone and puts him back at the beach, the rows he has done still done', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.until(() => t.game.phase === 'crossing');
    const { words } = t.game.crossing!; // it is there: he is crossing
    t.stand(0, t.answer());
    t.wait(0.3);
    t.stand(1, (t.answer() + 1) % 3);
    t.wait(1);
    expect(t.game.fall?.flailing).toBe(true);
    expect(t.game.holding).toBe(true);
    expect(t.at.y).toBeLessThan(-0.6);
    expect(t.did).toContain('wet');
    // Quick: walking again within two and a half seconds of the wrong step.
    t.wait(1.5);
    expect(t.game.phase).toBe('crossing');
    expect(t.game.fall).toBeNull();
    expect([t.at.x, t.at.z]).toEqual([0, 17]);
    expect(t.game.crossing?.row).toBe(1);
    expect(t.game.crossing?.words).toBe(words);
    expect(t.did.slice(-2)).toEqual(['refloat', 'light 1']);
    t.wait(1);
    expect(LAKE_LINES.splash).toContain(t.spoken.at(-3));
    expect(t.spoken.at(-1)).toBe(`word_${t.game.crossing?.wanted}`.toLowerCase());
    // Straight back over the dark row, on any stone of it, to where he fell.
    for (const column of [0, 1, 2]) { t.stand(0, column); t.wait(0.5); expect(t.game.phase).toBe('crossing'); }
    t.stand(1, t.answer());
    t.wait(0.3);
    expect(t.game.crossing?.row).toBe(2);
  });

  it('counts every word as known once he is over, however often he fell', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.until(() => t.game.phase === 'crossing');
    for (let fall = 0; fall < 2; fall++) { t.stand(0, (t.answer() + 1) % 3); t.wait(3); }
    t.cross();
    t.pull();
    t.until(() => t.game.phase === 'returning');
    expect(t.pages.filter((one) => one !== 'closed').at(-1)?.match(/:right/g)).toHaveLength(5);
    expect(t.progress.known).toEqual(expect.arrayContaining(trickyWords.slice(0, 5)));
    expect(t.did).toContain('lock 0');
    t.at.z = 20;
    t.wait(0.5);
    expect(t.game.phase).toBe('hunting');
    expect(t.hunt.wanted).toBe(trickyWords[5]);
  });

  it('opens the locks as the checks add up, and frees the dragon when every word is known', () => {
    const t = lake();
    t.game.begin();
    t.until(() => t.game.phase === 'hunting');
    for (let round = 0; round < 5; round++) {
      t.findAll();
      t.cross();
      t.pull();
      t.until(() => t.game.phase === 'returning' || t.game.phase === 'free');
      expect(t.did).toContain(`lock ${round}`);
      expect(t.progress.known).toHaveLength(Math.min(23, 5 * (round + 1)));
      t.at.z = 22;
      t.wait(0.5);
    }
    expect(t.did.indexOf('wake')).toBeLessThan(t.did.indexOf('release'));
    expect(t.game.phase).toBe('free');
    expect(t.spoken).toContain(LAKE_LINES.free);
    expect(t.spoken.at(-1)).toBe(LAKE_LINES.dance);
    const party = t.did.slice(t.did.indexOf('release')).filter((one) => /^(release|toDance|annette|keeper|dance|music|refloat)/.test(one));
    expect(party).toEqual(['release', 'toDance', 'annette', ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `keeper ${i}`), 'dance true', 'music true', 'refloat'].sort((a, b) => party.indexOf(a) - party.indexOf(b)));
    // The band packs up in the end, and the lever has it play again.
    expect(t.game.leverReady).toBe(false);
    t.wait(PARTY);
    expect(t.did.at(-1)).toBe('music false');
    expect(t.game.leverReady).toBe(true);
    t.game.pull();
    expect(t.did.at(-1)).toBe('music true');
  });

  it('checks the words at the community board, and gives him back the camera before he goes to the lever', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.pages.length = 0;
    t.cross();
    t.until(() => t.pages.length > 0);
    expect(t.did.at(-1)).toBe('to the board');
    expect(t.camera.arrived).toBe(true);
    t.until(() => t.pages.at(-1) === 'closed');
    expect(t.camera.share).toBeGreaterThan(0.9);
    t.until(() => t.game.phase === 'lever');
    expect(t.camera.active).toBe(false);
    expect(t.did).toContain('home');
  });

  it('writes nothing until she has walked to the board', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.wait(0.5);
    t.open('the');
    t.wait(3);
    t.walk.walking = true;
    t.deliver();
    expect(t.pages).toEqual([]);
    t.walk.walking = false;
    t.wait(8);
    expect(t.pages.at(-1)).toBe('closed');
  });

  it('waits at the lever for as long as he likes, then has the giant reach for one lock', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.game.pull();
    expect(t.did).not.toContain('clunk');
    t.cross();
    t.until(() => t.game.phase === 'lever');
    expect(t.game.holding).toBe(false);
    expect(t.spoken.at(-1)).toBe(LAKE_LINES.lever);
    t.spoken.length = 0;
    t.wait(25);
    expect(t.game.phase).toBe('lever');
    expect(t.spoken).toEqual([LAKE_LINES.lever, LAKE_LINES.lever]);
    expect(t.did).not.toContain('reach 0');
    t.game.pull();
    t.wait(1);
    expect(t.game.holding).toBe(true);
    t.game.pull();
    t.until(() => t.game.phase === 'returning');
    expect(t.did.filter((one) => /^(reach|lock|clunk)/.test(one))).toEqual(['reach 0', 'clunk', 'lock 0']);
    expect(t.spoken).toContain(LAKE_LINES.wake);
    expect(t.spoken.at(-1)).toBe(LAKE_LINES.lock);
  });

  it('remembers the checks even if he leaves before walking back', () => {
    const t = lake({ ...freshTrip(), told: true });
    t.game.begin();
    t.findAll();
    t.cross();
    expect(t.progress.known).toHaveLength(5);
  });
});
