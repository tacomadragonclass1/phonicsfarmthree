const SECONDS = 0.9;

/** A synthesised splash: a falling thump under a burst of noise that closes from bright to dull. */
export function playSplash(context: AudioContext, destination: AudioNode, volume = 0.5): void {
  const now = context.currentTime;
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * SECONDS), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const water = context.createBufferSource();
  water.buffer = noise;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(5200, now);
  filter.frequency.exponentialRampToValueAtTime(420, now + SECONDS);
  const wash = context.createGain();
  wash.gain.setValueAtTime(0.0001, now);
  wash.gain.exponentialRampToValueAtTime(volume, now + 0.03);
  wash.gain.exponentialRampToValueAtTime(0.0001, now + SECONDS);
  water.connect(filter).connect(wash).connect(destination);
  water.start(now);

  const thump = context.createOscillator();
  thump.frequency.setValueAtTime(190, now);
  thump.frequency.exponentialRampToValueAtTime(55, now + 0.22);
  const body = context.createGain();
  body.gain.setValueAtTime(volume, now);
  body.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
  thump.connect(body).connect(destination);
  thump.start(now);
  thump.stop(now + 0.3);
}
