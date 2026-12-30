import { retrying } from '../core/retrying';
import type { Disposable } from '../core/contracts';
import type { ClipBackend, ClipHandle } from './PhonemeSequencer';
import { playChime } from './Chime';
import { makeDance, playBoom } from './DanceMusic';
import { playClunk } from './Clunk';
import { playRumble } from './Rumble';
import { playSplash } from './Splash';

const NOOP_HANDLE: ClipHandle = { stop: () => {} };

/**
 * Web Audio backend for the phoneme clips. One master gain, one source node per
 * play, so a stopped clip never looks like a clip that finished.
 */
export class AudioEngine implements ClipBackend, Disposable {
  private readonly context: AudioContext;
  private readonly master: GainNode;
  private readonly buffers = new Map<string, AudioBuffer>();
  private disposed = false;
  private silenced = false;
  private band: AudioBuffer | null = null;
  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor(context?: AudioContext) {
    this.context = context ?? new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 1;
    this.master.connect(this.context.destination);
  }

  /**
   * Fetch and decode every entry, all at once: one after another the clips cost
   * a network round trip each before the game could start. If several fail, the
   * one reported is the first in the list. A clip that fails is never substituted.
   */
  async load(entries: Record<string, { url: string }>, baseUrl?: string): Promise<void> {
    const results = await Promise.allSettled(
      Object.entries(entries).map(([key, entry]) => this.loadOne(key, entry.url, baseUrl)),
    );
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
  }

  private async loadOne(key: string, entryUrl: string, baseUrl?: string): Promise<void> {
    const url = baseUrl ? new URL(entryUrl, baseUrl).href : entryUrl;

    let bytes: ArrayBuffer;
    try {
      bytes = await retrying(async () => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      });
    } catch (error) {
      throw new Error(`AudioEngine: could not fetch ${url}: ${reason(error)}`);
    }

    try {
      this.buffers.set(key.toLowerCase(), await this.context.decodeAudioData(bytes));
    } catch (error) {
      throw new Error(`AudioEngine: could not decode ${url}: ${reason(error)}`);
    }
  }

  /** For good: nothing is heard for the rest of the page's life, whatever is pressed. */
  silence(): void {
    this.silenced = true;
    if (this.context.state === 'running') void this.context.suspend();
  }

  /** Call from a user gesture; browsers start the context silent until then. */
  async unlock(): Promise<boolean> {
    if (this.disposed || this.silenced) return false;
    if (this.context.state !== 'running') {
      await this.context.resume();
    }
    return this.context.state === 'running';
  }

  get state(): AudioContextState {
    return this.context.state;
  }

  has(key: string): boolean {
    return this.buffers.has(key.toLowerCase());
  }

  /** Seconds a clip lasts; 0 for one that is not loaded. */
  duration(key: string): number {
    return this.buffers.get(key.toLowerCase())?.duration ?? 0;
  }

  /** A suspended context still schedules: the browser starts it once resumed. */
  play(key: string, onEnded: () => void): ClipHandle {
    const buffer = this.buffers.get(key.toLowerCase());
    if (!buffer || this.disposed) return NOOP_HANDLE;
    if (this.silenced) {
      // The context is asleep and would never report an end, and the game waits for her to finish speaking.
      const timer = setTimeout(onEnded, buffer.duration * 1000);
      return { stop: () => clearTimeout(timer) };
    }

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master);
    source.onended = () => {
      source.disconnect();
      onEnded();
    };
    source.start();

    let stopped = false;
    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        // Detach first: a manual stop must not be reported as a natural end.
        source.onended = null;
        source.stop();
        source.disconnect();
      },
    };
  }

  /** A synthesised bell: there is no bell recording in the manifest. */
  chime(frequency?: number): void {
    if (this.disposed) return;
    // AudioContext and GainNode satisfy Chime's structural types, so no cast.
    playChime(this.context, this.master, { frequency });
  }

  /** Somebody falling in the lake: a thump, then a wash of water. */
  splash(): void {
    if (this.disposed) return;
    playSplash(this.context, this.master);
  }

  /** Something huge turning over under the lake, and its chains. `share` of its full loudness. */
  rumble(seconds: number, share = 1): void {
    if (this.disposed) return;
    playRumble(this.context, this.master, seconds, share);
  }

  /** Has the band tune up, so that `dance` can start on the beat. `beat` in seconds. */
  async tuneUp(beat: number): Promise<void> {
    if (this.disposed || this.band) return;
    this.band = await makeDance(beat);
  }

  /** The band plays until told to stop; then it fades. */
  dance(playing: boolean): void {
    if (this.disposed) return;
    const now = this.context.currentTime;
    if (this.playing) {
      const { source, gain } = this.playing;
      gain.gain.setTargetAtTime(0, now, 0.5);
      source.stop(now + 2.5);
      this.playing = null;
    }
    if (!playing || !this.band || this.silenced) return;
    const source = this.context.createBufferSource(), gain = this.context.createGain();
    source.buffer = this.band;
    source.loop = true;
    gain.gain.value = 1.1;
    source.connect(gain).connect(this.master);
    source.start();
    this.playing = { source, gain };
  }

  /** A firework far off, `side` from -1 to 1. */
  boom(side: number): void {
    if (!this.disposed && !this.silenced) playBoom(this.context, this.master, side);
  }

  /** The lever by the giant going over. */
  clunk(): void {
    if (!this.disposed) playClunk(this.context, this.master);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.buffers.clear();
    this.master.disconnect();
    void this.context.close();
  }
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
