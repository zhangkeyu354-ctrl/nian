/** 瞎掰王音效：Web Audio 现场合成，不用外部素材。开关和音量由界面传进来。 */
export type XBSound = "tap" | "pick" | "flip" | "jingle" | "dark" | "beam" | "drum" | "truth" | "bluff" | "fart" | "throw" | "splat" | "coin" | "loss" | "tick" | "found" | "fooled" | "crown" | "mic" | "shake" | "finale" | "no";
let ctx: AudioContext | null = null, out: GainNode | null = null, volume = 0.7, on = true;
export function setSound(enabled: boolean, v: number) { on = enabled; volume = Math.max(0, Math.min(1, v)); if (out) out.gain.value = 0.42 * volume; }
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A(); out = ctx.createGain(); out.gain.value = 0.42 * volume; out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
function tone(c: AudioContext, f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number, lp?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  if (lp) { const q = c.createBiquadFilter(); q.type = "lowpass"; q.frequency.value = lp; o.connect(q).connect(g); } else o.connect(g);
  g.connect(out!); o.start(at); o.stop(at + dur + 0.03);
}
function noise(c: AudioContext, at: number, dur: number, vol: number, f0: number, f1 = f0, q = 1, peak = 0.02) {
  const n = Math.max(1, Math.floor(c.sampleRate * dur)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + dur * peak + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f).connect(g).connect(out!); s.start(at);
}
/** 铜管：两支微失谐锯齿波过低通，长号、小号都用它 */
function brass(c: AudioContext, f: number, at: number, dur: number, vol: number, to?: number) {
  for (const k of [0.996, 1.004]) tone(c, f * k, at, dur, vol, "sawtooth", to && to * k, 1500);
}
function fart(c: AudioContext, t: number) {
  const o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = "sawtooth"; o.frequency.setValueAtTime(118, t); o.frequency.linearRampToValueAtTime(82, t + 0.35); o.frequency.linearRampToValueAtTime(150, t + 0.62); o.frequency.linearRampToValueAtTime(64, t + 0.9);
  lfo.type = "square"; lfo.frequency.setValueAtTime(31, t); lfo.frequency.linearRampToValueAtTime(17, t + 0.9); depth.gain.value = 0.45;
  f.type = "lowpass"; f.frequency.value = 620; f.Q.value = 5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.6, t + 0.03); g.gain.setValueAtTime(0.6, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  const am = c.createGain(); am.gain.value = 0.55; lfo.connect(depth).connect(am.gain);
  o.connect(f).connect(am).connect(g).connect(out!); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1);
  noise(c, t, 0.8, 0.12, 500, 260, 0.8, 0.2);
}
export function sfx(kind: XBSound, step = 0) {
  if (!on || !volume || document.visibilityState === "hidden") return;
  try {
    const c = audio(); if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "tap": tone(c, 520, t, 0.05, 0.16, "triangle", 380); break;
      case "no": tone(c, 170, t, 0.11, 0.25, "square", 130, 700); break;
      case "pick": tone(c, 440, t, 0.07, 0.22, "triangle", 620); tone(c, 880, t + 0.05, 0.1, 0.12); break;
      case "mic": noise(c, t, 0.05, 0.4, 1600, 700, 1.2); tone(c, 660, t + 0.05, 0.16, 0.15); tone(c, 990, t + 0.11, 0.2, 0.12); break;
      case "flip": noise(c, t, 0.17, 0.45, 1300, 4200, 0.8, 0.4); break;
      case "jingle": [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { tone(c, f, t + i * 0.11, i === 5 ? 0.7 : 0.2, 0.22, "triangle"); tone(c, f * 2, t + i * 0.11, 0.14, 0.05); }); brass(c, 131, t, 0.3, 0.12); brass(c, 196, t + 0.55, 0.6, 0.12); break;
      case "dark": noise(c, t, 0.06, 0.6, 420, 180, 1); tone(c, 92, t, 0.5, 0.5, "sine", 44); break;
      case "beam": noise(c, t, 0.035, 0.38, 2300, 900, 2); break;
      case "drum": for (let i = 0; i < 26; i++) noise(c, t + i * 0.05 - (i > 16 ? (i - 16) * 0.006 : 0), 0.06, 0.07 + i * 0.011, 230, 170, 1.1); break;
      case "truth": [784, 988, 1175, 1568].forEach((f, i) => tone(c, f, t + 0.05 + i * 0.07, 0.65, 0.2, "triangle")); noise(c, t, 0.07, 0.8, 260, 120, 0.9); break;
      case "bluff": noise(c, t, 0.07, 0.75, 240, 110, 0.9); brass(c, 247, t + 0.05, 0.16, 0.16, 233); brass(c, 185, t + 0.23, 0.34, 0.17, 147); break;
      case "fart": fart(c, t); break;
      case "throw": noise(c, t, 0.34, 0.26, 500, 1900, 1.4, 0.4); break;
      case "splat": noise(c, t, 0.16, 0.9, 900, 220, 0.8); tone(c, 210, t, 0.16, 0.5, "sine", 62); noise(c, t + 0.09, 0.12, 0.25, 1500, 500, 1.4); break;
      case "coin": tone(c, 988 * 1.06 ** step, t, 0.07, 0.16, "square", undefined, 3800); tone(c, 1319 * 1.06 ** step, t + 0.06, 0.3, 0.16, "square", undefined, 3800); break;
      case "loss": tone(c, 330, t, 0.13, 0.2, "triangle", 262); tone(c, 247, t + 0.12, 0.3, 0.2, "triangle", 165); break;
      case "tick": tone(c, 1250, t, 0.045, 0.24, "square", 900, 2600); break;
      case "found": [523, 659, 784].forEach((f) => brass(c, f, t, 0.18, 0.1)); [587, 740, 880, 1175].forEach((f) => brass(c, f, t + 0.2, 0.75, 0.09)); break;
      case "fooled": [311, 294, 277].forEach((f, i) => brass(c, f, t + i * 0.24, 0.22, 0.17)); brass(c, 262, t + 0.72, 0.85, 0.2, 233); break;
      case "crown": [1047, 1319, 1568, 2093].forEach((f, i) => tone(c, f, t + i * 0.055, 0.4, 0.13)); break;
      case "shake": noise(c, t, 0.28, 0.35, 700, 2400, 1.2, 0.3); break;
      case "finale": [392, 523, 659, 784].forEach((f, i) => brass(c, f, t + i * 0.14, i === 3 ? 0.9 : 0.18, 0.13)); noise(c, t + 0.42, 1.8, 0.22, 2400, 3600, 0.4, 0.3); break;
    }
  } catch { /* 声音设备出错时静默 */ }
}
