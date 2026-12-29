/** A stick turned this far from where it was is a new direction, not a tremble of the thumb. */
const NEW_DIRECTION = 0.6;
const LET_GO = 0.3;

/**
 * Which way the camera counts as looking for the walking stick. While the camera swings home by itself a held stick keeps
 * its old meaning, or he would veer off his path (and off the stepping stones) with nobody having moved a thumb.
 */
export class SteadyStick {
  private last: number | null = null;
  private held: { yaw: number; angle: number } | null = null;

  yaw(moveX: number, moveY: number, cameraYaw: number, returning: boolean): number {
    const angle = Math.atan2(moveX, -moveY);
    if (Math.hypot(moveX, moveY) < LET_GO) this.held = null;
    else if (this.held) {
      const turned = angle - this.held.angle;
      if (Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) > NEW_DIRECTION) this.held = null;
    } else if (returning && this.last !== null) this.held = { yaw: this.last, angle };
    // Remembered only while he walks: a stick first pushed mid-swing means what the picture shows.
    this.last = Math.hypot(moveX, moveY) < LET_GO ? null : cameraYaw;
    return this.held?.yaw ?? cameraYaw;
  }
}
