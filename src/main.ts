import * as THREE from 'three';
import type { Activatable, BlockState, Vec3 } from './core/contracts';
import { FixedStepLoop } from './core/FixedStepLoop';
import { clamp, damp, nearSide } from './core/math';
import { RETRY_WAITS, retrying } from './core/retrying';
import { AssetLibrary, AssetLoadError } from './assets/AssetLibrary';
import { packedModelLoader } from './assets/packedModels';
import { ANNETTE_ASK, ANNETTE_PRAISE, BOOK_LINES, BOOK_VOICE, FONT, LAKE_LINES, LAKE_VOICE, ROUND_LINES, SOUNDS } from './assets/manifest';
import { CLEAR_MORNING, configureRenderer } from './assets/look/Daylight';
import { AudioEngine } from './audio/AudioEngine';
import { PhonemeSequencer } from './audio/PhonemeSequencer';
import { FollowCameraRig, screenToWorld } from './camera/FollowCameraRig';
import { createGameCamera } from './camera/applyRig';
import { Cutaway } from './camera/Cutaway';
import { LookoutWatch } from './camera/LookoutWatch';
import { boxOnScreen, overlaps, type ScreenRect } from './camera/onScreen';
import { viewAt } from './camera/viewField';
import { BOOK_VIEW, CHOOSE_VIEW, CLOSE_UP, FALL_VIEW, LETTER_HOLD, SCROLL_VIEW, SNAP_BACK, SNAP_RATE, SLIDE_VIEW, TALK, WALKING_VIEW } from './camera/views';
import { CarryRules } from './game/CarryRules';
import { roundLetters, roundWords, wordKey, type LetterRound } from './game/letterRounds';
import { deal, LetterHunt } from './game/LetterHunt';
import { freshPages, isComplete, PhonicsBook, STICKERS } from './game/PhonicsBook';
import { LakeTrip } from './game/LakeTrip';
import { SafeGround } from './game/SafeGround';
import { ScrollHunt } from './game/ScrollHunt';
import { besideBoard, Stroll } from './game/Stroll';
import { TouchTake } from './game/TouchTake';
import { WordList } from './game/WordList';
import { freshTrip, LOCKS, mark, nextRound as nextTrickyWords, ROUND, trickyKeys, trickyWords, type TripProgress } from './game/trickyWords';
import { Script } from './game/Script';
import { ButtonSource } from './input/ButtonSource';
import { GamepadSource } from './input/GamepadSource';
import { InputManager } from './input/InputManager';
import { KeyboardSource } from './input/KeyboardSource';
import { PointerSource } from './input/PointerSource';
import { SteadyStick } from './input/SteadyStick';
import { PhysicsWorld } from './physics/PhysicsWorld';
import { Hud, type ElLike } from './ui/Hud';
import { ChooseView } from './ui/ChooseView';
import { BookView } from './ui/BookView';
import { NotebookView } from './ui/NotebookView';
import { showFpsCounter } from './ui/FpsCounter';
import { showPadDebug } from './ui/padDebug';
import { BLOCK_SIZE, blockColliderCentre, buildScene, groundFromSky } from './world/buildScene';
import { BEAT } from './game/finale';
import { GORGE } from './world/gorgeScene';
import { LAKE } from './world/lakeScene';
import { LakeStage } from './world/LakeStage';
import { modelsOf, type HidingPlace, type Lookout, type ScenePlan } from './world/scenePlan';
import { DayCycle, TIMES } from './world/DayCycle';
import { KidCarousel } from './world/KidCarousel';
import { warmUp } from './world/warmUp';
import { SlideRide } from './world/SlideRide';
import { TEST_SCENE } from './world/testScene';
import { DebugSource, installDebugHook, letterSeen } from './debug';

const DEG = Math.PI / 180;
/** Slow school laptops: past this many pixels per CSS pixel nobody sees a difference, but the GPU does. */
const MAX_PIXEL_RATIO = 1.5;

/** Seconds of Annette's talk shown even to a child who walks off. */
const TALK_HOLD = 1.2;
/** Metres above his feet that must not be hidden by a rock. */
const CHEST = 0.8;
/** Beyond this she can be heard but the camera stays with Chuck. */
const EARSHOT = 5;
/** Letters this near her wait to be taken until she has finished speaking. */
const BESIDE_HER = 4;
/** Seconds spent looking at the moon gate as it opens. */
const GATE_HOLD = 6.4;
/** She begins the next round when he is this near her at the falls; until then she calls him again after this many seconds. */
const MEETING = 5;
const CALL_AGAIN = 45;
/** Seconds after the falls begin to part that the doors behind them open. */
const DOORS_AFTER = 2;
/** Seconds the flight to the falls rests on Annette at its end. */
const FLIGHT_REST = 1.6;
/** Metres the camera trembles when the lake shakes. */
const SHAKE = 0.05;
/** Under every ground there is, and under the water. */
const LOWEST = -1.2;
/** Metres the lever can be reached from beyond the usual. */
const LEVER_REACH = 1.1;
/** Seconds for the mist to close over him, a little more than its fade in styles.css. */
const MIST_SECONDS = 0.9;
/** How far the picture shifts left to make room for the book, as a share of its width. */
const BOOK_SHIFT = 0.25;
/** How far to the side of a keeper he stands while its scroll is read. */
const ASIDE = 1.05;
/** How far a stick must be pushed to step along the letters, and how far back before it may step again. */
const STEP_PUSH = 0.6;
const STEP_REST = 0.3;
/** The bubble floats this far above Annette's feet. */
const BUBBLE_HEIGHT = 2.35;

/** At the community board, metres to the side and in front: Annette on its left, he on its right, the book between them. */
const AT_BOARD = { annette: [-1.25, 0.8], player: [1.15, 1.15] } as const;
/** He is walked there; if something is in his way the book opens without him. */
const WALK_LIMIT = 3.5;
/** Near enough to his place there, and how briskly he goes. */
const BOARD_REACH = 0.25;
const LED = 0.65;
/** Annette is solid again once he is this far from her. */
const CLEAR = 0.8;

/** Quiet after she speaks of the last page, before she asks for the next letter. */
const PAGE_PAUSE = 1.6;

/** Where the game is: a vowel's letters are hunted, its page filled, the page told of; after the first the red gate, after the last the moon gate. */
type Chapter = 'waiting' | 'touring' | 'telling' | 'hunting' | 'praise' | 'to the board' | 'book' | 'red gate' | 'crossing' | 'gate' | 'leading' | 'lake' | 'mist';

type Place = 'village' | 'lake' | 'test';

/** What lasts from one place to the next. */
interface Shared {
  canvas: HTMLCanvasElement;
  ui: HTMLElement;
  params: URLSearchParams;
  renderer: THREE.WebGLRenderer;
  audio: AudioEngine;
  hud: Hud;
  /** Set by whichever place is being played. */
  press: () => void;
  /** Covers the change of place. */
  mist: HTMLElement;
  /** Which child is played, once one has been chosen. */
  kid: number | null;
  trip: TripProgress;
  /** His book, the same one when he comes home again. */
  pages: ReturnType<typeof freshPages>;
  /** The moon gate, once opened, stays open. */
  gateOpen: boolean;
  /** Places flown over already. */
  toured: Set<Place>;
}

