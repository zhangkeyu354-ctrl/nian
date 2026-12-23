/** 拉密音效：骨牌、木架、碎冰都用 Web Audio 现场合成，不加载素材。跟随全站音效开关。 */
import { soundOn } from "../drawing/feel.ts";

export type RKSound = "pick" | "drop" | "clack" | "slide" | "draw" | "good" | "commit" | "ice" | "deny" | "tick" | "warn" | "win" | "lose" | "dusk";

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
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
function tone(c: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at);
  o.stop(at + dur + 0.02);
}
function noise(c: AudioContext, at: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = "bandpass") {
  const len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(out!);
  src.start(at);
}
/** 骨牌磕在绒布上：硬的一声加一点闷响。每张音高略不同 */
function clack(c: AudioContext, at: number, vol = 1) {
  const k = 0.92 + Math.random() * 0.16;
  noise(c, at, 0.03, 0.55 * vol, 2600 * k, 2.2);
  tone(c, 1180 * k, at, 0.045, 0.09 * vol, "triangle", 760 * k);
  tone(c, 210 * k, at, 0.07, 0.16 * vol, "sine", 120);
}
export function rkSound(kind: RKSound) {
  if (!soundOn()) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "pick": noise(c, t, 0.018, 0.28, 3400, 3); tone(c, 1500, t, 0.035, 0.04, "triangle", 1800); break;
      case "drop": noise(c, t, 0.02, 0.22, 2400, 3); tone(c, 1200, t, 0.035, 0.03, "triangle", 900); break;
      case "clack": clack(c, t); break;
      case "slide": noise(c, t, 0.16, 0.16, 1500, 0.8); break;
      case "draw": for (let i = 0; i < 3; i++) clack(c, t + i * 0.055, 0.28); noise(c, t, 0.2, 0.12, 900, 0.7); break;
      case "good": tone(c, 1047, t, 0.16, 0.05, "triangle"); tone(c, 1568, t + 0.07, 0.24, 0.045, "sine"); break;
      case "commit": clack(c, t); [523, 784, 1047].forEach((f, i) => tone(c, f, t + 0.04 + i * 0.07, 0.26, 0.06, "triangle")); break;
      case "ice": // 先裂几声，再整片碎开
        for (const [d, v] of [[0, 0.5], [0.09, 0.4], [0.2, 0.6]] as const) { noise(c, t + d, 0.03, v, 5200, 4); tone(c, 2600, t + d, 0.05, 0.05, "square", 1500); }
        noise(c, t + 0.34, 0.5, 0.6, 4200, 0.6, "highpass");
        for (let i = 0; i < 9; i++) tone(c, 2200 + Math.random() * 3200, t + 0.36 + Math.random() * 0.5, 0.18, 0.03, "sine");
        break;
      case "deny": tone(c, 196, t, 0.12, 0.08, "triangle", 150); break;
      case "tick": noise(c, t, 0.015, 0.3, 3200, 5); break;
      case "warn": tone(c, 660, t, 0.14, 0.06, "triangle"); tone(c, 660, t + 0.18, 0.18, 0.06, "triangle"); break;
      case "win": for (let i = 0; i < 8; i++) clack(c, t + i * 0.05, 0.5); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, f, t + 0.3 + i * 0.11, 0.42, 0.08, "triangle")); break;
      case "lose": tone(c, 392, t, 0.3, 0.07, "triangle", 330); tone(c, 294, t + 0.24, 0.45, 0.07, "triangle", 262); break;
      case "dusk": [262, 330, 392].forEach((f, i) => tone(c, f, t + i * 0.12, 1.3, 0.035, "sine")); break;
    }
  } catch {
    /* 没有声卡或被浏览器拦下时不出声 */
  }
}
