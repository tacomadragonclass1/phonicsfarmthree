import * as THREE from 'three';
import type { ScreenRect } from './camera/onScreen';
import type { InputSource, InputState, Vec3 } from './core/contracts';

/**
 * Console-driven input: the values it is told to hold, plus a latched press.
 * It is one of the InputManager sources, so the console drives the same path a
 * pad does and nothing in the game has to know it exists.
 */
export class DebugSource implements InputSource {
  private moveX = 0;
  private moveY = 0;
  private cameraYaw = 0;
  private cameraPitch = 0;
  private cameraZoom = 0;
  private latched = false;

  hold(moveX: number, moveY: number, cameraYaw = 0, cameraPitch = 0, cameraZoom = 0): void {
    this.cameraPitch = cameraPitch;
    this.cameraZoom = cameraZoom;
    this.moveX = moveX;
    this.moveY = moveY;
    this.cameraYaw = cameraYaw;
  }

  press(): void {
    this.latched = true;
  }

  sample(out: InputState): void {
    out.moveX += this.moveX;
    out.moveY += this.moveY;
    out.cameraYaw += this.cameraYaw;
    out.cameraPitch += this.cameraPitch;
    out.cameraZoom += this.cameraZoom;
    if (this.latched) {
      out.action = true;
      this.latched = false;
    }
  }

  release(): void {
    this.moveX = 0;
    this.moveY = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0;
    this.cameraZoom = 0;
    this.latched = false;
  }

  dispose(): void {
    this.release();
  }
}

/** What the console can read back: where everything is, as plain data. */
export interface DebugHook {
  /** True once the loop is running. */
  readonly ready: boolean;
  hold(moveX: number, moveY: number, cameraYaw?: number, cameraPitch?: number, cameraZoom?: number): void;
  press(): void;
  teleport(x: number, z: number): void;
  /** View the place from anywhere, without haze unless asked: for overview pictures. */
  look(eye: [number, number, number], at: [number, number, number], hazy?: boolean): void;
  /** The player's camera reset. */
  reset(): void;
  /** Where the letter is on screen and how much of it Chuck leaves uncovered. */
  letter(): { rect: ScreenRect | null; button: ScreenRect } & LetterSeen;
  state(): {
    player: Vec3;
    grounded: boolean;
    focus: string | null;
    carried: string | null;
    block: Vec3 | null;
    camera: { position: Vec3; lookAt: Vec3; yaw: number; distance: number; closeUp: boolean };
    /** Annette's game: what she wants, where she is, and how far the ending has got. */
    hunt: { wanted: string | null; x: number; z: number; left: number; chapter: string } | null;
    /** Which child is played, and which stands in front while choosing. */
    kid: number;
    choosing: number | null;
    round: number;
    /** The tricky words, while he leafs through them. */
    list: { page: number; cursor: string; words: string[] } | null;
    book: { page: number; cursor: string; pending: boolean; stickers: number; boxes: (string | null)[]; made: string[]; hint: string } | null;
    frames: number;
    /** What the last frame cost to draw. */
    tufts: number;
    triangles: number;
    calls: number;
    audio: string;
  };
}

export interface LetterSeen {
  /** 0..1 of the letter on the side turned most towards the camera. */
  seen: number;
  /** How squarely that side faces the camera: 1 is straight on. */
  squareness: number;
}

/** Rays from the camera to a grid over the letter, against `cover` (Chuck) only. Slow: for checks, not for play. */
export function letterSeen(camera: THREE.Camera, block: THREE.Object3D, size: number, cover: THREE.Object3D): LetterSeen {
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const own = new Set<THREE.Object3D>();
  block.traverse((node) => own.add(node));
  const meshes: THREE.Object3D[] = [];
  cover.traverse((node) => { if (node instanceof THREE.Mesh && !own.has(node)) meshes.push(node); });

  const middle = block.localToWorld(new THREE.Vector3(0, size / 2, 0));
  let best = { squareness: -1, turn: 0 };
  for (let side = 0; side < 4; side += 1) {
    const turn = (side * Math.PI) / 2;
    const normal = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)).transformDirection(block.matrixWorld);
    const squareness = normal.dot(eye.clone().sub(middle).normalize());
    if (squareness > best.squareness) best = { squareness, turn };
  }
  const ray = new THREE.Raycaster();
  let clear = 0;
  const grid = 7;
  for (let i = 0; i < grid * grid; i += 1) {
    const across = ((i % grid) / (grid - 1) - 0.5) * size * 0.66;
    const up = size / 2 + (Math.floor(i / grid) / (grid - 1) - 0.5) * size * 0.6;
    const point = new THREE.Vector3(across, up, size / 2 + 0.01).applyAxisAngle(THREE.Object3D.DEFAULT_UP, best.turn);
    block.localToWorld(point);
    const far = point.distanceTo(eye);
    ray.set(eye, point.sub(eye).normalize());
    ray.far = far;
    if (ray.intersectObjects(meshes, false).length === 0) clear += 1;
  }
  return { seen: clear / (grid * grid), squareness: best.squareness };
}

export function installDebugHook(hook: DebugHook): void {
  (window as unknown as { __pf: DebugHook }).__pf = hook;
}
