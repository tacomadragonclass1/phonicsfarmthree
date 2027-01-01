import { make } from './drag';

/** Its point is at the bottom left corner, where the writing is. */
const PENCIL = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path d="M4 96 12 70 30 88Z" fill="#f6dcae"/><path d="M4 96 7.2 85.6 14.4 92.8Z" fill="#3a3340"/>
  <path d="M12 70 66 16 84 34 30 88Z" fill="#ffc53d"/><path d="M12 70 66 16 72 22 18 76Z" fill="#ffdc7c"/><path d="M24 82 78 28 84 34 30 88Z" fill="#e79a1f"/>
  <path d="M66 16 72 10 90 28 84 34Z" fill="#b9c6cc"/><path d="M72 10 78 4Q82 0 86 4L96 14Q100 18 96 22L90 28Z" fill="#f08a8f"/>
</svg>`;
/** Seconds for the pencil to come down on the page, for each letter, and to go again. */
const COME = 0.25;
const LETTER = 0.42;
const GO = 0.3;
/** Strokes up and down in one letter. */
const STROKES = 2;

/** Writes what `text` already says, letter by letter, with a pencil. `line` is what it stands on, and must be positioned. */
export function writeOut(line: HTMLElement, text: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = text.getBoundingClientRect();
  const on = line.getBoundingClientRect();
  const letters = text.textContent?.length ?? 0;
  if (letters === 0 || box.width === 0) return;
  // Measured on a page that may still be sliding in, so only from one another.
  const left = box.left - on.left, top = box.top - on.top;
  const pencil = make('span', 'pencil', line);
  pencil.innerHTML = PENCIL;
  const writing = LETTER * letters;
  const at = (x: number, y: number, lift = 0): string => `translate(${left + x * box.width}px, ${top + y * box.height}px) translate(${lift * 30}%, ${lift * -45}%)`;
  const steps = letters * STROKES * 2;
  const total = COME + writing + GO;
  const frames: Keyframe[] = [{ transform: at(0, 0.45, 1), opacity: 0, offset: 0 }];
  for (let i = 0; i <= steps; i++) frames.push({ transform: at(i / steps, i % 2 ? 0.86 : 0.38), opacity: 1, offset: (COME + (writing * i) / steps) / total });
  frames.push({ transform: at(1.05, 0.5, 1), opacity: 0, offset: 1 });
  // Never longer than it takes: a page turned meanwhile takes it along.
  pencil.animate(frames, { duration: total * 1000, fill: 'both' }).finished.then(() => pencil.remove(), () => undefined);
  text.animate([{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% -4% -20% 0)' }], { duration: writing * 1000, delay: COME * 1000, fill: 'backwards' });
}
