// Christmas sound effects, synthesised with Web Audio: no files, works offline.
// iPadOS only allows audio after a tap, so the context is created and resumed
// on the first touch (see unlockAudio). The iPad's silent switch mutes it.
import { storedValue } from "./prefs";

export const soundSetting = storedValue("pocitadlo_sound", "on", ["on", "off"] as const);

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function unlockAudio() {
  const c = audio();
  if (!c) return;
  // A silent blip completes the unlock on older iOS.
  const o = c.createOscillator();
  const g = c.createGain();
  g.gain.value = 0;
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.01);
}

function enabled(): AudioContext | null {
  return soundSetting.read() === "on" ? audio() : null;
}

// A bell: a few inharmonic sine partials with a quick attack and long decay.
function bell(c: AudioContext, freq: number, at: number, volume = 0.25, length = 1.2) {
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(volume, at + 0.005);
  out.gain.exponentialRampToValueAtTime(0.0001, at + length);
  out.connect(c.destination);
  for (const [ratio, amp] of [[1, 1], [2, 0.5], [2.76, 0.3], [5.4, 0.12]]) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = freq * ratio;
    g.gain.value = amp;
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + length);
  }
}

// Sleigh bells: short bursts of high, band-passed noise.
function jingle(c: AudioContext, at: number, shakes = 4) {
  const len = 0.08;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  for (let s = 0; s < shakes; s++) {
    const t = at + s * 0.07;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 7000 + s * 400;
    filter.Q.value = 3;
    const g = c.createGain();
    g.gain.value = 0.5;
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t);
  }
}

export function playCorrect() {
  const c = enabled();
  if (!c) return;
  const t = c.currentTime;
  jingle(c, t, 3);
  bell(c, 1318.5, t + 0.02, 0.18, 0.6); // E6
  bell(c, 1568, t + 0.12, 0.18, 0.8); // G6
}

export function playWrong() {
  const c = enabled();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(140, t + 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.4);
}

// "Rolničky, rolničky" (Jingle Bells, public domain): E E E · E E E · E G C D E
const JINGLE_BELLS: [number, number][] = [
  [659.3, 0.25], [659.3, 0.25], [659.3, 0.5],
  [659.3, 0.25], [659.3, 0.25], [659.3, 0.5],
  [659.3, 0.25], [784, 0.25], [523.3, 0.375], [587.3, 0.125], [659.3, 1],
];

export function playFinish(newRecord: boolean) {
  const c = enabled();
  if (!c) return;
  let t = c.currentTime + 0.1;
  for (const [freq, beats] of JINGLE_BELLS) {
    bell(c, freq, t, 0.22, Math.max(0.5, beats * 1.6));
    t += beats * 0.6;
  }
  jingle(c, c.currentTime + 0.1, 6);
  if (newRecord) {
    // A sparkle on top for a new record.
    for (let i = 0; i < 5; i++) bell(c, 1568 * 2 ** (i / 5), t + i * 0.08, 0.12, 0.6);
    jingle(c, t, 8);
  }
}
