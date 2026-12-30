import type { SoundPlayer, Vec3 } from '../core/contracts';
import { FLIGHT, type CutawayShot, type FlightOptions, type FlightStop } from '../camera/Cutaway';
import { Crossing, type CrossingSpots } from './Crossing';
import { BREACHES, FINALE, PARTY } from './finale';
import { GIANT } from './giantMoves';
import { wordKey } from './letterRounds';
import type { BoardWalk } from './ScrollHunt';
import { Script } from './Script';
import { openNotebook, type NoteLine, type Notebook } from './Notebook';
import { crossingRows, mark, nextRound, type TripProgress, type WordRow } from './trickyWords';

export interface LakeLines {
  intro: string; story: string; how: string; stones: string; lever: string; wake: string; lock: string; free: string; dance: string;
  /** Over the notebook: opening it, and every word checked. */
  check: string; all: string;
  step: readonly string[]; splash: readonly string[];
}

/** What the lake does, for the drawing side to carry out. */
export interface Stage {
  /** As it was left: this many locks open, and the dragon out or not. */
  restore(locks: number, free: boolean): void;
  /** The scrolls fly out over the lake and come up again as stones with these words on them. */
  raise(rows: readonly WordRow[]): void;
  /** Whether he may walk out on the stones. */
  setOpen(open: boolean): void;
  lower(): void;
  /** Light the row he must choose from; null for none. */
  light(row: number | null): void;
  /** The right stone: its whole row turns dark, to show that every stone of it now holds. */
  clear(row: number, column: number): void;
  sink(row: number, column: number): void;
  splash(at: Vec3): void;
  /** Annette's magic, where he is taken from and where he is put down. */
  whisk(at: Vec3): void;
  /** Every stone back up. Rows that are done stay dark. */
  refloat(): void;
  /** The lever by the giant waits to be pulled, or has been. */
  readyLever(ready: boolean): void;
  /** The giant wakes and goes for this lock, keeping to GIANT's times. */
  reach(lock: number): void;
  /** The heart comes off it, and its chain falls. */
  openLock(index: number): void;
  /** The one under the lake moves: he wriggles, the water shakes, and the locks with it. */
  stir(seconds: number): void;
  /** The giant is awake for good. */
  wake(): void;
  /** The dragon wakes, and is off. */
  release(): void;
  /** Fireworks over the hills. */
  celebrate(on: boolean): void;
  /** Onto the island to dance: Annette, and the keepers one by one. */
  inviteAnnette(): void;
  inviteKeeper(index: number): void;
  dance(on: boolean): void;
}

export interface LakeTripOptions {
  progress: TripProgress;
  sound: SoundPlayer;
  lines: LakeLines;
  stage: Stage;
  camera: { start(shot: CutawayShot, hold: number): void; fly(stops: readonly FlightStop[], options: FlightOptions): void; skip(): void; readonly active: boolean; readonly arrived: boolean };
  shots: { sleeper: readonly FlightStop[]; stones: CutawayShot; board: CutawayShot; reach: readonly (readonly FlightStop[])[]; finale: readonly FlightStop[] };
  spots: CrossingSpots;
  /** The beginning of the stones, where he is put down after a fall; further from the water than this he is ashore. */
  shore: { x: number; z: number };
  /** Height of the lake's surface. */
  water: number;
  groundY: (x: number, z: number) => number;
  notebook: Notebook;
  walk: BoardWalk;
  /** Give the keepers these words to hold, and have Annette ask for the first. */
  startHunt: (words: readonly string[]) => void;
  /** Something went well: a sound and a cheer. */
  onCheer: () => void;
  /** A check goes in: a smaller sound. */
  onCheck: () => void;
  onLever: () => void;
  /** The band gets ready; the band plays, or stops. */
  onTuneUp: () => void;
  onMusic: (playing: boolean) => void;
  /** Puts him where he is to dance. */
  toDance: () => void;
  /** How many keepers there are to ask. */
  dancers: number;
  /** The lake shakes for this long, at this share of its full loudness. */
  onStir: (seconds: number, share: number) => void;
  onSplash: () => void;
  onWhisk: () => void;
  random?: () => number;
}