/** The same place, but he begins behind the red gate, and is shown the way there. */
const startBeyond = (plan: ScenePlan): ScenePlan => (plan.beyond ? { ...plan, start: plan.beyond.start, tour: plan.beyond.flight } : plan);

const copyVec = (from: Vec3, to: Vec3): void => {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
};

function errorMessage(error: unknown): string {
  if (error instanceof AssetLoadError) return `Could not load ${error.url}: ${error.message}`;
  return `Something went wrong: ${error instanceof Error ? error.message : String(error)}`;
}

/** One place after another: the village, the lake beyond its moon gate, and back. */
async function boot(): Promise<void> {
  const canvas = document.getElementById('game');
  const ui = document.getElementById('ui');
  if (!(canvas instanceof HTMLCanvasElement) || !ui) {
    console.error('Phonics Farm needs a #game canvas and a #ui layer.');
    return;
  }
  const params = new URLSearchParams(window.location.search);
  // Safe: the HUD only touches the DOM members it names, which every element has.
  const hud = new Hud({ root: ui as unknown as ElLike, doc: document, onAction: () => shared.press() });
  let shared: Shared;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    configureRenderer(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    const audio = new AudioEngine();
    // `?mute` in the address: a silent game, for testing where sound is unwelcome.
    if (params.has('mute')) audio.silence();
    const mist = document.createElement('div');
    mist.className = 'gate-mist';
    ui.appendChild(mist);
    const trip = freshTrip();
    if (params.has('set')) {
      // Started further on, for a try: the words of the rounds before are known.
      const set = clamp(Math.trunc(Number(params.get('set'))) - 1, 0, LOCKS - 1) || 0;
      trip.told = true;
      mark(trip, trickyWords.slice(0, set * ROUND));
    }
    if (params.has('free')) mark(trip, trickyWords);
    shared = { canvas, ui, params, renderer, audio, hud, press: () => undefined, mist, kid: null, trip, pages: freshPages(GORGE.rounds ?? []), gateOpen: false, toured: new Set() };
    // Browsers only allow sound after a press; the first one of any kind unlocks it.
    const unlock = (): void => void audio.unlock().catch(() => undefined);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    if (params.has('fps')) {
      showFpsCounter(ui, () => `${canvas.width}x${canvas.height}  ${Math.round(renderer.info.render.triangles / 1000)}k tris`);
    }
    let place: Place = params.has('test') ? 'test' : params.has('lake') ? 'lake' : 'village';
    for (;;) place = await play(place, shared);
  } catch (error) {
    hud.showError(errorMessage(error));
    console.error(error);
  }
}

