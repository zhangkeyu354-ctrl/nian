/** 买单音效：全部现场合成，音量压低，跟随全站音效开关；不做震动。 */
import { soundOn } from "../drawing/feel.ts";

export type LCSound = "plate" | "pour" | "lid" | "burn" | "door" | "slide" | "coffee" | "candle" | "print" | "bell" | "coin" | "tear" | "stamp" | "bust" | "win" | "turn" | "pick" | "nope" | "whoosh" | "ready" | "slam" | "tick" | "register" | "slip" | "cheers";
let ctx: AudioContext | null = null, out: GainNode | null = null;
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain();
    out.gain.value = 0.3;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
function tone(c: AudioContext, f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at); o.stop(at + dur + 0.02);
}
function noise(c: AudioContext, at: number, dur: number, vol: number, freq: number, q = 0.9, to?: number) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.frequency.setValueAtTime(freq, at); f.Q.value = q; g.gain.value = vol;
  if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
  src.connect(f).connect(g).connect(out!);
  src.start(at);
}
export function lcSound(s: LCSound) {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005;
  switch (s) {
    case "nope": tone(c, 196, t, 0.08, 0.12, "triangle", 165); tone(c, 165, t + 0.09, 0.12, 0.12, "triangle", 130); break;
    case "whoosh": noise(c, t, 0.2, 0.2, 900, 0.8, 3200); break;
    case "ready": tone(c, 1319, t, 0.16, 0.07); tone(c, 1760, t + 0.1, 0.4, 0.08); break;
    case "slam": tone(c, 92, t, 0.3, 0.45, "sine", 38); noise(c, t, 0.12, 0.35, 260); tone(c, 1320, t + 0.02, 0.5, 0.03); break;
    // 合计往上跳数；收银机开抽屉；分账条滑出来；碰杯
    case "tick": for (let i = 0; i < 7; i++) tone(c, 1250 + i * 70, t + i * 0.042, 0.03, 0.05, "square"); break;
    case "register": tone(c, 2637, t, 0.7, 0.1); tone(c, 3520, t + 0.05, 0.6, 0.06); noise(c, t + 0.02, 0.05, 0.3, 1500); tone(c, 140, t + 0.16, 0.16, 0.28, "sine", 70); noise(c, t + 0.16, 0.12, 0.2, 700); break;
    case "slip": noise(c, t, 0.13, 0.22, 2600, 1, 1200); break;
    case "cheers": for (const d of [0, 0.06]) { tone(c, 2489 + d * 3000, t + d, 0.55, 0.055); tone(c, 5230 + d * 2000, t + d, 0.3, 0.025); } noise(c, t, 0.03, 0.12, 4200); break;
    case "pick": noise(c, t, 0.05, 0.22, 2600); break;
    // 瓷盘落在桌布上：闷一下，再带一点瓷的余音
    case "plate": tone(c, 170, t, 0.09, 0.2, "sine", 95); tone(c, 2350, t + 0.004, 0.16, 0.05); tone(c, 3720, t + 0.004, 0.1, 0.025); noise(c, t, 0.05, 0.22, 900); break;
    case "pour": for (let i = 0; i < 6; i++) tone(c, 420 + i * 45 + (i % 2) * 60, t + i * 0.055, 0.07, 0.05, "sine", 620 + i * 50); break;
    case "lid": tone(c, 1180, t, 0.7, 0.09); tone(c, 2960, t, 0.45, 0.045); noise(c, t, 0.25, 0.18, 1800, 0.8, 5200); break;
    case "burn": noise(c, t, 0.75, 0.42, 5200, 0.5, 1900); noise(c, t + 0.05, 0.5, 0.2, 700); break;
    case "door": noise(c, t, 0.16, 0.16, 520, 5, 780); tone(c, 105, t + 0.17, 0.13, 0.3, "sine", 60); break;
    case "slide": noise(c, t, 0.3, 0.3, 700, 1.1, 2400); break;
    case "coffee": for (let i = 0; i < 8; i++) tone(c, 300 + ((i * 83) % 190), t + i * 0.06, 0.08, 0.05, "sine", 520); noise(c, t, 0.5, 0.07, 3200); break;
    case "candle": tone(c, 784, t, 0.18, 0.09, "triangle"); tone(c, 988, t + 0.16, 0.18, 0.09, "triangle"); tone(c, 1175, t + 0.32, 0.3, 0.09, "triangle"); noise(c, t + 0.75, 0.3, 0.25, 900, 0.6); break;
    case "print": for (let i = 0; i < 14; i++) noise(c, t + i * 0.05, 0.03, 0.2, 3100 + (i % 3) * 300, 3); break;
    case "bell": tone(c, 1568, t, 0.9, 0.13); tone(c, 3136, t, 0.6, 0.05); tone(c, 4704, t, 0.3, 0.02); break;
    case "coin": tone(c, 2093, t, 0.12, 0.08, "triangle"); tone(c, 2794, t + 0.07, 0.28, 0.08, "triangle"); break;
    case "tear": noise(c, t, 0.32, 0.4, 2200, 0.7, 6200); break;
    case "stamp": tone(c, 125, t, 0.16, 0.42, "sine", 50); noise(c, t, 0.05, 0.4, 420); break;
    case "bust": [523, 494, 466, 392].forEach((f, i) => tone(c, f, t + i * 0.19, i === 3 ? 0.6 : 0.2, 0.09, "triangle", i === 3 ? 330 : undefined)); break;
    case "win": [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, f, t + i * 0.09, 0.32, 0.1, "triangle")); break;
    case "turn": tone(c, 880, t, 0.1, 0.06); tone(c, 1175, t + 0.08, 0.14, 0.05); break;
  }
}