type Phase = 'telling' | 'hunting' | 'rising' | 'crossing' | 'falling' | 'checking' | 'lever' | 'waking' | 'returning' | 'free';
interface Cue { at: number; run: () => void }

/** A wrong stone: off it into the water, arms going, then away to the beach. Quick, so that trying again is no punishment. */
const DROP = 0.3;
const FLAIL = 1.15;
const VANISH = 0.25;
const APPEAR = 0.3;
/** How deep he goes in, and how much he bobs. */
const DEEP = 0.3;
const BOB = 0.13;
/** Over the lake for the story: she speaks as the camera gets there, and he stirs as she says "something". */
const STORY_AT = 1.5;
const STIR_AT = 2.5;
const STIR_SECONDS = 7.2;
/** She tells the story over it: loud, it buried her words. */
const STORY_RUMBLE = 0.35;
const STORY_HOLD = 1.8;
/** A lock comes off, and he feels it. */
const LOCK_STIR = 2.4;
/** With his hand on his heart. */
const REACH_HOLD = 1.6;
/** Into the finale from the pull of the last lever: as the camera has come to his chest. */
export const FINALE_FROM = GIANT.set - 0.3;
/** Quiet this long, and she says it again: the word, or where to go. */
const IDLE = 9;

/**
 * The tricky words, round by round: Annette's hunt for the scrolls, the same words called out over the stepping stones,
 * then the notebook, where each word gets its check. A wrong stone only sends him back to the beach.
 * As the checks add up he may pull the lever by the giant, who wakes and takes off a lock; with the last one the dragon is free.
 */
export class LakeTrip {
  phase: Phase = 'telling';
  crossing: Crossing | null = null;
  /** Where he is from a wrong stone until he is back on the beach, and how he looks; null when he moves himself. */
  fall: { at: Vec3; flailing: boolean; size: number } | null = null;
  private script: Script | null = null;
  /** Seconds into the sight of what is under the lake. */
  private told: number | null = null;
  /** Locks he may open with the lever. */
  private due: number[] = [];
  /** Seconds the dancing still goes on. */
  private partyLeft = 0;
  private cues: Cue[] = [];
  private cueTime = 0;
  private then: () => void = () => undefined;
  private fallTime = 0;
  private fallFrom: Vec3 = { x: 0, y: 0, z: 0 };
  private idle = 0;
  private round: readonly string[] = [];
  private stepLine = 0;
  private splashLine = 0;

  constructor(private readonly options: LakeTripOptions) {}

  /** He may not walk while he is being put back or shown something. */
  get holding(): boolean {
    return this.phase === 'falling' || this.phase === 'checking' || this.phase === 'waking' || this.options.camera.active;
  }

  begin(): void {
    const { progress, stage, lines, sound, camera, shots } = this.options;
    stage.restore(progress.locks, progress.free);
    if (progress.free) {
      this.options.onTuneUp();
      stage.readyLever(true);
      this.phase = 'free';
      stage.setOpen(true);
      return;
    }
    if (progress.told) {
      this.hunt();
      return;
    }
    this.phase = 'telling';
    this.script = new Script(() => this.quiet, [
      { run: () => sound.playSequence([lines.intro]), pause: 0.5 },
      { run: () => { camera.fly(shots.sleeper, { hold: STORY_HOLD }); this.told = 0; }, pause: 0.5 },
      { run: () => sound.playSequence([lines.how]), pause: 0.6 },
      { run: () => { progress.told = true; this.hunt(); }, pause: 0 },
    ]);
  }

