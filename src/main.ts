import * as THREE from 'three';
import type { BlockState, Vec3 } from './core/contracts';
import { FixedStepLoop } from './core/FixedStepLoop';
import { AssetLibrary, AssetLoadError } from './assets/AssetLibrary';
import { MODELS, SOUNDS, type ModelId } from './assets/manifest';
import { configureRenderer } from './assets/look/Daylight';
import { AudioEngine } from './audio/AudioEngine';
import { PhonemeSequencer } from './audio/PhonemeSequencer';
import { FollowCameraRig, screenToWorld } from './camera/FollowCameraRig';
import { applyPose, createGameCamera } from './camera/applyRig';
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
import { blockColliderCentre, buildTestScene } from './world/buildTestScene';
import { PLAYER_START, WALK_LIMIT } from './world/testScene';
import { DebugSource, installDebugHook } from './debug';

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

/** The new-look test scene: walk about, pick up the letter block, hear its sound. */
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

    const [, physics] = await Promise.all([
      library.load(Object.keys(MODELS) as ModelId[], (done, total) => hud.showLoading(done, total)),
      PhysicsWorld.create(),
      audio.load({ m: SOUNDS.m }, new URL(base, document.baseURI).href),
    ]);

    const world = buildTestScene({ scene, library, physics });
    const { player, block } = world;
    const sequencer = new PhonemeSequencer(audio);
    const rules = new CarryRules({ world: physics, blocks: [block.state], pedestals: [] });

    const rig = new FollowCameraRig({
      probe: physics,
      homeYaw: Math.PI,
      distance: 8.8,
      pitch: 14 * DEG,
      lookHeight: 1.4,
      yawRange: Math.PI,
      yawSpeed: 2.2,
      pitchMin: 2 * DEG,
      pitchMax: 65 * DEG,
      pitchSpeed: 1.2,
      holdView: true,
    });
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

    const showReady = (): void => hud.setActionReady(rules.focus !== null || rules.carried !== null);
    rules.on('focusChanged', (target) => {
      block.view.setFocused(target !== null);
      showReady();
    });
    rules.on('pickedUp', (picked: BlockState) => {
      physics.setEnabled(picked.id, false);
      block.view.attachTo(player.view.carryAnchor);
      sequencer.playSequence([picked.letter]);
      showReady();
    });
    rules.on('dropped', (dropped: BlockState) => {
      physics.setPosition(dropped.id, blockColliderCentre(dropped.position));
      physics.setEnabled(dropped.id, true);
      block.view.attachTo(null);
      sequencer.playSequence([dropped.letter]);
      showReady();
    });

    const prev: Vec3 = { ...player.body.position };
    const curr: Vec3 = { ...player.body.position };
    let facingYaw: number = PLAYER_START.yaw * DEG;
    let yawInput = 0;
    let pitchInput = 0;
    let zoomInput = 0;
    let frames = 0;

    function simulate(dt: number): void {
      const s = input.sample();
      const dir = screenToWorld(s.moveX, s.moveY, rig.forwardYaw);
      copyVec(curr, prev);
      if (s.jump) player.body.jump();
      player.body.move(dir.x, dir.z, dt);
      physics.step(dt);
      copyVec(player.body.position, curr);
      if (Math.hypot(dir.x, dir.z) > 0.1) facingYaw = Math.atan2(dir.x, dir.z);
      rules.step(curr, { x: Math.sin(facingYaw), z: Math.cos(facingYaw) }, s.action);
      yawInput = s.cameraYaw;
      pitchInput = s.cameraPitch;
      zoomInput = s.cameraZoom;
      if (s.cameraReset) rig.resetView();
    }

    function render(alpha: number, frameDt: number): void {
      player.view.setPose(prev, curr, alpha);
      player.view.setFacing(facingYaw);
      player.view.setMoving(Math.hypot(player.body.velocity.x, player.body.velocity.z) > 0.3);
      player.view.setCarrying(rules.carried !== null);
      player.view.update(frameDt);
      block.view.update(frameDt);

      const pose = rig.update(player.view.root.position, player.body.velocity, yawInput, frameDt, pitchInput, zoomInput);
      const eye = pose.position;
      const under = physics.groundHeight(eye.x, eye.z, 7.9, (id) => id.startsWith('terrain')) ?? 0;
      if (eye.y < under + 0.6) eye.y = under + 0.6;
      applyPose(camera, pose);
      world.daylight.follow(player.view.root.position);
      renderer.render(scene, camera);
      frames += 1;
    }

    function resize(): void {
      const surface = renderer.domElement;
      renderer.setSize(surface.clientWidth, surface.clientHeight, false);
      camera.aspect = surface.clientWidth / surface.clientHeight;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);

    const loop = new FixedStepLoop({ simulate, render, onError: console.error });
    installDebugHook({
      get ready() { return loop.running && frames > 2; },
      hold: (moveX, moveY, cameraYaw, cameraPitch, cameraZoom) => debug.hold(moveX, moveY, cameraYaw, cameraPitch, cameraZoom),
      press: () => debug.press(),
      teleport: (x, z) => {
        const limit = (v: number): number => Math.max(-WALK_LIMIT, Math.min(WALK_LIMIT, v));
        const y = (physics.groundHeight(limit(x), limit(z), 6) ?? 0) + 0.1;
        player.body.teleport({ x: limit(x), y, z: limit(z) });
        copyVec(player.body.position, prev);
        copyVec(player.body.position, curr);
      },
      state: () => ({
        player: { ...player.body.position },
        grounded: player.body.grounded,
        focus: rules.focus?.kind === 'block' ? rules.focus.block.id : null,
        carried: rules.carried?.id ?? null,
        block: { ...block.state.position },
        camera: { position: { ...rig.pose.position }, yaw: rig.pose.yaw, distance: rig.pose.distance },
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
