/** Flip 7 音效：Web Audio 现场合成，不用外部素材，跟随全站音效开关。凑到第几张就升几个音，一听就知道快到 7 了。 */
import { soundOn } from "../drawing/feel.ts";

export type FLSound = "deal" | "draw" | "flip" | "roll" | "land" | "mod" | "bust" | "saved" | "freeze" | "flip3" | "heart" | "stay" | "flip7" | "round" | "end" | "tick" | "win" | "lose" | "grab" | "action" | "steal" | "swap" | "toss" | "wipe" | "minus" | "zero" | "lucky" | "laugh";
let ctx: AudioContext | null = null, out: GainNode | null = null;
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A(); out = ctx.createGain(); out.gain.value = 0.3; out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
function tone(c: AudioContext, f: number, at: number, dur: number, vol: number, type: OscillatorType = "triangle", to?: number, low?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  let n: AudioNode = o;
  if (low) { const l = c.createBiquadFilter(); l.type = "lowpass"; l.frequency.value = low; o.connect(l); n = l; }
  n.connect(g).connect(out!); o.start(at); o.stop(at + dur + 0.02);
}
function hiss(c: AudioContext, at: number, dur: number, vol: number, f0: number, f1: number, q = 0.9, peak = 0.3) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + dur * peak); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f).connect(g).connect(out!); s.start(at);
}
const SCALE = [392, 440, 494, 587, 659, 784, 988];