  /** Every word of the round is in the notebook. */
  huntDone(): void {
    const { progress, stage, lines, sound, camera, shots, spots, random } = this.options;
    this.phase = 'rising';
    const rows = crossingRows(this.round, progress.known, spots.rows.length, spots.columns.length, random);
    this.crossing = new Crossing(rows, spots);
    this.script = new Script(() => this.quiet, [
      { run: () => { stage.raise(rows); camera.start(shots.stones, 3.4); sound.playSequence([lines.stones]); }, pause: 0.3 },
      { run: () => { this.phase = 'crossing'; stage.setOpen(true); stage.light(0); this.ask(); }, pause: 0 },
    ]);
  }

  /** He pressed the button on the stones: the word again. */
  again(): void {
    if (this.phase === 'crossing' && !this.options.sound.busy) this.ask();
  }

  step(dt: number, at: Vec3): void {
    if (this.told !== null) this.tell(dt, this.told);
    if (this.partyLeft > 0) {
      this.partyLeft -= dt;
      if (this.partyLeft <= 0) this.party(false);
    }
    if (this.phase === 'telling' || this.phase === 'rising' || this.phase === 'checking') this.script?.step(dt);
    else if (this.phase === 'crossing') this.cross(dt, at);
    else if (this.phase === 'falling') this.stepFall(dt);
    else if (this.phase === 'lever') this.waitForLever(dt);
    else if (this.phase === 'waking') this.stepCues(dt);
    else if (this.phase === 'returning' && !this.options.sound.busy && at.z > this.options.shore.z) {
      this.options.stage.setOpen(false);
      this.options.stage.lower();
      this.hunt();
    }
  }

  private waitForLever(dt: number): void {
    const { sound, lines } = this.options;
    this.idle = sound.busy ? 0 : this.idle + dt;
    if (this.idle <= IDLE) return;
    this.idle = 0;
    sound.playSequence([lines.lever]);
  }

  private tell(dt: number, before: number): void {
    const { sound, lines } = this.options;
    const now = before + dt;
    this.told = now;
    if (before < STORY_AT && now >= STORY_AT) sound.playSequence([lines.story]);
    if (before < STIR_AT && now >= STIR_AT) {
      this.stir(STIR_SECONDS, STORY_RUMBLE);
      this.told = null;
    }
  }

  private stir(seconds: number, share = 1): void {
    this.options.stage.stir(seconds);
    this.options.onStir(seconds, share);
  }

  private get quiet(): boolean {
    return !this.options.sound.busy && !this.options.camera.active;
  }

  private hunt(): void {
    this.phase = 'hunting';
    this.crossing = null;
    this.round = nextRound(this.options.progress);
    this.options.startHunt(this.round);
  }

  private ask(...before: string[]): void {
    const { sound, lines } = this.options;
    const wanted = this.crossing?.wanted;
    if (!wanted) return;
    this.idle = 0;
    sound.playSequence([...before, lines.step[this.stepLine++ % lines.step.length], wordKey(wanted)]);
  }

  private cross(dt: number, at: Vec3): void {
    const { crossing, options: { stage, sound, onCheer } } = this;
    if (!crossing) return;
    const step = crossing.step(at, dt);
    if (step?.right) {
      stage.clear(step.row, step.column);
      onCheer();
      if (crossing.done) this.arrive();
      else {
        stage.light(crossing.row);
        this.ask();
      }
    } else if (step) {
      stage.sink(step.row, step.column);
      stage.light(null);
      sound.stop();
      this.phase = 'falling';
      this.fallTime = 0;
      this.fallFrom = { ...at };
      this.fall = { at: { ...at }, flailing: true, size: 1 };
    } else if (!sound.busy) {
      this.idle += dt;
      if (this.idle > IDLE) this.ask();
    }
  }

