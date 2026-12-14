/**
 * 璀璨宝石音效：全部用 Web Audio 现场合成（不加载素材，省流量）。音量压低，跟随全站音效开关。
 */
import { soundOn } from "../drawing/feel.ts";

export type GMSound = "gem" | "gems" | "gold" | "pick" | "unpick" | "card" | "deal" | "buy" | "noble" | "turn" | "deny" | "win" | "lose" | "tick";

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain();
    out.gain.value = 0.28;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
function tone(c: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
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
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(out!);
  src.start(at);
}
/** 一声宝石碰撞：几个不成谐波的高频泛音，短促清脆 */
function clink(c: AudioContext, at: number, pitch = 1, vol = 0.08) {
  for (const [f, v, d] of [[2093, 1, 0.22], [3136, 0.6, 0.16], [4699, 0.35, 0.1], [5587, 0.2, 0.07]] as const) tone(c, f * pitch, at, d, vol * v, "sine");
  noise(c, at, 0.02, 0.12, 6000, 3);
}

export function gmSound(kind: GMSound, n = 1) {
  if (!soundOn()) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "gem": clink(c, t, 1); break;
      case "gems": for (let i = 0; i < n; i++) clink(c, t + i * 0.075, 1 + ((i * 7) % 5) * 0.04, 0.07); break;
      case "gold": // 金币：低一点、带一点金属拖尾
        tone(c, 1318, t, 0.35, 0.08, "triangle");
        tone(c, 1976, t + 0.01, 0.28, 0.05, "sine");
        noise(c, t, 0.03, 0.15, 4000, 2);
        break;
      case "pick": tone(c, 1760, t, 0.06, 0.05, "sine", 2200); break;
      case "unpick": tone(c, 1500, t, 0.06, 0.04, "sine", 1100); break;
      case "card": // 卡牌滑过桌面
        noise(c, t, 0.14, 0.25, 2800, 0.7, "highpass");
        break;
      case "deal": // 翻出新牌
        noise(c, t, 0.05, 0.3, 2200, 2);
        tone(c, 660, t, 0.06, 0.04, "triangle", 880);
        break;
      case "buy": // 买下：落桌 + 一记清亮的和弦
        noise(c, t, 0.05, 0.4, 1500, 2.5);
        tone(c, 280, t, 0.08, 0.1, "triangle", 200);
        tone(c, 784, t + 0.05, 0.25, 0.06, "triangle");
        tone(c, 1175, t + 0.1, 0.3, 0.05, "triangle");
        break;
      case "noble": // 贵族来访：小号角
        tone(c, 523, t, 0.18, 0.09, "sawtooth");
        tone(c, 659, t + 0.15, 0.18, 0.09, "sawtooth");
        tone(c, 784, t + 0.3, 0.4, 0.1, "sawtooth");
        tone(c, 1047, t + 0.3, 0.4, 0.05, "triangle");
        break;
      case "turn": tone(c, 880, t, 0.25, 0.06, "sine"); tone(c, 1320, t + 0.1, 0.3, 0.04, "sine"); break;
      case "deny": tone(c, 220, t, 0.12, 0.07, "square", 180); break;
      case "win": for (const [i, f] of [523, 659, 784, 1047].entries()) tone(c, f, t + i * 0.13, 0.35, 0.09, "triangle"); break;
      case "lose": tone(c, 392, t, 0.3, 0.07, "triangle", 330); tone(c, 294, t + 0.25, 0.45, 0.07, "triangle", 262); break;
      case "tick": tone(c, 1200, t, 0.03, 0.03, "sine"); break;
    }
  } catch {
    /* 没有声卡或被浏览器拦下时不出声 */
  }
}
