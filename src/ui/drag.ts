/** Pixels a finger may slip and still mean a tap. */
const TAP_SLOP = 9;

export interface DragHandlers {
  tap: () => void;
  /** Where the finger is while the thing is dragged, and null once it is let go. */
  over: (at: { x: number; y: number } | null) => void;
  drop: (x: number, y: number) => void;
}

/** Lets a finger or mouse tap a thing, or drag it and let go. */
export function draggable(node: HTMLElement, on: DragHandlers): void {
  let from: { x: number; y: number; moved: boolean } | null = null;
  node.addEventListener('pointerdown', (event) => {
    if (from) return;
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    from = { x: event.clientX, y: event.clientY, moved: false };
  });
  node.addEventListener('pointermove', (event) => {
    if (!from) return;
    const dx = event.clientX - from.x, dy = event.clientY - from.y;
    if (Math.hypot(dx, dy) > TAP_SLOP) from.moved = true;
    if (!from.moved) return;
    node.classList.add('is-dragged');
    node.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
    on.over({ x: event.clientX, y: event.clientY });
  });
  const release = (event: PointerEvent, cancelled: boolean): void => {
    if (!from) return;
    const { moved } = from;
    from = null;
    node.classList.remove('is-dragged');
    node.style.transform = '';
    on.over(null);
    if (cancelled) return;
    if (moved) on.drop(event.clientX, event.clientY);
    else on.tap();
  };
  node.addEventListener('pointerup', (event) => release(event, false));
  node.addEventListener('pointercancel', (event) => release(event, true));
}

/** Which of these is nearest to a point, if it is within `reach` of its own widths; -1 for none. */
export function nearestTo(nodes: readonly HTMLElement[], x: number, y: number, reach: number): number {
  let best = -1, nearest = reach;
  nodes.forEach((node, i) => {
    const r = node.getBoundingClientRect();
    const d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) / r.width;
    if (d < nearest) {
      nearest = d;
      best = i;
    }
  });
  return best;
}

export function make(tag: string, className: string, parent?: HTMLElement): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
}
