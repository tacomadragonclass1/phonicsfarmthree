/** A deep growl under everything, swelling and dying away, with chains knocking in it. `share` of its full loudness. */
export function playRumble(context: AudioContext, destination: AudioNode, seconds: number, share = 1): void {
  const volume = 0.55 * share;
  const now = context.currentTime;
  const { sampleRate } = context;
  const noise = context.createBuffer(1, Math.ceil(sampleRate * seconds), sampleRate);
  const samples = noise.getChannelData(0);
  // Each sample leans on the last: noise with its weight in the bass.
  let low = 0;
  for (let i = 0; i < samples.length; i++) {
    low = 0.985 * low + 0.015 * (Math.random() * 2 - 1);
    samples[i] = low * 9;
  }
  const earth = context.createBufferSource();
  earth.buffer = noise;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  // Not lower: a laptop's speakers have nothing under about 150.
  filter.frequency.value = 260;
  const swell = context.createGain();
  swell.gain.setValueAtTime(0.0001, now);
  swell.gain.exponentialRampToValueAtTime(volume, now + 0.6);
  swell.gain.setValueAtTime(volume, now + Math.max(0.6, seconds - 1.3));
  swell.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  const beat = context.createOscillator();
  beat.frequency.value = 6;
  const depth = context.createGain();
  depth.gain.value = 0.35;
  const throb = context.createGain();
  beat.connect(depth).connect(throb.gain);
  earth.connect(filter).connect(throb).connect(swell).connect(destination);
  earth.start(now);
  beat.start(now);
  beat.stop(now + seconds);

  for (let at = 0.5; at < seconds - 0.8; at += 0.11 + 0.2 * Math.random()) {
    const link = context.createOscillator();
    link.type = 'triangle';
    link.frequency.value = 900 + 1500 * Math.random();
    const knock = context.createGain();
    knock.gain.setValueAtTime(volume * 0.1, now + at);
    knock.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.09);
    link.connect(knock).connect(destination);
    link.start(now + at);
    link.stop(now + at + 0.1);
  }
}
