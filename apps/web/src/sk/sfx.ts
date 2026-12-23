/** 骷髅王音效：全部用 Web Audio 现场合成，不用外部素材。音量压低，跟随全站音效开关。 */
import { soundOn } from "../drawing/feel.ts";

export type SKSound = "deal" | "pick" | "place" | "drum" | "yo" | "coin" | "coins" | "slash" | "claw" | "thunder" | "siren" | "whale" | "deep" | "splash" | "puff" | "lead" | "gather" | "won" | "over" | "hit" | "miss" | "win" | "chip";
let ctx: AudioContext | null = null, out: AudioNode | null = null;
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    const g = ctx.createGain(), lim = ctx.createDynamicsCompressor(); g.gain.value = 0.3; g.connect(lim).connect(ctx.destination); out = g;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
/** 一个音：f0 滑到 f1，attack 秒起音 */
function tone(c: AudioContext, at: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = "sine", attack = 0.005, vib = 0, lp = 0) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
  if (vib) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = 5.5; k.gain.value = vib; l.connect(k).connect(o.frequency); l.start(at); l.stop(at + dur); }
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  let n: AudioNode = o; if (lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; o.connect(f); n = f; }
  n.connect(g).connect(out!); o.start(at); o.stop(at + dur + 0.03);
}
/** 一阵噪声：滤波从 f0 扫到 f1，peak 是最响的位置（0–1） */
function noise(c: AudioContext, at: number, dur: number, vol: number, f0: number, f1: number, q = 1, peak = 0.08, type: BiquadFilterType = "bandpass") {
  const len = Math.max(1, Math.floor(c.sampleRate * dur)), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.max(0.004, dur * peak)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f).connect(g).connect(out!); s.start(at);
}
const bell = (c: AudioContext, t: number, f: number, v: number, d = 0.5) => { tone(c, t, f, f, d, v, "sine", 0.003); tone(c, t, f * 2.76, f * 2.76, d * 0.5, v * 0.4, "sine", 0.003); tone(c, t, f * 5.4, f * 5.4, d * 0.25, v * 0.2, "sine", 0.002); };
const PLAY: Record<SKSound, (c: AudioContext, t: number, k: number) => void> = {
  deal: (c, t) => noise(c, t, 0.09, 0.22, 2200, 4300, 0.9, 0.35),
  pick: (c, t) => { noise(c, t, 0.03, 0.3, 3000, 3200, 2); tone(c, t, 620, 760, 0.05, 0.05, "triangle"); },
  place: (c, t) => { noise(c, t, 0.07, 0.6, 900, 600, 1.2, 0.05); tone(c, t, 170, 95, 0.12, 0.35); },
  drum: (c, t, k) => { tone(c, t, 105 + k * 8, 46, 0.34, 0.95); noise(c, t, 0.07, 0.5, 700, 300, 0.8, 0.05); },
  yo: (c, t, k) => { const f = [147, 131, 110][k] ?? 131; for (const m of [1, 1.006, 1.5]) tone(c, t, f * m * 1.05, f * m, 0.42, 0.13, "sawtooth", 0.05, 3, 720); },
  coin: (c, t, k) => bell(c, t, 1180 * 1.06 ** k, 0.16, 0.35),
  coins: (c, t) => { for (let i = 0; i < 9; i++) bell(c, t + i * 0.045 + Math.random() * 0.02, 1100 + Math.random() * 1100, 0.08, 0.25); },
  slash: (c, t) => { noise(c, t, 0.2, 0.6, 5200, 1300, 1.4, 0.3); bell(c, t + 0.05, 2300, 0.07, 0.4); },
  claw: (c, t) => { for (let i = 0; i < 3; i++) noise(c, t + i * 0.055, 0.12, 0.45, 3600, 1100, 2, 0.2); tone(c, t, 150, 82, 0.4, 0.3, "sawtooth", 0.04, 18, 600); },
  thunder: (c, t) => { noise(c, t, 0.14, 0.9, 6000, 800, 0.5, 0.03, "lowpass"); noise(c, t + 0.05, 1.7, 0.95, 340, 60, 0.6, 0.08, "lowpass"); tone(c, t, 62, 34, 1.2, 0.6); },
  siren: (c, t) => { [[659, 784], [784, 988], [988, 880]].forEach(([a, b], i) => { tone(c, t + i * 0.24, a, b, 0.55, 0.11, "sine", 0.09, 9); tone(c, t + i * 0.24, a / 2, b / 2, 0.55, 0.06, "triangle", 0.1, 5); }); },
  whale: (c, t) => { tone(c, t, 180, 420, 0.9, 0.24, "sine", 0.2, 12); tone(c, t + 0.5, 420, 150, 1.0, 0.2, "sine", 0.15, 14); },
  deep: (c, t) => { tone(c, t, 72, 40, 1.3, 0.6, "sawtooth", 0.2, 5, 240); noise(c, t, 1.1, 0.35, 240, 90, 1, 0.4, "lowpass"); },
  splash: (c, t) => { noise(c, t, 0.75, 0.75, 1500, 420, 0.5, 0.12); noise(c, t + 0.08, 0.6, 0.3, 4200, 1800, 0.7, 0.2); },
  puff: (c, t) => noise(c, t, 0.28, 0.3, 700, 1900, 0.8, 0.3),
  lead: (c, t) => { tone(c, t, 523, 523, 0.1, 0.12, "triangle"); tone(c, t + 0.07, 784, 784, 0.18, 0.13, "triangle"); },
  gather: (c, t) => noise(c, t, 0.32, 0.36, 1300, 3800, 0.9, 0.6),
  won: (c, t) => { [523, 659, 784].forEach((f, i) => tone(c, t + i * 0.07, f, f, 0.26, 0.15, "triangle")); bell(c, t + 0.2, 1568, 0.1, 0.5); },
  over: (c, t) => { tone(c, t, 233, 220, 0.2, 0.18, "triangle"); tone(c, t + 0.16, 175, 156, 0.36, 0.2, "triangle"); },
  chip: (c, t, k) => { noise(c, t, 0.04, 0.5, 1700, 1300, 1.6); bell(c, t, 900 + k * 90, 0.12, 0.3); },
  hit: (c, t) => { tone(c, t, 130, 70, 0.14, 0.6); noise(c, t, 0.06, 0.6, 1200, 700, 1); [659, 880].forEach((f, i) => tone(c, t + 0.06 + i * 0.07, f, f, 0.24, 0.14, "triangle")); },
  miss: (c, t) => { tone(c, t, 196, 131, 0.34, 0.18, "triangle"); noise(c, t + 0.1, 0.35, 0.25, 700, 260, 0.8, 0.2); },
  win: (c, t) => { [[392, 0], [523, 0.14], [659, 0.28], [784, 0.42], [659, 0.6], [784, 0.74], [1047, 0.9]].forEach(([f, d]) => { tone(c, t + d, f, f, 0.42, 0.13, "triangle", 0.01); tone(c, t + d, f / 2, f / 2, 0.42, 0.08, "sawtooth", 0.02, 0, 900); }); for (let i = 0; i < 12; i++) bell(c, t + 1 + i * 0.06, 1200 + Math.random() * 1200, 0.06, 0.3); },
};
export function skSound(kind: SKSound, k = 0) {
  if (!soundOn()) return;
  try { const c = audio(); if (c) PLAY[kind](c, c.currentTime + 0.005, k); } catch { /* 没有声音也能玩 */ }
}
