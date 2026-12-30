import type { Vec3 } from '../core/contracts';

interface Spot { x: number; z: number }

/** As quick as her walk to the gate. */
const SPEED = 3.6;

/** Annette's short walks between her own place and the community board. It moves the very position the rest of the game knows her by. */
export class Stroll {
  yaw = 0;
  private to: Spot | null = null;

  constructor(private readonly position: Vec3, private readonly board: Spot, private readonly groundY: (x: number, z: number) => number, private readonly home: Spot = { x: position.x, z: position.z }) {}

  get walking(): boolean {
    return this.to !== null;
  }

  toBoard(): void {
    this.to = this.board;
  }

  goHome(): void {
    this.to = this.home;
  }

  step(dt: number): void {
    const { to, position } = this;
    if (!to) return;
    const dx = to.x - position.x, dz = to.z - position.z;
    const left = Math.hypot(dx, dz);
    const share = left > 0 ? Math.min(1, (SPEED * dt) / left) : 1;
    position.x += dx * share;
    position.z += dz * share;
    position.y = this.groundY(position.x, position.z);
    if (share < 1) this.yaw = Math.atan2(dx, dz);
    else this.to = null;
  }
}

/** Beside the board and a little before it, so that the book on it shows between two people: `side` metres to the right, `out` metres in front. */
export function besideBoard({ x, z, yaw }: { x: number; z: number; yaw: number }, side: number, out: number): Spot {
  const turn = (yaw * Math.PI) / 180;
  return { x: x + side * Math.cos(turn) + out * Math.sin(turn), z: z - side * Math.sin(turn) + out * Math.cos(turn) };
}
