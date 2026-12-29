/** A big old lever going over: a ratchet's few clicks, then iron on stone. */
export function playClunk(context: AudioContext, destination: AudioNode, volume = 0.5): void {
  const now = context.currentTime;
  const knock = (at: number, from: number, to: number, long: number, loud: number, type: OscillatorType): void => {
    const tone = context.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(from, now + at);
    tone.frequency.exponentialRampToValueAtTime(to, now + at + long);
    const gain = context.createGain();
    gain.gain.setValueAtTime(loud * volume, now + at);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + long);
    tone.connect(gain).connect(destination);
    tone.start(now + at);
    tone.stop(now + at + long + 0.02);
  };
  for (let i = 0; i < 4; i++) knock(i * 0.09, 1300 - i * 120, 500, 0.05, 0.25, 'square');
  knock(0.4, 260, 90, 0.35, 1, 'triangle');
  knock(0.41, 620, 410, 0.5, 0.35, 'triangle');
}