/** k：凑到第几张（1–7），只有 land 用 */
export function flSound(kind: FLSound, k = 1) {
  if (!soundOn()) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "deal": hiss(c, t, 0.1, 0.24, 2000, 4200); break;
      case "grab": hiss(c, t, 0.05, 0.2, 2600, 3600, 1.6); break;
      case "draw": hiss(c, t, 0.2, 0.32, 1300, 4400); break;
      case "flip": hiss(c, t, 0.05, 0.5, 2400, 1500, 1.4, 0.1); tone(c, 240, t, 0.08, 0.14, "sine", 150); break;
      case "roll": for (let i = 0; i < 22; i++) hiss(c, t + i * 0.034, 0.05, 0.1 + i * 0.012, 260, 190, 1.2, 0.1); break;
      case "land": { const f = SCALE[Math.min(6, Math.max(0, k - 1))]; hiss(c, t, 0.05, 0.3, 1200, 800, 1.4, 0.1); tone(c, f, t + 0.02, 0.28, 0.15); tone(c, f * 2, t + 0.02, 0.2, 0.05, "sine"); break; }
      case "mod": for (const [i, f] of [784, 1175].entries()) tone(c, f, t + i * 0.07, 0.22, 0.11); break;
      case "bust": // 一声闷撞，然后整排灯掉电
        hiss(c, t, 0.12, 1, 900, 240, 0.8, 0.06); tone(c, 130, t, 0.3, 0.5, "sine", 46);
        tone(c, 520, t + 0.12, 0.75, 0.1, "sawtooth", 60, 1400);
        for (let i = 0; i < 7; i++) hiss(c, t + 0.38 + i * 0.055, 0.03, 0.3, 3400 - i * 300, 1800, 3, 0.1);
        break;
      case "saved": tone(c, 180, t, 0.16, 0.3, "sine", 90); for (const [i, f] of [659, 880, 1109, 1319].entries()) tone(c, f, t + 0.06 + i * 0.07, 0.4, 0.09); break;
      case "heart": for (const [i, f] of [659, 988].entries()) tone(c, f, t + i * 0.09, 0.36, 0.1, "sine"); break;
      case "freeze": hiss(c, t, 0.5, 0.26, 5200, 1800, 1.2, 0.15); for (const [i, f] of [2093, 1760, 1480, 1175].entries()) tone(c, f, t + i * 0.06, 0.45, 0.06, "sine"); break;
      case "flip3": for (let i = 0; i < 3; i++) { tone(c, 660, t + i * 0.13, 0.09, 0.1, "square", 640, 2200); tone(c, 990, t + i * 0.13, 0.09, 0.05, "square", 960, 2600); } break;
      case "action": hiss(c, t, 0.3, 0.3, 600, 3200); tone(c, 330, t + 0.02, 0.3, 0.1, "triangle", 660); break;
      case "stay": hiss(c, t, 0.05, 0.5, 700, 400, 1.2, 0.1); tone(c, 196, t, 0.14, 0.24, "sine", 130); tone(c, 784, t + 0.1, 0.16, 0.09); tone(c, 1047, t + 0.17, 0.26, 0.09); break;
      case "round": for (const [i, f] of [392, 523, 659].entries()) tone(c, f, t + i * 0.1, 0.3, 0.1); hiss(c, t, 0.45, 0.2, 800, 3000); break;
      case "end": for (const [i, f] of [659, 523, 392].entries()) tone(c, f, t + i * 0.12, 0.34, 0.09); break;
      case "flip7":
        for (let i = 0; i < 7; i++) { tone(c, SCALE[i], t + i * 0.11, 0.24, 0.14); tone(c, SCALE[i] * 2, t + i * 0.11, 0.16, 0.04, "sine"); }
        for (const f of [392, 494, 587, 784]) { tone(c, f, t + 0.86, 1.3, 0.11, "sawtooth", undefined, 2400); tone(c, f * 2, t + 0.86, 1.2, 0.05); }
        hiss(c, t + 0.86, 0.9, 0.3, 5200, 7000, 0.6, 0.05);
        break;
      // 下面几个是复仇版的
      case "steal": hiss(c, t, 0.16, 0.5, 700, 5200, 1.1, 0.7); hiss(c, t + 0.2, 0.05, 0.5, 2400, 1500, 1.4, 0.1); tone(c, 466, t + 0.18, 0.12, 0.12, "triangle", 392); tone(c, 311, t + 0.3, 0.26, 0.12, "triangle", 262); break;
      case "swap": hiss(c, t, 0.24, 0.36, 900, 4200, 1.1, 0.5); hiss(c, t + 0.14, 0.24, 0.36, 4200, 900, 1.1, 0.5); tone(c, 440, t, 0.2, 0.1, "triangle", 660); tone(c, 660, t + 0.18, 0.24, 0.1, "triangle", 440); break;
      case "toss": hiss(c, t, 0.3, 0.42, 3600, 500, 0.9, 0.2); tone(c, 220, t + 0.3, 0.16, 0.26, "sine", 90); hiss(c, t + 0.3, 0.06, 0.5, 700, 300, 1.2, 0.1); break;
      case "wipe": tone(c, 740, t, 0.5, 0.12, "sawtooth", 92, 1600); for (let i = 0; i < 6; i++) hiss(c, t + 0.06 + i * 0.05, 0.09, 0.36, 3200 - i * 380, 700, 1.2, 0.2); tone(c, 98, t + 0.42, 0.5, 0.42, "sine", 49); break;
      case "minus": hiss(c, t, 0.04, 0.6, 1100, 500, 1.4, 0.1); tone(c, 277, t, 0.16, 0.18, "square", 262, 900); tone(c, 208, t + 0.13, 0.34, 0.2, "square", 185, 800); break;
      case "zero": for (const [i, f] of [330, 311, 294].entries()) tone(c, f, t + i * 0.13, i === 2 ? 0.55 : 0.16, 0.13, "triangle", i === 2 ? 233 : undefined); break;
      case "lucky": for (const [i, f] of [659, 831, 988, 1319, 1661].entries()) tone(c, f, t + i * 0.06, 0.3, 0.09); break;
      case "laugh": for (let i = 0; i < 4; i++) tone(c, 294 - i * 22, t + i * 0.13, 0.12, 0.16, "sawtooth", 220 - i * 20, 900); break;
      case "win": for (const [i, f] of [523, 659, 784, 1047].entries()) { tone(c, f, t + i * 0.11, i === 3 ? 0.7 : 0.2, 0.13); tone(c, f * 1.5, t + i * 0.11, 0.2, 0.04, "sine"); } break;
      case "lose": for (const [i, f] of [392, 349, 294].entries()) tone(c, f, t + i * 0.18, 0.34, 0.1); break;
      case "tick": tone(c, 1175, t, 0.3, 0.09, "sine"); tone(c, 1568, t + 0.09, 0.4, 0.07, "sine"); break;
    }
  } catch { /* 没有声卡或被浏览器拦下时不出声 */ }
}
