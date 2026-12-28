/** `pause`: seconds of quiet after it, before the next. */
export interface ScriptStep { run: () => void; pause: number }

/** Things said or done one after another, each once the last has been heard to its end. */
export class Script {
  private next = 0;
  private wait = 0;

  constructor(private readonly quiet: () => boolean, private readonly steps: readonly ScriptStep[]) {}

  step(dt: number): void {
    if (!this.quiet()) return;
    this.wait -= dt;
    if (this.wait > 0 || this.next >= this.steps.length) return;
    const { run, pause } = this.steps[this.next];
    this.next += 1;
    this.wait = pause;
    run();
  }
}
