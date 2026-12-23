/** 犯罪现场的声音，全部现场合成：台灯开关、雨、弹壳落桌、钢笔、心跳、盖章、警笛。跟全站声音开关走；只有自己的操作才震动。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";

let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}
function tone(at: number, f: number, gain: number, decay: number, type: OscillatorType = "sine", to = f, attack = 0.004) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(out!); o.start(at); o.stop(at + decay + 0.03);
}
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1.1, attack = 0.01, type: BiquadFilterType = "bandpass") {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random()); s.stop(at + dur + 0.05);
}
/** 低音提琴拨一下 */
const pluck = (t: number, f: number, g = 0.2, d = 0.9) => { tone(t, f, g, d, "triangle"); tone(t, f * 2, g * 0.35, d * 0.5); air(t, g * 0.3, 0.03, 900, 500, 1, 0.002); };
/** 弱音小号似的长音 */
const horn = (t: number, f: number, g = 0.05, d = 1.1) => { tone(t, f, g, d, "sawtooth", f, 0.07); tone(t, f * 1.004, g * 0.7, d, "triangle", f, 0.07); };
const thud = (t: number, g = 0.34) => { tone(t, 120, g, 0.26, "sine", 42); air(t, g * 0.7, 0.07, 700, 220, 0.8, 0.002); };

export type CsCue = "tap" | "pick" | "back" | "drop" | "pen" | "erase" | "marker" | "paper" | "page" | "lampOff" | "lampOn" | "night" | "dawn" | "hold" | "badge" | "string" | "heart" | "wrong" | "right" | "stamp" | "reveal" | "evil" | "win" | "turn" | "tick" | "event" | "chat" | "lock";
export function cue(name: CsCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "tap": air(t, 0.08, 0.04, 2400, 1600, 1, 0.002); break;
      case "pick": air(t, 0.13, 0.08, 1700, 3800, 0.9, 0.004); tone(t, 480, 0.03, 0.1, "triangle"); break;
      case "back": air(t, 0.1, 0.1, 2600, 1200); break;
      case "drop": air(t, 0.17, 0.07, 1500, 700, 0.8, 0.002); tone(t, 160, 0.15, 0.12, "sine", 85); break;
      case "pen": air(t, 0.16, 0.11, 2600, 4600, 2, 0.01); air(t + 0.13, 0.16, 0.12, 2300, 4900, 2, 0.01); break;
      case "erase": air(t, 0.1, 0.16, 1500, 900, 1, 0.03); break;
      case "marker": [2350, 3120, 3900].forEach((f, i) => tone(t + i * 0.006, f, 0.05 - i * 0.012, 0.5 - i * 0.12)); tone(t + 0.11, 2410, 0.028, 0.3); tone(t + 0.17, 2380, 0.016, 0.2); tone(t, 190, 0.13, 0.08, "sine", 110); break;
      case "paper": air(t, 0.13, 0.2, 900, 3000, 0.9, 0.06); break;
      case "page": air(t, 0.12, 0.13, 1400, 3400, 0.9, 0.03); break;
      case "lampOff": tone(t, 1700, 0.1, 0.03, "square"); air(t, 0.2, 0.03, 3200, 1500, 1, 0.001); tone(t + 0.05, 90, 0.14, 0.4, "sine", 50); break;
      case "lampOn": tone(t, 2100, 0.08, 0.025, "square"); air(t, 0.18, 0.03, 3600, 2000, 1, 0.001); break;
      case "night": air(t, 0.34, 2.8, 180, 60, 0.6, 0.12, "lowpass"); air(t, 0.05, 3.2, 3400, 2600, 0.4, 0.8); [0, 0.42, 0.84].forEach((d, i) => pluck(t + 0.5 + d, [82.4, 77.8, 73.4][i], 0.2, 1.2)); break;
      case "dawn": [0, 3, 7, 10].forEach((n, i) => horn(t + 0.1 + i * 0.1, 220 * 2 ** (n / 12), 0.028, 1.6)); pluck(t, 110, 0.2, 1.2); break;
      case "hold": tone(t, 70 + step * 22, 0.12, 0.12, "sine", 60 + step * 22); break;
      case "badge": thud(t, 0.4); [1450, 2210, 3300].forEach((f, i) => tone(t + 0.004, f, 0.06 - i * 0.015, 0.9 - i * 0.2)); break;
      case "string": tone(t, 330, 0.07, 0.8, "triangle", 392); air(t, 0.07, 0.3, 900, 2600, 2, 0.1); break;
      case "heart": tone(t, 62, 0.42, 0.18, "sine", 44); tone(t + 0.17, 54, 0.32, 0.2, "sine", 38); break;
      case "wrong": thud(t, 0.42); [196, 185, 174.6, 155.6].forEach((f, i) => horn(t + 0.14 + i * 0.24, f, 0.06, i === 3 ? 1.1 : 0.32)); break;
      case "right": thud(t, 0.42); for (let i = 0; i < 4; i++) { tone(t + 0.1 + i * 0.5, 640, 0.035, 0.27, "triangle", 900, 0.04); tone(t + 0.35 + i * 0.5, 900, 0.035, 0.27, "triangle", 640, 0.04); } [0, 4, 7, 12].forEach((n, i) => horn(t + 0.1 + i * 0.09, 261.6 * 2 ** (n / 12), 0.045, 1.4)); break;
      case "stamp": thud(t, 0.46); air(t + 0.01, 0.2, 0.05, 1800, 700, 0.8, 0.002); break;
      case "reveal": air(t, 0.12, 0.07, 3000, 1500, 1, 0.003); pluck(t + 0.02, 130.8 * 2 ** ([0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19][step % 12] / 12), 0.13, 0.7); break;
      case "evil": [0, 1, 6].forEach((n, i) => horn(t + i * 0.12, 98 * 2 ** (n / 12), 0.07, 1.8)); thud(t, 0.3); break;
      case "win": [0, 4, 7, 9, 12, 16].forEach((n, i) => { pluck(t + i * 0.13, 196 * 2 ** (n / 12), 0.12, 1.2); horn(t + i * 0.13, 196 * 2 ** (n / 12), 0.03, 0.9); }); break;
      case "turn": pluck(t, 146.8, 0.2, 0.9); pluck(t + 0.16, 220, 0.18, 1.1); tone(t + 0.16, 880, 0.05, 0.8); break;
      case "tick": tone(t, 1150, 0.035, 0.05, "triangle"); break;
      case "event": horn(t, 146.8, 0.05, 0.7); horn(t + 0.22, 207.6, 0.055, 1.3); air(t, 0.12, 0.5, 500, 3400, 0.9, 0.2); break;
      case "chat": tone(t, 720, 0.045, 0.1, "triangle"); tone(t + 0.07, 960, 0.04, 0.14, "triangle"); break;
      case "lock": tone(t, 1500, 0.06, 0.04, "square"); thud(t + 0.05, 0.26); break;
    }
  } catch { /* 有的手机不让出声，不影响玩 */ }
}
export function buzz(p: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch { /* 有的浏览器不让震动 */ }
}
