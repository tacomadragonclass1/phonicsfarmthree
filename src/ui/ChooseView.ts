/** Pixels a finger must slide to turn the ring. */
const SWIPE = 40;

export interface ChooseOptions {
  ui: HTMLElement;
  count: number;
  onTurn: (by: number) => void;
  onChoose: () => void;
}

/** Arrows, dots and the play button around the children at the opening. No words: the players cannot read yet. */
export class ChooseView {
  private readonly root = document.createElement('div');
  private readonly dots: HTMLElement[] = [];
  private downAt: number | null = null;

  constructor(options: ChooseOptions) {
    this.root.className = 'kid-choice';
    this.root.addEventListener('pointerdown', (event) => { this.downAt = event.clientX; });
    this.root.addEventListener('pointerup', (event) => {
      const slid = this.downAt === null ? 0 : event.clientX - this.downAt;
      this.downAt = null;
      if (Math.abs(slid) > SWIPE) options.onTurn(slid < 0 ? 1 : -1);
    });
    this.button('kid-arrow is-back', 'Previous child', () => options.onTurn(-1));
    this.button('kid-arrow', 'Next child', () => options.onTurn(1));
    const foot = document.createElement('div');
    foot.className = 'kid-foot';
    const row = document.createElement('div');
    row.className = 'kid-dots';
    for (let i = 0; i < options.count; i++) this.dots.push(row.appendChild(document.createElement('i')));
    foot.append(row, this.button('start-button', 'Play', options.onChoose));
    this.root.appendChild(foot);
    options.ui.appendChild(this.root);
  }

  show(index: number): void {
    this.dots.forEach((dot, i) => dot.classList.toggle('is-on', i === index));
  }

  close(): void {
    this.root.remove();
  }

  private button(className: string, label: string, onPress: () => void): HTMLElement {
    const node = document.createElement('button');
    node.className = className;
    node.setAttribute('aria-label', label);
    node.addEventListener('pointerdown', (event) => {
      // Not focused, or the space bar would press it as well as the game's own button.
      event.preventDefault();
      event.stopPropagation();
      onPress();
    });
    return this.root.appendChild(node);
  }
}
