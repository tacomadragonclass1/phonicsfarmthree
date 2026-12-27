/** How often the read-out changes, milliseconds. Faster than this cannot be read. */
const WINDOW = 500;

export interface FpsReading {
  fps: number;
  /** The longest single frame in the window: a stutter shows here when the average hides it. */
  slowest: number;
}

/** Averages frame times. Pure, so it can be tested without a browser. */
export class FpsMeter {
  private last: number | null = null;
  private elapsed = 0;
  private frames = 0;
  private slowest = 0;

  /** `now` in milliseconds. Returns a reading once per window, otherwise null. */
  frame(now: number): FpsReading | null {
    if (this.last === null) {
      this.last = now;
      return null;
    }
    const took = now - this.last;
    this.last = now;
    this.elapsed += took;
    this.frames += 1;
    this.slowest = Math.max(this.slowest, took);
    if (this.elapsed < WINDOW) return null;
    const reading = { fps: Math.round((this.frames * 1000) / this.elapsed), slowest: Math.round(this.slowest) };
    this.elapsed = 0;
    this.frames = 0;
    this.slowest = 0;
    return reading;
  }
}

/** `?fps` in the address: frame rate, slowest frame and drawing size, top left. */
export function showFpsCounter(root: HTMLElement, details: () => string): void {
  const box = document.createElement('div');
  box.className = 'fps-counter';
  box.textContent = '… fps';
  root.appendChild(box);
  const meter = new FpsMeter();
  const tick = (now: number): void => {
    const reading = meter.frame(now);
    if (reading) box.textContent = `${reading.fps} fps\nslowest ${reading.slowest} ms\n${details()}`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
