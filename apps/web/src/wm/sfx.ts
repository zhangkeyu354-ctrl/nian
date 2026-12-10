/**
 * 文字麻将专属音效：全部用 Web Audio 现场合成，不用任何外部素材。
 * 音量刻意压低（总增益 0.35），短促、不刺耳；跟随全站音效开关。
 */
import { soundOn } from "../drawing/feel.ts";

export type WMSound = "stamp" | "ok" | "no" | "grab" | "flat" | "plop" | "draw" | "pick";

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain();
    out.gain.value = 0.35;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** 一个音：频率可滑动，带快起慢收的包络 */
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

/** 一小段过滤过的噪声：木头敲击、纸张摩擦 */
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

export function wmSound(kind: WMSound) {
  if (!soundOn()) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "plop": // 牌落桌：短促木头声
        noise(c, t, 0.05, 0.5, 1800, 2.5);
        tone(c, 320, t, 0.07, 0.18, "triangle", 210);
        break;
      case "draw": // 摸牌：轻轻一擦
        noise(c, t, 0.09, 0.25, 3200, 0.8, "highpass");
        break;
      case "pick": // 选牌：小小一声「嘀」
        tone(c, 880, t, 0.05, 0.08, "sine", 1040);
        break;
      case "grab": // 抢牌：「咻」一下往上滑，再落一声
        noise(c, t, 0.14, 0.22, 2400, 1.2);
        tone(c, 300, t, 0.16, 0.12, "sine", 900);
        noise(c, t + 0.16, 0.05, 0.45, 1800, 2.5);
        break;
      case "stamp": // 盖章「咚」：低音一沉 + 纸面一拍
        tone(c, 150, t, 0.32, 0.55, "sine", 55);
        noise(c, t, 0.08, 0.6, 900, 0.9, "lowpass");
        tone(c, 420, t + 0.01, 0.06, 0.08, "triangle", 300);
        break;
      case "ok": // 准了：章落下后两声上扬的「叮叮」
        tone(c, 150, t, 0.22, 0.4, "sine", 70);
        tone(c, 660, t + 0.14, 0.16, 0.12, "triangle");
        tone(c, 990, t + 0.26, 0.26, 0.12, "triangle");
        break;
      case "no": // 驳回：章落下 + 「嘟嘟—」往下掉，像综艺里的错误音
        tone(c, 150, t, 0.22, 0.4, "sine", 70);
        tone(c, 330, t + 0.14, 0.14, 0.07, "square", 320);
        tone(c, 250, t + 0.32, 0.36, 0.07, "square", 180);
        break;
      case "flat": // 流局：三个下行的音，有点泄气
        tone(c, 392, t, 0.22, 0.1, "triangle");
        tone(c, 370, t + 0.24, 0.22, 0.1, "triangle");
        tone(c, 349, t + 0.48, 0.6, 0.1, "triangle", 300);
        break;
    }
  } catch {
    /* 没有声卡或被浏览器拦下时不出声，不影响游戏 */
  }
}
