import * as THREE from 'three';
import type { BlockState, Vec3 } from './core/contracts';
import { FixedStepLoop } from './core/FixedStepLoop';
import { AssetLibrary, AssetLoadError } from './assets/AssetLibrary';
import { SOUNDS } from './assets/manifest';
import { CLEAR_MORNING, configureRenderer } from './assets/look/Daylight';
import { AudioEngine } from './audio/AudioEngine';
import { PhonemeSequencer } from './audio/PhonemeSequencer';
import { FollowCameraRig, screenToWorld } from './camera/FollowCameraRig';
import { applyPose, createGameCamera } from './camera/applyRig';
import { LookoutWatch } from './camera/LookoutWatch';
import { boxOnScreen, overlaps, type ScreenRect } from './camera/onScreen';
import { CLOSE_UP, LETTER_HOLD, WALKING_VIEW } from './camera/views';
import { CarryRules } from './game/CarryRules';
import { ButtonSource } from './input/ButtonSource';
import { GamepadSource } from './input/GamepadSource';
import { InputManager } from './input/InputManager';
import { KeyboardSource } from './input/KeyboardSource';
import { PointerSource } from './input/PointerSource';
import { PhysicsWorld } from './physics/PhysicsWorld';
import { Hud, type ElLike } from './ui/Hud';
import { showFpsCounter } from './ui/FpsCounter';
import { showPadDebug } from './ui/padDebug';
import { BLOCK_SIZE, blockColliderCentre, buildScene, groundFromSky } from './world/buildScene';
import { GORGE } from './world/gorgeScene';
import { modelsOf, type Lookout } from './world/scenePlan';
import { DayCycle, TIMES } from './world/DayCycle';
import { SlideRide } from './world/SlideRide';
import { TEST_SCENE } from './world/testScene';
import { DebugSource, installDebugHook, letterSeen } from './debug';

const DEG = Math.PI / 180;
/** Slow school laptops: past this many pixels per CSS pixel nobody sees a difference, but the GPU does. */
const MAX_PIXEL_RATIO = 1.5;

const copyVec = (from: Vec3, to: Vec3): void => {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
};

function errorMessage(error: unknown): string {
  if (error instanceof AssetLoadError) return `Could not load ${error.url}: ${error.message}`;
  return `Something went wrong: ${error instanceof Error ? error.message : String(error)}`;
}

