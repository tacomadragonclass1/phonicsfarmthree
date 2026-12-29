/** The band at the lake's end: a skipping tune on wooden bars over bass, drum and shaker. Eight bars, round and round. */
const BARS = 8;
const STEPS = BARS * 8;
const RATE = 32000;
/** Eighths. Semitones over middle C; null rests. */
const TUNE: readonly (number | null)[] = [
  0, null, 4, 7, 9, null, 7, null, 9, null, 12, 9, 7, null, 4, null,
  2, null, 4, 7, 4, null, 2, null, 0, 2, 4, 2, 0, null, -3, null,
  0, null, 4, 7, 9, null, 7, null, 9, 12, 14, 12, 9, null, 7, null,
  16, null, 14, 12, 14, null, 9, null, 12, null, 12, 7, 12, null, null, null,
];
/** One root a bar: C, F, G, Am, C, F, G, C. */
const ROOTS = [0, 5, 7, 9, 0, 5, 7, 0];
const hertz = (semitone: number): number => 261.63 * 2 ** (semitone / 12);

/** Made ahead of time, in one piece, so that a slow machine never drops a note. */
export async function makeDance(beat: number): Promise<AudioBuffer> {
  const eighth = beat / 2, long = STEPS * eighth;
  // What rings on past the end is folded back over the start, or the loop would click.
  const tail = 1;
  const room = new OfflineAudioContext(1, Math.ceil((long + tail) * RATE), RATE);
  const out = room.createGain();
  out.gain.value = 0.42;
  out.connect(room.destination);
  const voice = (at: number, type: OscillatorType, from: number, to: number, length: number, loud: number, bright = 6000): void => {
    const tone = room.createOscillator(), gain = room.createGain(), soft = room.createBiquadFilter();
    tone.type = type;
    tone.frequency.setValueAtTime(from, at);
    if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
    soft.type = 'lowpass';
    soft.frequency.value = bright;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(soft).connect(gain).connect(out);
    tone.start(at);
    tone.stop(at + length + 0.02);
  };
  const hiss = room.createBuffer(1, RATE, RATE);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const brush = (at: number, length: number, loud: number, pitch: number): void => {
    const source = room.createBufferSource(), band = room.createBiquadFilter(), gain = room.createGain();
    source.buffer = hiss;
    band.type = 'bandpass';
    band.frequency.value = pitch;
    band.Q.value = 0.8;
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(band).connect(gain).connect(out);
    source.start(at, Math.random() * 0.5);
    source.stop(at + length);
  };
  for (let i = 0; i < STEPS; i++) {
    const at = i * eighth, root = ROOTS[i >> 3], note = TUNE[i];
    if (note !== null) {
      voice(at, 'triangle', hertz(note + 12), hertz(note + 12), 0.42, 0.34);
      voice(at, 'sine', hertz(note + 24) * 2, hertz(note + 24) * 2, 0.09, 0.10);
    }
    if (i % 2 === 0) voice(at, 'triangle', hertz(root - (i % 4 ? 17 : 24)), hertz(root - (i % 4 ? 17 : 24)), 0.3, 0.42, 900);
    // The strum between the beats that makes it skip.
    if (i % 2 === 1) for (const third of [0, root === 9 ? 3 : 4, 7]) voice(at, 'sawtooth', hertz(root + third), hertz(root + third), 0.12, 0.05, 2200);
    if (i % 4 === 0) voice(at, 'sine', 150, 48, 0.24, 0.85);
    if (i % 4 === 2) brush(at, 0.14, 0.5, 1700);
    brush(at, 0.05, i % 2 ? 0.20 : 0.10, 7000);
  }
  const whole = await room.startRendering();
  const from = whole.getChannelData(0), count = Math.round(long * RATE);
  const loop = new AudioBuffer({ length: count, numberOfChannels: 1, sampleRate: RATE });
  const to = loop.getChannelData(0);
  for (let i = 0; i < count; i++) to[i] = from[i] + (from[count + i] ?? 0);
  return loop;
}

/** A shell opening far off: a soft thud, late as sound is, and its crackle. */
export function playBoom(context: AudioContext, destination: AudioNode, side: number): void {
  const now = context.currentTime + 0.12;
  const pan = context.createStereoPanner();
  pan.pan.value = Math.max(-0.8, Math.min(0.8, side));
  pan.connect(destination);
  const thud = context.createOscillator(), body = context.createGain();
  thud.frequency.setValueAtTime(130, now);
  thud.frequency.exponentialRampToValueAtTime(42, now + 0.4);
  body.gain.setValueAtTime(0.22, now);
  body.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
  thud.connect(body).connect(pan);
  thud.start(now);
  thud.stop(now + 0.52);
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 1.3), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / context.sampleRate;
    samples[i] = (Math.random() < 0.004 + 0.02 * Math.exp(-t * 9) ? Math.random() * 2 - 1 : 0) * Math.exp(-t * 2.2);
  }
  const crackle = context.createBufferSource(), quiet = context.createGain();
  crackle.buffer = noise;
  quiet.gain.value = 0.12;
  crackle.connect(quiet).connect(pan);
  crackle.start(now + 0.05);
}
