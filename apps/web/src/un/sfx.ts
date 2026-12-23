/**
 * UNO 音效：优先用 Codex 整理的 CC0 素材 /assets/un/sfx/<名字>.mp3；文件还没到位时用 Web Audio 现场合成。
 * 音量压低（用户嫌以前的声音偏大），跟随全站音效开关；不做任何震动。
 */
import { soundOn } from "../drawing/feel.ts";

export type UNSound = "play" | "draw" | "drawMany" | "reverse" | "skip" | "wild" | "uno" | "caught" | "penalty" | "win" | "turn" | "shuffle";
const FILE: Record<UNSound, string> = {
  play: "play", draw: "draw", drawMany: "draw-many", reverse: "reverse", skip: "skip", wild: "wild",
  uno: "uno", caught: "caught", penalty: "penalty-big", win: "win", turn: "turn", shuffle: "shuffle",
};
const VOLUME = 0.35;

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
function tone(c: AudioContext, f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at); o.stop(at + dur + 0.02);
}
function swish(c: AudioContext, at: number, dur: number, vol: number, freq: number) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 0.9; g.gain.value = vol;
  src.connect(f).connect(g).connect(out!);
  src.start(at);
}
function synth(s: UNSound) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005;
  switch (s) {
    case "play": swish(c, t, 0.09, 0.5, 2200); tone(c, 180, t + 0.05, 0.06, 0.12, "triangle"); break;
    case "draw": swish(c, t, 0.12, 0.35, 1600); break;
    case "drawMany": for (let i = 0; i < 4; i++) swish(c, t + i * 0.07, 0.08, 0.32, 1500 + i * 150); break;
    case "shuffle": for (let i = 0; i < 7; i++) swish(c, t + i * 0.045, 0.05, 0.25, 2600); break;
    case "reverse": tone(c, 520, t, 0.12, 0.12, "triangle", 780); tone(c, 780, t + 0.1, 0.12, 0.1, "triangle", 520); break;
    case "skip": tone(c, 440, t, 0.08, 0.12, "square", 330); break;
    case "wild": [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.05, 0.14, 0.09, "triangle")); break;
    case "uno": tone(c, 660, t, 0.1, 0.16, "square"); tone(c, 990, t + 0.09, 0.18, 0.14, "square"); break;
    // 锤子：抡下来的风声 + 一记闷响 + 叮
    case "caught": swish(c, t, 0.22, 0.3, 900); tone(c, 140, t + 0.3, 0.22, 0.28, "sine", 55); swish(c, t + 0.3, 0.08, 0.45, 300); tone(c, 1320, t + 0.36, 0.18, 0.07, "triangle"); break;
    case "penalty": tone(c, 120, t, 0.28, 0.22, "sine", 60); swish(c, t, 0.2, 0.3, 400); break;
    case "win": [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, f, t + i * 0.09, 0.3, 0.1, "triangle")); break;
    case "turn": tone(c, 880, t, 0.09, 0.06, "sine"); break;
  }
}
const files = new Map<UNSound, HTMLAudioElement | null>();
export function unSound(s: UNSound) {
  if (!soundOn()) return;
  let a = files.get(s);
  if (a === undefined) {
    try {
      a = new Audio(`/assets/un/sfx/${FILE[s]}.mp3`);
      a.volume = VOLUME;
      a.addEventListener("error", () => files.set(s, null), { once: true });
    } catch { a = null; }
    files.set(s, a);
  }
  if (!a || a.error) return synth(s);
  try {
    const p = a.cloneNode(true) as HTMLAudioElement;
    p.volume = VOLUME;
    void p.play().catch(() => synth(s));
  } catch { synth(s); }
}

/** 随局面变化的音：stack 罚牌越叠越高；finish 名次越前越亮；whoosh 翻转 */
export function unPitch(kind: "stack" | "finish" | "whoosh", level: number) {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005, up = (n: number) => 2 ** (n / 12);
  if (kind === "stack") {
    swish(c, t, 0.12, 0.5, 700 + level * 120);
    tone(c, 95, t, 0.3, 0.34, "sine", 48);
    tone(c, 220 * up(level), t + 0.04, 0.2, 0.12, "sawtooth", 330 * up(level));
    if (level >= 8) tone(c, 330 * up(level), t + 0.14, 0.26, 0.09, "square", 440 * up(level));
  } else if (kind === "finish") {
    [0, 4, 7, 12, 16].forEach((n, i) => tone(c, 392 * up(level + n), t + i * 0.08, 0.36, 0.11, "triangle"));
    [0, 7, 12].forEach((n) => tone(c, 392 * up(level + n), t + 0.44, 0.7, 0.07, "sine"));
  } else {
    swish(c, t, 0.5, 0.45, 500);
    tone(c, 520, t, 0.5, 0.12, "sine", 90);
    tone(c, 110, t + 0.32, 0.5, 0.2, "triangle", 165);
  }
}
