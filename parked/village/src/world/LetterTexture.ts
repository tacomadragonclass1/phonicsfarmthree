import * as THREE from 'three';
import type { Disposable } from '../core/contracts';

/** Minimal 2D canvas surface -- injected so this runs in Node tests. */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): Ctx2DLike | null;
}

/** Only the members the drawing uses. */
export interface Ctx2DLike {
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillStyle: string;
  globalAlpha: number;
  fillRect(x: number, y: number, width: number, height: number): void;
  fillText(text: string, x: number, y: number): void;
}

export type CanvasFactory = (size: number) => CanvasLike;

export interface LetterTextureOptions {
  createCanvas: CanvasFactory;
  fontFamily?: string;
  fontWeight?: number;
  size?: number;
  /** Ink for the consonants. */
  ink?: string;
  /** Ink for a, e, i, o and u. */
  vowelInk?: string;
}

const DEFAULT_FAMILY = 'Fredoka';
const DEFAULT_WEIGHT = 600;
const DEFAULT_SIZE = 384;
/**
 * Consonants in dark ink, vowels in red, so the vowel is the one that stands
 * out in a word. Both read on the cream and on the gold a focused block turns.
 */
const DEFAULT_INK = '#2a211c';
const DEFAULT_VOWEL_INK = '#b3261e';
const VOWELS = 'aeiou';

/** The panel's cream paint. The texture is the whole face, so it carries the ground colour too. */
export const PANEL_CREAM = '#f6ecd6';
/** The lit lip of the pressed-in letter, and the worn paint toward the panel's rim. */
const LIP = '#fffdf6';
const WEAR = '#8a5a2b';

/**
 * Drawn font size as a fraction of the canvas. Fredoka runs 0.687 em above the
 * baseline and 0.205 em below, so at 0.9 a 'b' and a 'p' both clear the rim by
 * a tenth of the panel.
 */
const FONT_RATIO = 0.9;
/** Shared baseline as a fraction of the canvas. */
const BASELINE_RATIO = 0.72;
/** How far the lit lip sits down-right of the letter, as a fraction of the canvas. */
const LIP_OFFSET = 0.011;
/** Rim wear: this many nested bands, each this wide, as a fraction of the canvas. */
const WEAR_BANDS = 6;
const WEAR_BAND = 0.012;

function letterKey(letter: string): string {
  const key = letter.toLowerCase();
  if (!/^[a-z]$/.test(key)) {
    throw new RangeError(`LetterTexture needs one a-z character, got "${letter}"`);
  }
  return key;
}

/** One texture per letter, created on first use and reused. */
export class LetterTextureCache implements Disposable {
  private readonly createCanvas: CanvasFactory;
  private readonly fontFamily: string;
  private readonly fontWeight: number;
  private readonly size: number;
  private readonly ink: string;
  private readonly vowelInk: string;
  private readonly textures = new Map<string, THREE.CanvasTexture<CanvasLike>>();
  private disposed = false;

  constructor(options: LetterTextureOptions) {
    this.createCanvas = options.createCanvas;
    this.fontFamily = options.fontFamily ?? DEFAULT_FAMILY;
    this.fontWeight = options.fontWeight ?? DEFAULT_WEIGHT;
    this.size = options.size ?? DEFAULT_SIZE;
    this.ink = options.ink ?? DEFAULT_INK;
    this.vowelInk = options.vowelInk ?? DEFAULT_VOWEL_INK;
  }

  get(letter: string): THREE.CanvasTexture<CanvasLike> {
    const key = letterKey(letter);
    const cached = this.textures.get(key);
    if (cached) return cached;

    const canvas = this.createCanvas(this.size);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('LetterTexture canvas has no 2d context');

    const size = this.size;
    // The texture is the painted face itself, not a sticker over it: cream to
    // every edge, so the letter is lit, shaded and curved with the panel.
    ctx.globalAlpha = 1;
    ctx.fillStyle = PANEL_CREAM;
    ctx.fillRect(0, 0, size, size);

    // Paint rubbed thin toward the rim, darkest at the very edge.
    ctx.fillStyle = WEAR;
    ctx.globalAlpha = 0.035;
    for (let band = WEAR_BANDS; band >= 1; band -= 1) {
      const w = band * WEAR_BAND * size;
      ctx.fillRect(0, 0, size, w);
      ctx.fillRect(0, size - w, size, w);
      ctx.fillRect(0, w, w, size - 2 * w);
      ctx.fillRect(size - w, w, w, size - 2 * w);
    }
    ctx.globalAlpha = 1;

    ctx.font = `${this.fontWeight} ${FONT_RATIO * size}px ${this.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // One baseline for every letter. Centring each glyph's own box would put
    // 'a' lower than 'b' or 'g', so blocks side by side would not read as a line.
    const x = size / 2;
    const y = BASELINE_RATIO * size;
    // A pale lip down-right of the ink reads as the far wall of a groove
    // catching the light: the letter looks pressed into the wood, then painted.
    ctx.fillStyle = LIP;
    ctx.fillText(key, x + LIP_OFFSET * size, y + LIP_OFFSET * size);
    ctx.fillStyle = VOWELS.includes(key) ? this.vowelInk : this.ink;
    ctx.fillText(key, x, y);

    const texture = new THREE.CanvasTexture<CanvasLike>(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    this.textures.set(key, texture);
    return texture;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
  }
}

/** Wait until the web font is usable before any texture is drawn. */
export async function loadLetterFont(
  url: string,
  family: string = DEFAULT_FAMILY,
  weight: number = DEFAULT_WEIGHT,
): Promise<void> {
  // Node tests have no font API; nothing is drawn there, so there is nothing to wait for.
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return;
  // FontFaceDescriptors.weight is a string, so the numeric weight is stringified.
  const face = new FontFace(family, `url(${url})`, { weight: String(weight) });
  await face.load();
  document.fonts.add(face);
}
