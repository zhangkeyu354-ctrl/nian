/**
 * 卡波音效：全部用 Web Audio 现场合成，不用外部素材。音量压低（总增益 0.3），跟随全站音效开关。
 */
import { soundOn } from "../drawing/feel.ts";

export type CBSound = "draw" | "flip" | "place" | "swap" | "call" | "snap" | "miss" | "win" | "tick" | "deal" | "pick" | "splash" | "wave" | "sun" | "power" | "count" | "lose";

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

function tone(c: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number, lowpass?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  if (lowpass) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lowpass; o.connect(f).connect(g).connect(out!); }
  else o.connect(g).connect(out!);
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

/** 频率滑动的噪声：抽牌、翻牌、海浪。peak 是音量最大的位置（0–1） */
function sweepNoise(c: AudioContext, at: number, dur: number, vol: number, f0: number, f1: number, q: number, peak = 0.35) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.Q.value = q;
  f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + dur * peak); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out!); src.start(at);
}

export function cbSound(kind: CBSound) {
  if (!soundOn()) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    const slide = (at: number, dur: number, vol: number, f0: number, f1: number, q = 0.9) => sweepNoise(c, at, dur, vol, f0, f1, q);
    switch (kind) {
      case "draw": // 摸牌：纸从牌堆上抽走
        slide(t, 0.16, 0.34, 1400, 4600);
        break;
      case "deal":
        slide(t, 0.09, 0.2, 2200, 4200);
        break;
      case "pick": // 选中一张：轻轻一扣
        noise(c, t, 0.025, 0.3, 3200, 2);
        tone(c, 740, t, 0.05, 0.05, "triangle", 880);
        break;
      case "flip": // 翻牌：刮一下再啪地贴平
        slide(t, 0.12, 0.2, 1800, 3800);
        noise(c, t + 0.13, 0.04, 0.42, 1900, 1.6);
        tone(c, 520, t + 0.13, 0.06, 0.06, "triangle", 640);
        break;
      case "place": // 牌落在沙上
        noise(c, t, 0.06, 0.5, 1100, 1.4);
        tone(c, 190, t, 0.09, 0.2, "sine", 120);
        break;
      case "splash": // 牌落进水潭
        noise(c, t, 0.05, 0.36, 1500, 1.6);
        for (const [d, f] of [[0.02, 420], [0.09, 640], [0.15, 880]] as const) tone(c, f, t + d, 0.07, 0.07, "sine", f * 1.7);
        break;
      case "swap": // 两张牌交错飞过
        slide(t, 0.3, 0.3, 900, 3600);
        slide(t + 0.2, 0.32, 0.3, 3600, 1000);
        break;
      case "power": // 技能亮起
        for (const [i, f] of [587, 880, 1175].entries()) tone(c, f, t + i * 0.06, 0.26, 0.07, "sine");
        break;
      case "call": // 喊 Cabo：灯塔雾号两声
        for (const [d, f, l] of [[0, 147, 0.42], [0.46, 110, 1.0]] as const) {
          tone(c, f, t + d, l, 0.3, "sawtooth", f * 0.985, 520);
          tone(c, f * 1.5, t + d, l, 0.12, "sawtooth", f * 1.48, 700);
          tone(c, f / 2, t + d, l, 0.34, "sine");
        }
        break;
      case "wave": // 大浪涌上来再退
        sweepNoise(c, t, 1.0, 0.7, 260, 1500, 0.5, 0.55);
        sweepNoise(c, t + 0.85, 1.1, 0.42, 1700, 320, 0.5, 0.1);
        break;
      case "sun": // 天亮
        for (const [i, f] of [392, 494, 587, 784].entries()) tone(c, f, t + i * 0.11, 0.9, 0.06, "triangle");
        break;
      case "count":
        tone(c, 880, t, 0.05, 0.05, "triangle", 990);
        break;
      case "snap": // 拍对了
        noise(c, t, 0.06, 0.8, 1000, 1.1);
        tone(c, 150, t, 0.12, 0.35, "sine", 80);
        tone(c, 880, t + 0.05, 0.12, 0.1, "triangle");
        tone(c, 1320, t + 0.12, 0.2, 0.08, "triangle");
        break;
      case "miss": // 拍错 / 换失败
        tone(c, 300, t, 0.14, 0.06, "square", 290);
        tone(c, 220, t + 0.16, 0.26, 0.06, "square", 170);
        break;
      case "win":
        for (const [i, f] of [523, 659, 784, 1047].entries()) { tone(c, f, t + i * 0.11, i === 3 ? 0.6 : 0.2, 0.12, "triangle"); tone(c, f * 2, t + i * 0.11, 0.18, 0.03, "sine"); }
        break;
      case "lose":
        for (const [i, f] of [392, 349, 294].entries()) tone(c, f, t + i * 0.18, 0.34, 0.1, "triangle");
        break;
      case "tick": // 轮到你：小铃
        tone(c, 1175, t, 0.32, 0.09, "sine");
        tone(c, 1568, t + 0.09, 0.4, 0.07, "sine");
        break;
    }
  } catch {
    /* 没有声卡或被浏览器拦下时不出声 */
  }
}
