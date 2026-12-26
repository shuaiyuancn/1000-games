// Every sound is synthesised, so the site ships no audio files.
export type Sound = 'tap' | 'pop' | 'coin' | 'hit' | 'lose' | 'win' | 'whoosh' | 'blip' | 'thud' | 'shoot';
let ac: AudioContext | null = null;
export const audio = { muted: false, vibrate: true };

function ctx(): AudioContext | null {
  if (audio.muted) return null;
  try { ac ??= new AudioContext(); if (ac.state === 'suspended') void ac.resume(); } catch { return null; }
  return ac;
}
function tone(a: AudioContext, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(a: AudioContext, dur: number, vol: number, freq: number): void {
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol; s.buffer = buf;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
/** Plays a sound. `pitch` is a multiplier, handy for rising combos. */
export function play(s: Sound, pitch = 1): void {
  const a = ctx(); if (!a) return;
  switch (s) {
    case 'tap': tone(a, 'triangle', 520 * pitch, 380 * pitch, 0.07, 0.16); break;
    case 'blip': tone(a, 'square', 660 * pitch, 660 * pitch, 0.05, 0.06); break;
    case 'pop': tone(a, 'sine', 420 * pitch, 860 * pitch, 0.09, 0.2); break;
    case 'coin': tone(a, 'triangle', 880 * pitch, 880 * pitch, 0.07, 0.14); tone(a, 'triangle', 1320 * pitch, 1320 * pitch, 0.16, 0.14, 0.07); break;
    case 'hit': noise(a, 0.12, 0.3, 1800); tone(a, 'sawtooth', 200 * pitch, 70, 0.14, 0.14); break;
    case 'thud': noise(a, 0.1, 0.22, 500); tone(a, 'sine', 140 * pitch, 60, 0.12, 0.25); break;
    case 'shoot': tone(a, 'square', 900 * pitch, 240, 0.08, 0.05); break;
    case 'whoosh': noise(a, 0.2, 0.12, 2600); break;
    case 'lose': tone(a, 'triangle', 392, 370, 0.18, 0.18); tone(a, 'triangle', 311, 290, 0.2, 0.18, 0.17); tone(a, 'triangle', 233, 180, 0.4, 0.18, 0.36); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(a, 'triangle', f, f, 0.2, 0.16, i * 0.11)); break;
  }
}
export function buzz(ms = 12): void { if (audio.vibrate && !audio.muted && navigator.vibrate && navigator.userActivation?.hasBeenActive) try { navigator.vibrate(ms); } catch { /* unsupported */ } }