  /** Into the water, arms going, and by Annette's magic back to the beach. The rows he has done still hold, so he can walk straight back. */
  private stepFall(dt: number): void {
    const { shore, groundY, water, stage, lines, onSplash, onWhisk } = this.options;
    const from = this.fallFrom;
    const before = this.fallTime;
    const now = (this.fallTime += dt);
    const passed = (moment: number): boolean => before < moment && now >= moment;
    const gone = DROP + FLAIL + VANISH;
    // One whole step on the beach itself before he moves again, or he would land a little short.
    if (before >= gone + APPEAR) {
      this.fall = null;
      this.phase = 'crossing';
      return;
    }
    const wet = { x: from.x, y: water - DEEP, z: from.z };
    const beach = { x: shore.x, y: groundY(shore.x, shore.z) + 0.02, z: shore.z };
    if (passed(DROP)) {
      stage.splash({ ...wet, y: water });
      onSplash();
    }
    if (passed(DROP + FLAIL)) {
      stage.whisk(wet);
      onWhisk();
    }
    if (passed(gone)) {
      stage.whisk(beach);
      stage.refloat();
      stage.light(this.crossing?.row ?? null);
      this.ask(lines.splash[this.splashLine++ % lines.splash.length]);
    }
    if (now < gone) {
      const drop = Math.min(1, now / DROP);
      const y = from.y + (wet.y - from.y) * drop * drop + BOB * Math.sin(Math.max(0, now - DROP) * 11);
      this.fall = { at: { ...wet, y }, flailing: true, size: Math.min(1, Math.max(0.01, (gone - now) / VANISH)) };
    } else this.fall = { at: beach, flailing: false, size: Math.min(1, Math.max(0.01, (now - gone) / APPEAR)) };
  }

  /** Over the lake: the camera goes back to the community board, where Annette opens the notebook and they check each word he was called to. */
  private arrive(): void {
    const { progress, stage, sound, lines, notebook, camera, shots, walk, onCheer, onCheck } = this.options;
    stage.light(null);
    stage.refloat();
    const words = (this.crossing?.words ?? []).map(({ words: row, answer }) => row[answer]);
    // Marked at once, so that going home now loses nothing.
    const opened = mark(progress, words);
    const page = (upTo: number): void => openNotebook(notebook, words.map((word, i): NoteLine => ({ word, state: i < upTo ? 'right' : 'written' })), progress);
    this.phase = 'checking';
    // Everything here is said while the camera is at the board, which stays until it is told to go.
    this.script = new Script(() => !sound.busy && !walk.walking && (!camera.active || camera.arrived), [
      { run: () => undefined, pause: 0.7 },
      { run: () => { walk.toBoard(); camera.start(shots.board, Infinity); }, pause: 0.2 },
      { run: () => { page(0); sound.playSequence([lines.check]); }, pause: 0.3 },
      ...words.map((word, i) => ({ run: () => { page(i + 1); onCheck(); sound.playSequence([wordKey(word)]); }, pause: 0.35 })),
      { run: () => { onCheer(); sound.playSequence([lines.all]); }, pause: 1.4 },
      { run: () => { notebook.close(); camera.skip(); }, pause: FLIGHT + 0.1 },
      { run: () => { walk.goHome(); this.toLever(opened); }, pause: 0 },
    ]);
  }

  /** The checks are in: up the steps to the lever, if a lock is due. */
  private toLever(opened: readonly number[]): void {
    const { stage, sound, lines } = this.options;
    if (!opened.length) {
      this.goBack();
      return;
    }
    this.due = [...opened];
    this.idle = 0;
    this.phase = 'lever';
    stage.readyLever(true);
    sound.playSequence([lines.lever]);
  }

  /** Straight to the lever as if he had just crossed, to try it out. */
  skipToLever(): void {
    const { progress, stage } = this.options;
    if (progress.free) return;
    this.script = null;
    stage.setOpen(true);
    this.toLever(mark(progress, nextRound(progress)));
  }

  /** Whether the lever does anything now: the next lock, or, once every lock is off, the party again. */
  get leverReady(): boolean {
    return this.phase === 'lever' || (this.phase === 'free' && this.partyLeft <= 0);
  }

