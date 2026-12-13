/**
 * 卡波音效：全部用 Web Audio 现场合成，不用外部素材。音量压低（总增益 0.3），跟随全站音效开关。
 */
import { soundOn } from "../drawing/feel.ts";

export type CBSound = "draw" | "flip" | "place" | "swap" | "call" | "snap" | "miss" | "win" | "tick";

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
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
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

export function cbSound(kind: CBSound) {
  if (!soundOn()) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "draw": // 摸牌：纸牌一擦
        noise(c, t, 0.1, 0.28, 3000, 0.8, "highpass");
        break;
      case "flip": // 翻牌：轻轻一弹
        noise(c, t, 0.04, 0.35, 2400, 2);
        tone(c, 620, t, 0.05, 0.06, "triangle", 780);
        break;
      case "place": // 牌落桌
        noise(c, t, 0.05, 0.45, 1600, 2.5);
        tone(c, 300, t, 0.07, 0.12, "triangle", 200);
        break;
      case "swap": // 交换：两下来回
        noise(c, t, 0.08, 0.25, 2600, 1.2);
        noise(c, t + 0.12, 0.08, 0.25, 2000, 1.2);
        tone(c, 440, t, 0.1, 0.05, "sine", 660);
        tone(c, 660, t + 0.12, 0.1, 0.05, "sine", 440);
        break;
      case "call": // 喊 Cabo：一记敲桌 + 上扬
        tone(c, 160, t, 0.28, 0.45, "sine", 70);
        noise(c, t, 0.07, 0.5, 900, 0.9, "lowpass");
        tone(c, 523, t + 0.12, 0.12, 0.1, "triangle");
        tone(c, 784, t + 0.22, 0.2, 0.1, "triangle");
        break;
      case "snap": // 拍对了
        noise(c, t, 0.05, 0.6, 1200, 1.5);
        tone(c, 880, t + 0.03, 0.12, 0.08, "triangle");
        break;
      case "miss": // 拍错 / 换失败
        tone(c, 300, t, 0.14, 0.06, "square", 290);
        tone(c, 220, t + 0.16, 0.26, 0.06, "square", 170);
        break;
      case "win":
        tone(c, 523, t, 0.16, 0.1, "triangle");
        tone(c, 659, t + 0.14, 0.16, 0.1, "triangle");
        tone(c, 784, t + 0.28, 0.32, 0.12, "triangle");
        break;
      case "tick":
        tone(c, 1000, t, 0.03, 0.04, "sine");
        break;
    }
  } catch {
    /* 没有声卡或被浏览器拦下时不出声 */
  }
}