/** Builds a place and plays it until he leaves it; gives back where he is going. */
async function play(place: Place, shared: Shared): Promise<Place> {
  const { canvas, ui, params, renderer, audio, hud, mist } = shared;
  const button = new ButtonSource();
  shared.press = () => button.press();
  /** Ends every listener on the window when he leaves. */
  const listening = new AbortController();
  const { signal } = listening;
  const scene = new THREE.Scene();
  const base = import.meta.env.BASE_URL;
  const library = new AssetLibrary({ baseUrl: base, retryWaits: RETRY_WAITS, ...(import.meta.env.PROD ? { loader: packedModelLoader() } : {}) });

  /** `?round=2` starts at that set of letters. */
  const firstRound = (rounds: number): number => (shared.gateOpen ? rounds - 1 : Math.max(0, Number(params.get('round') ?? 1) - 1) % rounds);
  const plan = place === 'test' ? TEST_SCENE : place === 'lake' ? LAKE : firstRound(GORGE.rounds?.length ?? 1) > 0 ? startBeyond(GORGE) : GORGE;
  const letters = plan.letters.map((at) => at.letter);
  const [, physics] = await Promise.all([
    library.load(modelsOf(plan), (done, total) => hud.showLoading(done, total)),
    PhysicsWorld.create(),
    // The book's letters must be the blocks' letters, so its font is loaded, not hoped for.
    retrying(() => new FontFace(FONT.family, `url(${new URL(FONT.url, new URL(base, document.baseURI)).href})`, { weight: '300 700' }).load()).then((face) => document.fonts.add(face)),
    audio.load(Object.fromEntries([...letters, ...(plan.rounds ? [...ANNETTE_ASK, ...ANNETTE_PRAISE, LAKE_LINES.gate] : []), ...(plan.tricky ? [...LAKE_VOICE, ...trickyKeys] : []),
      ...(plan.rounds ? [...roundLetters, ...roundWords.map(wordKey), ...BOOK_VOICE] : [])].map((key) => [key, SOUNDS[key]])), new URL(base, document.baseURI).href),
  ]);

  const world = buildScene({ plan, scene, library, physics });
  const { player, blocks, kids } = world;
  // `?kid=2` starts with that child in front, or plays as that one when `?noui` skips the choosing.
  const firstKid = shared.kid ?? (clamp(Math.trunc(Number(params.get('kid') ?? 1)) - 1, 0, kids.length - 1) || 0);
  player.view = kids[firstKid];
  let carousel: KidCarousel | null = null;
  let choice: ChooseView | null = null;
  let annetteSize = params.has('noui') || plan.tricky ? 1 : 0;
  // `?day`, `?dusk`, `?night`, `?dawn` hold the clock there; `?cycle` runs a whole day in a minute.
  const heldTime = (Object.keys(TIMES) as (keyof typeof TIMES)[]).find((name) => params.has(name)) ?? (plan === TEST_SCENE ? 'day' : undefined);
  const cycle = new DayCycle(plan.air ?? CLEAR_MORNING, params.has('cycle') ? 60 : undefined);
  if (heldTime) cycle.set(TIMES[heldTime]);
  else cycle.set(0);
  const viewOf = (id: string) => blocks.find((b) => b.state.id === id)?.view;
  const slides = (plan.slides ?? []).map((points) => new SlideRide(points));
  /** The one he is on. */
  let slide: SlideRide | null = null;
  const sequencer = new PhonemeSequencer(audio);
  /** Letters still out there; a found one leaves this list. */
  let round = plan.rounds ? firstRound(plan.rounds.length) : 0;
  const roundNow = (): LetterRound => plan.rounds?.[round] ?? { letters, words: [] };
  const live = blocks.map((b) => b.state).filter((state) => letters.includes(state.letter));
  /** Every round has its own hiding places; which letter is at which is chance. */
  const placesNow = (): readonly HidingPlace[] => (round === 0 ? plan.letters : plan.laterPlaces?.[round - 1] ?? plan.letters);
  const setOutRound = (): void => {
    world.setOut(roundNow().letters, deal(placesNow()));
    live.splice(0, live.length, ...blocks.map((b) => b.state).filter((state) => roundNow().letters.includes(state.letter)));
  };
  if (shared.gateOpen && plan.gate) {
    for (const { state } of blocks) world.takeAway(state.id);
    live.length = 0;
    world.gate?.standOpen();
    world.partFalls(true);
  } else if (round > 0) setOutRound();
  const { pages } = shared;
  // Started further on, for a try: the pages before are there to be finished.
  pages.slice(0, round).forEach((page) => { page.open = true; });
  let script: Script | null = null;
  let chapter: Chapter = 'waiting';
  const hunt = plan.annette && !plan.tricky ? new LetterHunt({
    blocks: live,
    carried: () => rules.carried,
    sound: sequencer,
    askKeys: ANNETTE_ASK,
    praiseKeys: ANNETTE_PRAISE,
    path: plan.annette,
    groundY: (x, z) => groundFromSky(physics, x, z),
    onFound: (id, letter) => {
      rules.releaseCarried();
      live.splice(live.findIndex((state) => state.id === id), 1);
      world.takeAway(id);
      hud.addMedal(letter);
      audio.chime(880);
      player.view.cheer();
      world.annette?.view.cheer();
    },
    onComplete: () => { chapter = 'praise'; },
  }) : null;
  const cutaway = new Cutaway();
  const notebook = new NotebookView(ui);
  const cheer = (): void => {
    audio.chime(880);
    player.view.cheer();
    world.annette?.view.cheer();
  };
  audio.dance(false);
  /** He is through the red gate, or has begun behind it: Annette and her board are at the falls. */
  let isBeyond = false;
  const seat = plan.annette?.[0];
  /** Where she is; both of her games, and her walks to the board, go by this one position. */
  const seatAt: Vec3 | null = hunt?.annette.position ?? (seat ? { x: seat.x, y: groundFromSky(physics, seat.x, seat.z), z: seat.z } : null);
  const boardSpot = (who: keyof typeof AT_BOARD): { x: number; z: number } => {
    const [side, out] = AT_BOARD[who];
    const board = isBeyond ? plan.beyond?.board : plan.board;
    return board ? besideBoard(board, side, out) : { x: 0, z: 0 };
  };
  const makeWalk = (at: Vec3): Stroll => new Stroll(at, plan.board ? boardSpot('annette') : { x: at.x, z: at.z }, (x, z) => groundFromSky(physics, x, z));
  let walk = seatAt && makeWalk(seatAt);
  const scrolls = world.keepers && seatAt && walk ? new ScrollHunt({
    keepers: world.keepers.feet, scrolls: world.keepers.view, notebook, progress: shared.trip, sound: sequencer, lines: LAKE_LINES,
    annette: seatAt, walk,
    onRight: cheer, onDone: () => trip?.huntDone(),
  }) : null;
  if (!shared.trip.free) scrolls?.setOut(nextTrickyWords(shared.trip));
  /** Whichever of the two games Annette is playing here. */
  const host = hunt ?? scrolls;
  const stage = plan.crossing ? new LakeStage({ plan: plan.crossing, scene, library, physics, keepers: world.keepers?.view ?? null, onBurst: (side) => audio.boom(side) }) : null;
  const trip = plan.crossing && plan.tricky && stage && walk ? new LakeTrip({
    progress: shared.trip, sound: sequencer, lines: LAKE_LINES, stage, camera: cutaway,
    shots: plan.crossing.shots, spots: plan.crossing, shore: plan.crossing.shore, water: plan.crossing.water,
    groundY: (x, z) => groundFromSky(physics, x, z),
    notebook, walk, startHunt: (words) => scrolls?.begin(words), onCheer: cheer, onCheck: () => audio.chime(740),
    onLever: () => audio.clunk(), onTuneUp: () => void audio.tuneUp(BEAT).catch(console.error), onMusic: (playing) => audio.dance(playing),
    toDance, dancers: plan.tricky.keepers.length, onSplash: () => audio.splash(), onStir: (seconds, share) => audio.rumble(seconds, share), onWhisk: () => { audio.chime(1175); world.annette?.view.cheer(); },
  }) : null;
  /** On the island beside Annette's place; the camera is far off when he is moved. */
  function toDance(): void {
    if (!plan.crossing) return;
    const { y, player: [x, z] } = plan.crossing.dance;
    player.body.teleport({ x, y: y + 0.05, z });
    facingYaw = 0;
    copyVec(player.body.position, prev);
    copyVec(player.body.position, curr);
  }
  /** What the button works on besides letters. */
  const usable: Activatable[] = [];
  const fixtures: Activatable[] = [
    ...(host ? [host.annette] : []),
    ...world.boards.map((position, i) => ({ id: `board ${i}`, position, activate: () => visitBoard(position) })),
    ...world.bells.map(({ position, ring }, i) => ({ id: `bell ${i}`, position: { ...position, z: position.z - 0.6 }, activate: () => { ring(); audio.chime(131); } })),
  ];
  /** Big, and with no letter or scroll near it to be mixed up with: it may be pulled from further off than anything else. */
  const leverAt: Vec3 = { x: 0, y: 0, z: 0 };
  const lever: Activatable[] = plan.crossing ? [{ id: 'lever', position: leverAt, activate: () => trip?.pull() }] : [];
  /** With a letter in his hands the button only puts it down: beside Annette or the board too, where letters are brought to wait. */
  const setUsable = (full: boolean): void => {
    if (plan.crossing) nearSide(plan.crossing.lever, player.body.position, LEVER_REACH, leverAt);
    usable.splice(0, usable.length, ...(full ? [] : [...fixtures, ...(scrolls?.open ?? []), ...(trip?.leverReady ? lever : [])]));
  };
  setUsable(false);
  const rules: CarryRules = new CarryRules({ world: physics, blocks: live, pedestals: [], activatables: usable });

  const rig = new FollowCameraRig({ probe: physics, ...WALKING_VIEW, snapBack: SNAP_BACK, homeRate: SNAP_RATE });
  const steady = new SteadyStick();
  faceThePlace(player.body.position);
  rig.snap(player.body.position);
  const camera = createGameCamera(canvas.clientWidth / canvas.clientHeight);

  const debug = new DebugSource();
  const input = new InputManager([
    new KeyboardSource(window),
    new GamepadSource(() => navigator.getGamepads()),
    new PointerSource(canvas),
    button,
    debug,
  ]);
  window.addEventListener('blur', () => input.releaseAll(), { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) input.releaseAll(); }, { signal });

  const actionReady = (): boolean => rules.focus !== null || rules.carried !== null;
  const showReady = (): void => hud.setActionReady(actionReady());
  rules.on('focusChanged', (target) => {
    for (const b of blocks) b.view.setFocused(target?.kind === 'block' && target.block.id === b.state.id);
    showReady();
  });
  /** Where the carried letter is in the world; the close-up frames it with Chuck. */
  const carriedAt = new THREE.Vector3();
  /** Seconds the close-up stays even if he walks; after that, walking off ends it. */
  let closeUpHold = 0;
  /** What the close-up on screen is for: only a letter's ends when he walks. */
  let showing: 'letter' | 'lookout' | 'talk' | 'slide' | 'book' | 'scroll' | 'giving' | 'fall' | null = null;
  let book: { game: PhonicsBook; view: BookView } | null = null;
  /** The tricky words, while he leafs through them by himself. */
  let list: WordList | null = null;
  /** Seconds spent going to the board; null when nobody is. */
  let toBoardFor: number | null = null;
  /** Whether Annette stands in his way, as people do; not while she walks. */
  let annetteSolid = true;
  let bookShare = 0;
  let stepReady = true;
  let bookTried = false;
  /** He walked off while she was speaking: her next words must not pull the camera back. */
  let walkedOff = false;
  const annetteAt = new THREE.Vector3();
  const scrollAt = new THREE.Vector3();
  const boardAt = new THREE.Vector3().copy(world.boards[0] ?? player.body.position);
  let mistTime = 0;
  /** Seconds since the camera came to the moon gate and the falls began to part. */
  let fallsFor = 0;
  /** Seconds since she last called him over the bridge. */
  let crossingFor = 0;
  /** Seconds until the flight over the place begins; null once it has. */
  let tourIn: number | null = null;
  let going: Place = 'village';
  let leave: (to: Place) => void = () => undefined;
  const left = new Promise<Place>((resolve) => { leave = resolve; });
  let lookout: Lookout | null = null;
  const lookouts = new LookoutWatch(plan.lookouts ?? []);
  /** The star button's place on screen, measured when the window changes. */
  let buttonRect: ScreenRect = { left: 0, top: 0, right: 0, bottom: 0 };
  rules.on('pickedUp', (picked: BlockState) => {
    physics.setEnabled(picked.id, false);
    viewOf(picked.id)?.attachTo(player.view.carryAnchor);
    sequencer.playSequence([picked.letter]);
    rig.startCloseUp(CLOSE_UP, { subject: carriedAt });
    showing = 'letter';
    closeUpHold = Math.max(LETTER_HOLD, audio.duration(picked.letter));
    showReady();
  });
  rules.on('dropped', (dropped: BlockState) => {
    if (showing === 'letter') rig.endCloseUp();
    physics.setPosition(dropped.id, blockColliderCentre(dropped.position));
    physics.setEnabled(dropped.id, true);
    viewOf(dropped.id)?.attachTo(null);
    sequencer.playSequence([dropped.letter]);
    showReady();
  });

  const toAnnette = (): number => (host ? Math.hypot(host.annette.position.x - curr.x, host.annette.position.z - curr.z) : Infinity);
  sequencer.on('letterStarted', (key) => {
    if (!key.startsWith('annette')) return;
    world.annette?.view.setTalking(true);
    if (walkedOff || showing === 'book' || showing === 'scroll' || showing === 'giving' || showing === 'fall' || chapter === 'gate' || chapter === 'red gate' || notebook.isOpen || toAnnette() > EARSHOT) return;
    if (showing !== 'talk') closeUpHold = TALK_HOLD;
    showing = 'talk';
    rig.startCloseUp(TALK, { subject: annetteAt });
  });
  const hushed = (): void => {
    world.annette?.view.setTalking(false);
    walkedOff = false;
    if (showing !== 'talk') return;
    showing = null;
    rig.endCloseUp();
  };
  sequencer.on('sequenceFinished', hushed);
  sequencer.on('sequenceCancelled', hushed);

  /** From the last letter to the book, and after the last vowel through the gate. */
  function stepEnding(dt: number): void {
    if (chapter === 'mist') {
      mistTime += dt;
      if (mistTime >= MIST_SECONDS) leave(going);
      return;
    }
    if (chapter === 'lake' && plan.home && Math.abs(curr.x - plan.home.x) < 0.9 && Math.abs(curr.z - plan.home.z) < 0.35) depart('village');
    if (!hunt || !plan.gate || !world.gate) return;
    if (chapter === 'praise' && !sequencer.busy) {
      const page = pages[round];
      if (!page) flyToGate();
      else {
        page.open = true;
        chapter = 'to the board';
        toBoardFor = 0;
        walk?.toBoard();
        lookAtBoard(world.boards[isBeyond ? 1 : 0]);
      }
    } else if (chapter === 'to the board') {
      if (goingToBoard()) return;
      chapter = 'book';
      openBook(round + 1, () => endRound(isComplete(pages[round])));
    } else if (chapter === 'gate') {
      if (cutaway.arrived) {
        if (fallsFor === 0) {
          world.partFalls();
          audio.splash();
        }
        fallsFor += dt;
      }
      // The water first, then the doors behind it.
      if (fallsFor > DOORS_AFTER && !world.gate.open) {
        world.gate.open = true;
        audio.chime(523);
      }
      if (!cutaway.active) {
        shared.gateOpen = true;
        leadToGate();
      }
    } else if (chapter === 'red gate') {
      stepRedGate();
    } else if (chapter === 'crossing') {
      stepCrossing(dt);
    } else if (chapter === 'leading') {
      if (curr.z < plan.gate.z - 0.7 && Math.abs(curr.x - plan.gate.x) < 1.5) depart('lake');
    }
  }

  /** The mist closes over him, and he comes out of it somewhere else. */
  function depart(to: Place): void {
    going = to;
    chapter = 'mist';
    mistTime = 0;
    sequencer.stop();
    mist.classList.add('is-thick');
  }

  /** She walks ahead to the open gate; he may go through, or do as he likes. */
  function leadToGate(): void {
    physics.setEnabled('gate-doors', false);
    if (plan.beyond) physics.setEnabled('falls', false);
    hunt?.lead();
    chapter = 'leading';
  }

  /** After the first vowel: the red gate opens, and the picture flies ahead over the bridge to the falls and to Annette. */
  function flyBeyond(): void {
    if (!plan.beyond) return;
    chapter = 'red gate';
    cutaway.fly(plan.beyond.flight, { hold: FLIGHT_REST, veil: MIST_SECONDS });
    sequencer.playSequence([ROUND_LINES.north]);
  }

  function stepRedGate(): void {
    if (cutaway.arrived && !world.redGate?.open && world.redGate) {
      world.redGate.open = true;
      audio.clunk();
      audio.chime(523);
      // The picture is up on the hill now: nobody sees her go.
      goBeyond();
    }
    mist.classList.toggle('is-thick', cutaway.ending);
    if (!cutaway.active) {
      setOutNext();
      chapter = 'crossing';
      crossingFor = 0;
    }
  }

  /** On his way over the bridge: she asks for nothing until he is with her, and calls again if he dawdles. */
  function stepCrossing(dt: number): void {
    crossingFor += dt;
    if (toAnnette() < MEETING) beginHunt();
    else if (crossingFor > CALL_AGAIN && !sequencer.busy && rules.carried === null) {
      crossingFor = 0;
      sequencer.playSequence([ROUND_LINES.north]);
    }
  }

  /** Annette waits at the falls from now on, and the way there is free. */
  function goBeyond(): void {
    if (!plan.beyond || !hunt) return;
    isBeyond = true;
    physics.setEnabled('red-gate', false);
    hunt.moveTo(plan.beyond.annette);
    walk = makeWalk(hunt.annette.position);
    boardAt.copy(world.boards[1]);
    physics.setPosition('annette', { ...hunt.annette.position, y: hunt.annette.position.y + 0.8 });
  }
  if (round > 0 || (shared.gateOpen && plan.beyond)) {
    world.redGate?.standOpen();
    goBeyond();
  }

  function flyToGate(): void {
    if (!plan.gate) return;
    fallsFor = 0;
    chapter = 'gate';
    cutaway.start(plan.gate.shot, GATE_HOLD);
    sequencer.playSequence([LAKE_LINES.gate]);
  }

  /** The board, where every book is opened, and whoever is there. */
  function lookAtBoard(at: Vec3 | undefined): void {
    if (at) boardAt.copy(at);
    showing = 'book';
    // At the falls the usual side is behind a ledge: there it is seen from straight before it.
    const turn = at === world.boards[1] ? plan.beyond?.board.yaw : undefined;
    rig.startCloseUp(BOOK_VIEW, { subject: boardAt, ...(turn === undefined ? {} : { yaw: Math.PI + turn * DEG }) });
  }

  /** Whether she or he is still on the way there. */
  function goingToBoard(): boolean {
    const { x, z } = boardSpot('player');
    const near = Math.hypot(x - curr.x, z - curr.z) < BOARD_REACH;
    return walk?.walking === true || (!near && (toBoardFor ?? 0) < WALK_LIMIT);
  }

  /** The way he is walked to the board, or null when he goes where he likes. */
  function ledToBoard(dt: number): { x: number; z: number } | null {
    if (chapter !== 'to the board' && !scrolls?.giving) {
      toBoardFor = null;
      return null;
    }
    toBoardFor = (toBoardFor ?? 0) + dt;
    const to = boardSpot('player');
    const dx = to.x - curr.x, dz = to.z - curr.z;
    const left = Math.hypot(dx, dz);
    return left < BOARD_REACH || toBoardFor > WALK_LIMIT ? { x: 0, z: 0 } : { x: (dx / left) * LED, z: (dz / left) * LED };
  }

  /** People stop him, but not while they walk, nor while he stands where one of them has just come to rest. */
  function setAnnetteSolid(): void {
    if (!walk || !seatAt) return;
    const apart = Math.hypot(seatAt.x - curr.x, seatAt.z - curr.z) > CLEAR;
    const solid = !walk.walking && chapter !== 'leading' && chapter !== 'mist' && (annetteSolid || apart);
    if (solid === annetteSolid) return;
    annetteSolid = solid;
    if (solid) physics.setPosition('annette', { ...seatAt, y: seatAt.y + 0.8 });
    physics.setEnabled('annette', solid);
  }

  /** His book, open at the board until he closes it. */
  function openBook(at: number, onClose: () => void, board: Vec3 | undefined = world.boards[isBeyond ? 1 : 0]): void {
    lookAtBoard(board);
    const cheer = (): void => {
      audio.chime(880);
      player.view.cheer();
      world.annette?.view.cheer();
    };
    const game: PhonicsBook = new PhonicsBook({
      pages,
      at,
      sound: sequencer,
      lines: BOOK_LINES,
      onChange: () => book?.view.draw(),
      onTurn: (by) => book?.view.lay(by),
      onMade: cheer,
      onStuck: cheer,
      onMiss: () => book?.view.shake(),
      onClose: () => {
        book?.view.close();
        book = null;
        showing = null;
        rig.endCloseUp();
        onClose();
      },
    });
    book = { game, view: new BookView(ui as HTMLElement, game) };
    game.begin();
  }

  /** At the lake's board, whenever he likes: every tricky word so far. */
  function openList(): void {
    if (list || !trip || !scrolls || chapter !== 'lake' || trip.holding || scrolls.holding || trip.phase === 'telling' || trip.phase === 'rising') return;
    sequencer.stop();
    lookAtBoard(world.boards[0]);
    list = new WordList({
      progress: shared.trip, written: scrolls.written, sound: sequencer,
      onChange: () => notebook.point(),
      onTurn: (by) => notebook.turned(by),
      onClose: () => {
        notebook.close();
        list = null;
        showing = null;
        rig.endCloseUp();
      },
    });
    notebook.browse(list);
  }

  /** At the community board, whenever he likes: the stickers so far, and any page he left unfinished. */
  function visitBoard(board: Vec3): void {
    if (plan.tricky) {
      openList();
      return;
    }
    if (book || (chapter !== 'hunting' && chapter !== 'crossing' && chapter !== 'leading')) return;
    const before = pages.filter(isComplete).length;
    openBook(STICKERS, () => {
      if (pages.filter(isComplete).length > before) sequencer.playSequence([ROUND_LINES.all]);
    }, board);
  }

  /** The book is shut: a word about the page, a breath, then the next letters to find, or the gate after the last. */
  function endRound(complete: boolean): void {
    walk?.goHome();
    const about = complete ? ROUND_LINES.all : ROUND_LINES.later;
    const last = round + 1 >= pages.length;
    script = new Script(() => !sequencer.busy, [
      { run: () => sequencer.playSequence([about]), pause: PAGE_PAUSE },
      { run: last ? flyToGate : plan.beyond && !isBeyond ? flyBeyond : nextRound, pause: 0 },
    ]);
    chapter = 'telling';
  }

  function nextRound(): void {
    setOutNext();
    beginHunt();
  }

  function setOutNext(): void {
    round += 1;
    hud.clearMedals();
    hunt?.reset();
    setOutRound();
  }

  /** One step for each push of a stick or key: -1, 1, or 0 for none. */
  function stickStep(moveX: number): number {
    if (Math.abs(moveX) < STEP_REST) stepReady = true;
    else if (stepReady && Math.abs(moveX) > STEP_PUSH) {
      stepReady = false;
      return Math.sign(moveX);
    }
    return 0;
  }

  /** At the opening and after every trip to the lake: the children in a row, and one of them to be. */
  function openChoice(): void {
    const front = kids.indexOf(player.view);
    chapter = 'waiting';
    annetteSize = 0;
    hud.setActionVisible(false);
    carousel = new KidCarousel(kids, world.turntable, front);
    choice = new ChooseView({ ui: ui as HTMLElement, count: kids.length, onTurn: turnChoice, onChoose: choose });
    choice.show(front);
    rig.startCloseUp(CHOOSE_VIEW, { subject: carousel.middle(player.body.position) });
  }

  function turnChoice(by: number): void {
    if (!carousel) return;
    carousel.step(by);
    choice?.show(carousel.index);
    audio.chime(660);
  }

  function choose(): void {
    if (!carousel || !choice) return;
    choice.close();
    choice = null;
    player.view = carousel.choose();
    player.view.cheer();
    rig.endCloseUp();
    arrive(true);
  }

  /** Here for the first time: a flight over it all, ending with him. The button cuts it short. `veiled`: the picture is on already, so mist hides the jump. */
  function arrive(veiled: boolean): void {
    hud.setActionVisible(!params.has('noui'));
    measureButton();
    // `?notour` goes straight to the game.
    if (!plan.tour || shared.toured.has(place) || params.has('notour')) {
      beginPlay();
      return;
    }
    shared.toured.add(place);
    chapter = 'touring';
    tourIn = veiled ? MIST_SECONDS : 0;
    if (veiled) mist.classList.add('is-thick');
  }

  function stepTour(dt: number, skip: boolean): void {
    if (tourIn !== null) {
      tourIn -= dt;
      if (tourIn > 0) return;
      tourIn = null;
      cutaway.fly(plan.tour ?? [], { cut: true });
      mist.classList.remove('is-thick');
    } else if (!cutaway.active) beginPlay();
    else if (skip) cutaway.skip();
  }

  function beginPlay(): void {
    if (trip) beginLake();
    else if (shared.gateOpen && plan.gate) leadToGate();
    else startHunt();
  }

  /** Keys and pads work the book too: along the letters, and the button to move one. */
  function stepBook(moveX: number, action: boolean, dt: number): void {
    const along = stickStep(moveX);
    if (list) {
      if (along) list.moveCursor(along);
      if (action) list?.press();
      return;
    }
    if (!book) return;
    if (along) book.game.moveCursor(along);
    if (action) book.game.press();
    book?.game.step(dt);
  }

  function startHunt(): void {
    // `?book` goes straight to the word book, to try it without the hunt.
    if (params.has('book') && !bookTried) {
      bookTried = true;
      chapter = 'praise';
      return;
    }
    beginHunt();
  }

  function beginLake(): void {
    chapter = 'lake';
    trip?.begin();
    // `?lake&lever` starts at the giant's lever, `&set=3` with it before the third lock.
    if (params.has('lever') && plan.crossing) {
      const { lever: { x, y, z } } = plan.crossing;
      player.body.teleport({ x: x - 1.6, y: y + 0.1, z: z + 1.2 });
      trip?.skipToLever();
    }
  }

  function beginHunt(): void {
    chapter = 'hunting';
    hunt?.begin();
  }

  const prev: Vec3 = { ...player.body.position };
  const curr: Vec3 = { ...player.body.position };
  let facingYaw: number = plan.start.yaw * DEG;
  let slideSlope = 0;
  /** Put down on the beach with the stick still pushed: he must let go first, or he runs straight out again. */
  let letGo = false;
  let yawInput = 0;
  let pitchInput = 0;
  let zoomInput = 0;
  let frames = 0;
  let clock = 0;
  /** Set from the console to see the place from anywhere. */
  let lookFrom: { eye: THREE.Vector3; at: THREE.Vector3 } | null = null;

  const safe = new SafeGround(curr, LOWEST);

  const touch = new TouchTake();

  /** Letters and scrolls need no button: walking into one takes it. */
  function takeTouched(free: boolean): void {
    const open = scrolls?.open ?? [];
    const { focus } = rules;
    const nearest = focus?.kind === 'block' ? focus.block : focus?.kind === 'activatable' && open.includes(focus.target) ? focus.target : null;
    // Taking one stops her talking. He must hear what she wants before a scroll is read, or a letter waiting beside her is taken.
    const hears = sequencer.busy && (scrolls !== null || toAnnette() < BESIDE_HER);
    const full = rules.carried !== null || (scrolls?.carrying ?? null) !== null;
    if (touch.step(curr, [...live, ...open], nearest, full, free && !hears)) rules.step(curr, { x: Math.sin(facingYaw), z: Math.cos(facingYaw) }, true);
  }

  function simulate(dt: number): void {
    const s = input.sample();
    // He stands still while a child is chosen, while the camera is away, and in the mist.
    const free = chapter !== 'waiting' && chapter !== 'touring' && chapter !== 'to the board' && !book && !list && chapter !== 'gate' && chapter !== 'red gate' && chapter !== 'mist' && !trip?.holding && !scrolls?.holding;
    if (trip?.fall) letGo = true;
    else if (Math.hypot(s.moveX, s.moveY) < STEP_REST) letGo = false;
    const ahead = steady.yaw(s.moveX, s.moveY, rig.forwardYaw, rig.returning);
    const led = ledToBoard(dt);
    const dir = led ? { ...led } : free && !letGo ? screenToWorld(s.moveX, s.moveY, ahead) : { x: 0, z: 0 };
    // The press that opens a book must not also press something in it.
    const reading = book !== null || list !== null;
    copyVec(curr, prev);
    if (!slide?.riding) slide = slides.find((one) => one.tryStart(curr)) ?? null;
    if (slide) {
      const ride = slide.step(dt);
      player.body.teleport(ride.position);
      facingYaw = ride.yaw;
      slideSlope = ride.pitch;
      copyVec(player.body.position, curr);
    } else if (trip?.fall) {
      player.body.teleport(trip.fall.at);
      // Towards the camera in the water, to be seen; towards the stones on the beach.
      facingYaw = trip.fall.flailing ? rig.forwardYaw + Math.PI : Math.PI;
      copyVec(player.body.position, curr);
    } else {
      // One key does it all: with something to use or put down, that is what it does.
      if (s.jump && free && !(s.action && actionReady())) player.body.jump();
      const before = world.keepers?.feet[scrolls?.reading ?? -1];
      if (before) {
        // Out of the way sideways: he would hide the keeper whose scroll he is reading.
        const { x, z } = before;
        if (curr.z > z && Math.abs(curr.x - x) < ASIDE) dir.x = curr.x < x ? -0.35 : 0.35;
      }
      player.body.move(dir.x, dir.z, dt);
      physics.step(dt);
      const back = safe.step(dt, player.body.position, player.body.grounded);
      if (back) {
        player.body.teleport({ ...back, y: back.y + 0.1 });
        copyVec(back, prev);
      }
      copyVec(player.body.position, curr);
      if (Math.hypot(dir.x, dir.z) > 0.1) facingYaw = Math.atan2(dir.x, dir.z);
      else if (showing === 'talk' || showing === 'book' || showing === 'giving') {
        const to = showing === 'talk' ? annetteAt : boardAt;
        facingYaw = Math.atan2(to.x - curr.x, to.z - curr.z);
      }
      rules.step(curr, { x: Math.sin(facingYaw), z: Math.cos(facingYaw) }, s.action && free);
      takeTouched(free);
    }
    if (choice) {
      const along = stickStep(s.moveX);
      if (along) turnChoice(along);
      if (s.action) choose();
    } else if (chapter === 'touring') stepTour(dt, s.action);
    else if (chapter === 'red gate' && s.action) cutaway.skip();
    else if (reading) stepBook(s.moveX, s.action, dt);
    walk?.step(dt);
    setAnnetteSolid();
    hunt?.step(dt, curr);
    if (scrolls && !list && trip?.phase === 'hunting') scrolls.step(dt, curr);
    setUsable(rules.carried !== null);
    watchScroll();
    watchFall();
    if (chapter === 'telling') script?.step(dt);
    if (chapter === 'lake' && trip) {
      if (s.action && free && rules.focus === null && rules.carried === null) trip.again();
      if (!list) trip.step(dt, curr);
    }
    stepEnding(dt);
    yawInput = s.cameraYaw;
    pitchInput = s.cameraPitch;
    zoomInput = s.cameraZoom;
    if (s.cameraReset) rig.resetView();
  }

  /** The camera goes to the scroll he reads, and to the board as Annette writes. */
  function watchScroll(): void {
    const at = scrolls?.reading ?? null;
    if (at !== null && world.keepers) {
      if (showing === 'scroll') return;
      const { x, y, z } = world.keepers.feet[at];
      showing = 'scroll';
      rig.startCloseUp(SCROLL_VIEW, { subject: scrollAt.set(x, y, z) });
    } else if (scrolls?.giving) {
      if (showing === 'giving') return;
      showing = 'giving';
      rig.startCloseUp(BOOK_VIEW, { subject: boardAt });
    } else if (showing === 'scroll' || showing === 'giving') {
      showing = null;
      rig.endCloseUp();
    }
  }

  /** Close to him while he is in the water; away with him as he is whisked off. */
  function watchFall(): void {
    const wet = trip?.fall?.flailing === true && trip.fall.size === 1;
    if (wet && showing !== 'fall') {
      showing = 'fall';
      rig.startCloseUp(FALL_VIEW);
    } else if (!wet && showing === 'fall') {
      showing = null;
      rig.endCloseUp();
    }
  }

  /** Tips the camera up to the view while he is at a lookout. A letter always comes first. */
  function visitLookouts(frameDt: number): void {
    const here = lookouts.update(curr.x, curr.z, frameDt, chapter === 'gate' || chapter === 'red gate' || chapter === 'touring' || trip?.holding === true || book !== null || list !== null || scrolls?.holding === true || (showing !== null && showing !== 'lookout' && rig.inCloseUp));
    if (here === lookout) return;
    lookout = here;
    if (here) {
      if (here.lookUp) player.view.glanceUp();
      rig.startCloseUp((shared.trip.free && here.later) || here.shot, { anySide: true });
      showing = 'lookout';
    } else if (showing === 'lookout') rig.endCloseUp();
  }

  /** At the falls the camera stands further back, and turned to where the way goes on. */
  function faceThePlace(at: Vec3): void {
    const views = plan.beyond?.views;
    rig.setHome(views && at.z < views.begins ? viewAt(views.places, at.x, at.z, WALKING_VIEW.lookHeight) : null);
  }

  /** Slides the whole picture left while the book is open, so nobody stands behind it. */
  function makeRoom(frameDt: number): void {
    bookShare = damp(bookShare, book || notebook.isOpen ? 1 : 0, 5, frameDt);
    const { clientWidth: w, clientHeight: h } = renderer.domElement;
    if (bookShare > 0.002) camera.setViewOffset(w, h, bookShare * BOOK_SHIFT * w, 0, w, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
  }

  function drawAnnette(frameDt: number): void {
    if (!host || !world.annette) return;
    const { view, bubble } = world.annette;
    const { position } = host.annette;
    const guest = stage?.guest && plan.crossing ? plan.crossing.dance : null;
    const stand = guest ? { x: guest.annette[0], y: guest.y, z: guest.annette[1] } : position;
    view.setPose(stand, stand, 1);
    view.setFacing(guest ? 0 : walk?.walking ? walk.yaw : host.yaw);
    view.setDancing(guest ? stage?.beat ?? null : null);
    view.setMoving(!guest && (walk?.walking === true || hunt?.walking === true));
    view.update(frameDt);
    annetteAt.copy(view.root.position);
    // Out of the picture while a child is chosen, or she peers out from behind one.
    annetteSize = damp(annetteSize, choice ? 0 : 1, 6, frameDt);
    view.root.visible = annetteSize > 0.02;
    view.root.scale.setScalar(annetteSize);
    const speaking = showing === 'talk' || scrolls?.giving === true;
    bubble.visible = (chapter === 'hunting' || chapter === 'crossing' || trip?.phase === 'hunting') && !speaking;
    bubble.position.set(position.x, position.y + BUBBLE_HEIGHT + 0.06 * Math.sin(clock * 2.2), position.z);
    bubble.rotation.y = rig.pose.yaw + Math.PI;
    // Bigger while he holds a letter or a scroll: this is where it goes.
    bubble.scale.setScalar(rules.carried || scrolls?.carrying ? 1.35 + 0.12 * Math.sin(clock * 6) : 1);
  }

  const eyeAt = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  /** Where the player is drawn, between two physics steps. */
  const standing = new THREE.Vector3();

  const chest = new THREE.Vector3();

  function render(alpha: number, frameDt: number): void {
    standing.set(prev.x, prev.y, prev.z).lerp(eyeAt.set(curr.x, curr.y, curr.z), alpha);
    if (carousel && !carousel.update(frameDt, standing)) carousel = null;
    if (!choice) {
      player.view.root.visible = true;
      const lift = carousel?.lift ?? 0;
      player.view.setPose({ ...prev, y: prev.y + lift }, { ...curr, y: curr.y + lift }, alpha);
      player.view.setFacing(facingYaw);
    }
    const walking = Math.hypot(player.body.velocity.x, player.body.velocity.z) > 0.3;
    player.view.setMoving(walking);
    closeUpHold -= frameDt;
    if (walking && closeUpHold <= 0) {
      if (showing === 'letter') rig.endCloseUp();
      else if (showing === 'talk') {
        showing = null;
        walkedOff = true;
        rig.endCloseUp();
      }
    }
    if (slide?.riding && showing !== 'slide') {
      showing = 'slide';
      rig.startCloseUp(SLIDE_VIEW);
    } else if (!slide?.riding && showing === 'slide') {
      showing = null;
      rig.endCloseUp();
    }
    if (!choice) visitLookouts(frameDt);
    player.view.setSitting(slide?.riding ?? false, slideSlope);
    player.view.setCarrying(rules.carried !== null);
    player.view.setTucking((scrolls?.carrying ?? null) !== null);
    // Anybody standing on the island while the band plays has to dance.
    const onIsland = plan.crossing !== undefined && Math.hypot(curr.x - plan.crossing.dance.player[0], curr.z - plan.crossing.dance.player[1]) < 9;
    player.view.setDancing(!walking && onIsland ? stage?.beat ?? null : null);
    player.view.setFlailing(trip?.fall?.flailing ?? false);
    if (!choice) player.view.root.scale.setScalar(trip?.fall?.size ?? 1);
    if (!choice) player.view.update(frameDt);
    for (const b of blocks) b.view.update(frameDt);
    clock += frameDt;
    drawAnnette(frameDt);
    world.gate?.update(frameDt);
    world.redGate?.update(frameDt);
    stage?.update(frameDt, curr);
    world.keepers?.view.update(frameDt, player.view.tuckAnchor, annetteAt, stage?.beat ?? null);
    cutaway.update(frameDt);

    player.view.carryAnchor.getWorldPosition(carriedAt);
    faceThePlace(standing);
    const pose = rig.update(standing, player.body.velocity, yawInput, frameDt, pitchInput, zoomInput);
    const eye = pose.position;
    const under = groundFromSky(physics, eye.x, eye.z);
    if (eye.y < under + 0.6) eye.y = under + 0.6;
    eyeAt.copy(eye);
    lookAt.copy(pose.lookAt);
    cutaway.apply(eyeAt, lookAt);
    const shake = SHAKE * (stage?.shaking ?? 0);
    if (shake > 0) {
      eyeAt.x += shake * Math.sin(clock * 47);
      eyeAt.y += shake * Math.sin(clock * 39 + 1);
    }
    // Grass, lamplight and shadows are only made where the camera is looking.
    const seen = cutaway.share > 0.5 ? lookAt : standing;
    world.update(clock, curr, seen);
    if (!heldTime) cycle.update(frameDt);
    world.setSky(cycle, clock, seen);
    camera.position.copy(eyeAt);
    camera.lookAt(lookAt);
    world.clearView(eyeAt, chest.set(standing.x, standing.y + CHEST, standing.z), frameDt);
    makeRoom(frameDt);
    if (lookFrom) {
      camera.position.copy(lookFrom.eye);
      camera.lookAt(lookFrom.at);
    }
    world.daylight.follow(seen);
    renderer.render(scene, camera);
    const letter = letterRect();
    hud.setActionAside(letter !== null && overlaps(letter, buttonRect) && !actionReady());
    frames += 1;
  }

  /** The letter that matters now: the one he holds, or else the nearest. */
  function nearestBlock(): (typeof blocks)[number] | null {
    const left = blocks.filter((b) => live.includes(b.state));
    if (left.length === 0) return null;
    const far = (b: (typeof blocks)[number]): number => (b.state.carried ? -1 : Math.hypot(b.state.position.x - curr.x, b.state.position.z - curr.z));
    return left.reduce((best, b) => (far(b) < far(best) ? b : best));
  }

  /** Pixels that letter's block covers. */
  function letterRect(): ScreenRect | null {
    const surface = renderer.domElement;
    const block = nearestBlock();
    return block && boxOnScreen(block.view.body.matrixWorld, BLOCK_SIZE, camera, surface.clientWidth, surface.clientHeight);
  }

  function measureButton(): void {
    buttonRect = (hud.actionElement as unknown as HTMLElement).getBoundingClientRect();
  }

  function resize(): void {
    const surface = renderer.domElement;
    renderer.setSize(surface.clientWidth, surface.clientHeight, false);
    camera.aspect = surface.clientWidth / surface.clientHeight;
    camera.updateProjectionMatrix();
    measureButton();
  }
  window.addEventListener('resize', resize, { signal });

  const loop = new FixedStepLoop({ simulate, render, onError: console.error });
  installDebugHook({
    get ready() { return loop.running && frames > 2; },
    hold: (moveX, moveY, cameraYaw, cameraPitch, cameraZoom) => debug.hold(moveX, moveY, cameraYaw, cameraPitch, cameraZoom),
    press: () => debug.press(),
    teleport: (x, z) => {
      const { west, east, north, south } = plan.bounds;
      const at = { x: Math.max(west, Math.min(east, x)), z: Math.max(north, Math.min(south, z)) };
      player.body.teleport({ ...at, y: groundFromSky(physics, at.x, at.z) + 0.1 });
      copyVec(player.body.position, prev);
      copyVec(player.body.position, curr);
    },
    reset: () => rig.resetView(),
    look: (eye, at, hazy = false) => {
      lookFrom = { eye: new THREE.Vector3(...eye), at: new THREE.Vector3(...at) };
      if (!hazy) scene.fog = null;
    },
    letter: () => ({
      rect: letterRect(),
      button: { left: buttonRect.left, top: buttonRect.top, right: buttonRect.right, bottom: buttonRect.bottom },
      ...letterSeen(camera, (nearestBlock() ?? blocks[0]).view.body, BLOCK_SIZE, player.view.root),
    }),
    state: () => ({
      player: { ...player.body.position },
      grounded: player.body.grounded,
      focus: rules.focus === null ? null : rules.focus.kind === 'block' ? rules.focus.block.id : rules.focus.kind === 'activatable' ? rules.focus.target.id : rules.focus.kind,
      carried: rules.carried?.id ?? null,
      block: nearestBlock()?.state.position ?? null,
      kid: kids.indexOf(player.view),
      choosing: carousel && choice ? carousel.index : null,
      hunt: host && { wanted: host.wanted, x: host.annette.position.x, z: host.annette.position.z, left: hunt ? live.length : scrolls?.open.length ?? 0, chapter },
      round,
      place,
      trip: trip && { phase: trip.phase, known: [...shared.trip.known], locks: shared.trip.locks, reading: scrolls?.reading ?? null, carrying: scrolls?.carrying ?? null, giving: scrolls?.giving ?? false, falling: trip.fall !== null, keepers: scrolls?.held ?? [], note: notebook.isOpen, free: shared.trip.free, row: trip.crossing?.row ?? null, wanted: trip.crossing?.wanted ?? null, rows: trip.crossing?.words ?? null },
      book: book && {
        page: book.game.page, cursor: book.game.cursor, pending: book.game.pending !== null, stickers: pages.filter((page) => page.sticker).length,
        boxes: [...(book.game.words?.boxes ?? [])], made: [...(book.game.record?.made ?? [])], hint: book.game.words?.hint ?? '',
      },
      list: list && { page: list.page, cursor: list.cursor, words: list.lines.map(({ word, state }) => `${word}:${state}`) },
      riding: slide?.riding ?? false,
      lookout: lookout?.name ?? null,
      camera: { position: { ...rig.pose.position }, lookAt: { ...rig.pose.lookAt }, yaw: rig.pose.yaw, distance: rig.pose.distance, closeUp: rig.inCloseUp },
      frames,
      tufts: world.tuftCount,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      audio: audio.state,
    }),
  });

  resize();
  warmUp(renderer, scene, camera);
  hud.hideOverlay();
  mist.classList.remove('is-thick');
  loop.start();
  // She speaks first, and a browser stays silent until something is pressed: choosing a child is that press.
  const choosing = host && !params.has('noui') && (shared.kid === null || place === 'village');
  if (choosing) openChoice();
  else arrive(false);

  const to = await left;
  loop.stop();
  listening.abort();
  sequencer.stop();
  hud.clearMedals();
  hud.setActionVisible(false);
  shared.kid = kids.indexOf(player.view);
  input.dispose();
  // Copies and paint made for this place, then the models they were made from.
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Points)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) material.dispose();
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
  stage?.dispose();
  world.daylight.sun.shadow.map?.dispose();
  library.dispose();
  physics.dispose();
  return to;
}

if (new URLSearchParams(location.search).has('pad')) showPadDebug();
void boot();