/** The new look: walk about, pick up the letter block, hear its sound. */
async function boot(): Promise<void> {
  const canvas = document.getElementById('game');
  const ui = document.getElementById('ui');
  if (!(canvas instanceof HTMLCanvasElement) || !ui) {
    console.error('Phonics Farm needs a #game canvas and a #ui layer.');
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const button = new ButtonSource();
  // Safe: the HUD only touches the DOM members it names, which every element has.
  const hud = new Hud({ root: ui as unknown as ElLike, doc: document, onAction: () => button.press() });

  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    configureRenderer(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

    const scene = new THREE.Scene();
    const base = import.meta.env.BASE_URL;
    const library = new AssetLibrary({ baseUrl: base });
    const audio = new AudioEngine();
    // `?mute` in the address: a silent game, for testing where sound is unwelcome.
    if (params.has('mute')) audio.silence();

    const plan = params.has('test') ? TEST_SCENE : GORGE;
    const letters = plan.letters.map((at) => at.letter);
    const [, physics] = await Promise.all([
      library.load(modelsOf(plan), (done, total) => hud.showLoading(done, total)),
      PhysicsWorld.create(),
      audio.load(Object.fromEntries(letters.map((letter) => [letter, SOUNDS[letter]])), new URL(base, document.baseURI).href),
    ]);

    const world = buildScene({ plan, scene, library, physics });
    const { player, blocks } = world;
    // `?day`, `?dusk`, `?night`, `?dawn` hold the clock there; `?cycle` runs a whole day in a minute.
    const heldTime = (Object.keys(TIMES) as (keyof typeof TIMES)[]).find((name) => params.has(name)) ?? (plan === TEST_SCENE ? 'day' : undefined);
    const cycle = new DayCycle(plan.air ?? CLEAR_MORNING, params.has('cycle') ? 60 : undefined);
    if (heldTime) cycle.set(TIMES[heldTime]);
    else cycle.set(0);
    const viewOf = (id: string) => blocks.find((b) => b.state.id === id)?.view;
    const slide = plan.slide ? new SlideRide(plan.slide) : null;
    const sequencer = new PhonemeSequencer(audio);
    const rules = new CarryRules({ world: physics, blocks: blocks.map((b) => b.state), pedestals: [] });

    const rig = new FollowCameraRig({ probe: physics, ...WALKING_VIEW });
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
    window.addEventListener('blur', () => input.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) input.releaseAll(); });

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
    let showing: 'letter' | 'lookout' | null = null;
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

    const prev: Vec3 = { ...player.body.position };
    const curr: Vec3 = { ...player.body.position };
    let facingYaw: number = plan.start.yaw * DEG;
    let yawInput = 0;
    let pitchInput = 0;
    let zoomInput = 0;
    let frames = 0;
    let clock = 0;
    /** Set from the console to see the place from anywhere. */
    let lookFrom: { eye: THREE.Vector3; at: THREE.Vector3 } | null = null;

    function simulate(dt: number): void {
      const s = input.sample();
      const dir = screenToWorld(s.moveX, s.moveY, rig.forwardYaw);
      copyVec(curr, prev);
      if (slide && (slide.riding || slide.tryStart(curr))) {
        const ride = slide.step(dt);
        player.body.teleport(ride.position);
        facingYaw = ride.yaw;
        copyVec(player.body.position, curr);
      } else {
        if (s.jump) player.body.jump();
        player.body.move(dir.x, dir.z, dt);
        physics.step(dt);
        copyVec(player.body.position, curr);
        if (Math.hypot(dir.x, dir.z) > 0.1) facingYaw = Math.atan2(dir.x, dir.z);
        rules.step(curr, { x: Math.sin(facingYaw), z: Math.cos(facingYaw) }, s.action);
      }
      yawInput = s.cameraYaw;
      pitchInput = s.cameraPitch;
      zoomInput = s.cameraZoom;
      if (s.cameraReset) rig.resetView();
    }

    /** Tips the camera up to the view while he is at a lookout. A letter always comes first. */
    function visitLookouts(frameDt: number): void {
      const here = lookouts.update(curr.x, curr.z, frameDt, showing === 'letter' && rig.inCloseUp);
      if (here === lookout) return;
      lookout = here;
      if (here) {
        rig.startCloseUp(here.shot);
        showing = 'lookout';
      } else if (showing === 'lookout') rig.endCloseUp();
    }

    function render(alpha: number, frameDt: number): void {
      player.view.setPose(prev, curr, alpha);
      player.view.setFacing(facingYaw);
      const walking = Math.hypot(player.body.velocity.x, player.body.velocity.z) > 0.3;
      player.view.setMoving(walking);
      closeUpHold -= frameDt;
      if (walking && closeUpHold <= 0 && showing === 'letter') rig.endCloseUp();
      visitLookouts(frameDt);
      player.view.setLookingUp(lookout?.lookUp ?? false);
      player.view.setCarrying(rules.carried !== null);
      player.view.update(frameDt);
      for (const b of blocks) b.view.update(frameDt);
      clock += frameDt;
      world.update(clock, curr);
      if (!heldTime) cycle.update(frameDt);
      world.setSky(cycle, clock, curr);

      player.view.carryAnchor.getWorldPosition(carriedAt);
      const pose = rig.update(player.view.root.position, player.body.velocity, yawInput, frameDt, pitchInput, zoomInput);
      const eye = pose.position;
      const under = groundFromSky(physics, eye.x, eye.z);
      if (eye.y < under + 0.6) eye.y = under + 0.6;
      applyPose(camera, pose);
      if (lookFrom) {
        camera.position.copy(lookFrom.eye);
        camera.lookAt(lookFrom.at);
      }
      world.daylight.follow(player.view.root.position);
      renderer.render(scene, camera);
      const letter = letterRect();
      hud.setActionAside(letter !== null && overlaps(letter, buttonRect) && !actionReady());
      frames += 1;
    }

    /** The letter that matters now: the one he holds, or else the nearest. */
    function nearestBlock(): (typeof blocks)[number] {
      const far = (b: (typeof blocks)[number]): number => (b.state.carried ? -1 : Math.hypot(b.state.position.x - curr.x, b.state.position.z - curr.z));
      return blocks.reduce((best, b) => (far(b) < far(best) ? b : best));
    }

    /** Pixels that letter's block covers. */
    function letterRect(): ScreenRect | null {
      const surface = renderer.domElement;
      return boxOnScreen(nearestBlock().view.body.matrixWorld, BLOCK_SIZE, camera, surface.clientWidth, surface.clientHeight);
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
    window.addEventListener('resize', resize);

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
        ...letterSeen(camera, nearestBlock().view.body, BLOCK_SIZE, player.view.root),
      }),
      state: () => ({
        player: { ...player.body.position },
        grounded: player.body.grounded,
        focus: rules.focus?.kind === 'block' ? rules.focus.block.id : null,
        carried: rules.carried?.id ?? null,
        block: { ...nearestBlock().state.position },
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
    // Browsers only allow sound after a press; the first one of any kind unlocks it.
    const unlock = (): void => void audio.unlock().catch(() => undefined);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    hud.hideOverlay();
    hud.setActionVisible(!params.has('noui'));
    measureButton();
    loop.start();
    if (params.has('fps')) {
      showFpsCounter(ui, () => `${canvas.width}x${canvas.height}  ${Math.round(renderer.info.render.triangles / 1000)}k tris`);
    }
  } catch (error) {
    hud.showError(errorMessage(error));
    console.error(error);
  }
}

if (new URLSearchParams(location.search).has('pad')) showPadDebug();
void boot();