  /** He pulls it, and the giant wakes: his hand goes out over the water and takes the heart off the lock. */
  pull(): void {
    if (this.phase === 'free' && this.partyLeft <= 0) {
      const { stage, onLever, dancers } = this.options;
      onLever();
      // On a later visit they are all back in their own places.
      stage.inviteAnnette();
      for (let i = 0; i < dancers; i++) stage.inviteKeeper(i);
      this.party(true);
      return;
    }
    if (this.phase !== 'lever') return;
    const lock = this.due.shift();
    if (lock === undefined) return;
    const last = this.options.progress.free && this.due.length === 0;
    const { progress, stage, shots, camera, sound, lines, onLever, onStir, onCheer, onCheck, onTuneUp } = this.options;
    sound.stop();
    this.play([
      { at: 0, run: () => { stage.readyLever(false); stage.reach(lock); onLever(); onStir(GIANT.reach, 1); camera.fly(last ? [...shots.reach[lock], ...shots.finale] : shots.reach[lock], { hold: last ? 0 : REACH_HOLD }); if (last) onTuneUp(); } },
      { at: GIANT.look, run: () => { if (lock === 0) sound.playSequence([lines.wake]); } },
      { at: GIANT.pull, run: () => { stage.openLock(lock); this.stir(LOCK_STIR); onCheer(); } },
      { at: GIANT.set, run: () => { onCheck(); if (progress.free) stage.wake(); } },
      { at: GIANT.done, run: () => undefined },
      ...(last ? this.finale(FINALE_FROM) : []),
    ], () => {
      if (this.due.length) this.toLever(this.due);
      else if (progress.free) this.phase = 'free';
      else this.goBack(lines.lock);
    });
  }

  private party(on: boolean): void {
    const { stage, onMusic } = this.options;
    this.partyLeft = on ? PARTY : 0;
    stage.readyLever(!on);
    stage.dance(on);
    stage.celebrate(on);
    onMusic(on);
  }

  /** Every lock is off: up comes the dragon, and everybody dances. Seconds from FINALE, begun as the giant's hand goes home. */
  private finale(from: number): Cue[] {
    const { stage, sound, lines, onSplash, onCheer, onStir, onWhisk, onCheck, toDance, dancers } = this.options;
    const at = (time: number, run: () => void): Cue => ({ at: from + time, run });
    return [
      at(FINALE.stir, () => { stage.stir(FINALE.swim + 0.6 - FINALE.stir); onStir(FINALE.swim + 1, 1); }),
      // The stones would be in his way.
      at(FINALE.eyes, () => stage.lower()),
      at(FINALE.swim, () => stage.release()),
      ...BREACHES.map((breach, i) => at(FINALE.swim + breach.at, () => {
        onSplash();
        if (i === 0) sound.playSequence([lines.free]);
        if (i === 2) stage.celebrate(true);
        if (breach.up) onCheer();
      })),
      at(FINALE.place, toDance),
      at(FINALE.annette, () => { stage.inviteAnnette(); onWhisk(); sound.playSequence([lines.dance]); }),
      ...Array.from({ length: dancers }, (_, i) => at(FINALE.keepers + i * 0.24, () => { stage.inviteKeeper(i); onCheck(); })),
      at(FINALE.music, () => this.party(true)),
      at(FINALE.done, () => stage.refloat()),
    ].sort((a, b) => a.at - b.at);
  }

  private goBack(line?: string): void {
    this.phase = 'returning';
    if (line) this.options.sound.playSequence([line]);
  }

  private play(cues: readonly Cue[], then: () => void): void {
    this.phase = 'waking';
    this.cues = [...cues];
    this.cueTime = 0;
    this.then = then;
  }

  /** One after another, each at its second; then on, once the camera is back with him. */
  private stepCues(dt: number): void {
    while (this.cues.length && this.cues[0].at <= this.cueTime) this.cues.shift()?.run();
    this.cueTime += dt;
    if (!this.cues.length && !this.options.camera.active) this.then();
  }
}
