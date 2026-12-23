/** 秒懂的音效：WebAudio 现场合成，不下载音频文件（省流量）。音量小、可静音。 */
export type Sfx = "tap" | "pick" | "go" | "token" | "die" | "roll" | "blank" | "flip" | "right" | "wrong" | "point" | "win" | "tick" | "slam" | "wipe" | "sketch";
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
const KEY = "dd:sound";
export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};
export const setSound = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
function tone(hz: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.12, slide?: number) {
  const c = ctx!,
    o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(hz, at);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at);
  o.stop(at + dur + 0.02);
}
function noise(at: number, dur: number, vol = 0.1, hp = 1800) {
  const c = ctx!,
    b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = c.createGain();
  s.buffer = b;
  f.type = "highpass";
  f.frequency.value = hp;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(out!);
  s.start(at);
}
const buzz: Partial<Record<Sfx, number | number[]>> = { token: 25, die: 25, slam: [40, 40, 60], right: [20, 40, 30], wrong: 70, win: [30, 60, 30, 60, 80] };
export function sfx(kind: Sfx, opts: { vibrate?: boolean } = {}) {
  if (opts.vibrate !== false && buzz[kind])
    try {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz[kind]!);
    } catch {}
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  switch (kind) {
    case "tap":
      tone(880, t, 0.05, "triangle", 0.05);
      break;
    case "pick":
      tone(520, t, 0.08, "triangle", 0.09);
      tone(780, t + 0.06, 0.1, "triangle", 0.08);
      break;
    case "go":
      noise(t, 0.18, 0.06, 3000);
      tone(660, t, 0.1, "sine", 0.1);
      tone(990, t + 0.09, 0.16, "sine", 0.1);
      break;
    case "token":
      tone(1320, t, 0.25, "sine", 0.1);
      tone(1980, t + 0.03, 0.3, "sine", 0.05);
      break;
    case "die":
      noise(t, 0.08, 0.08, 1200);
      tone(420, t, 0.08, "square", 0.03);
      break;
    case "roll":
      for (let i = 0; i < 4; i++) noise(t + i * 0.055, 0.05, 0.07, 900 + i * 300);
      break;
    case "blank":
      tone(300, t, 0.07, "triangle", 0.06);
      break;
    case "flip":
      noise(t, 0.12, 0.07, 2600);
      tone(600, t + 0.02, 0.08, "triangle", 0.04, 900);
      break;
    case "right":
      [523, 659, 784, 1047].forEach((h, i) => tone(h, t + i * 0.07, 0.18, "triangle", 0.08));
      break;
    case "wrong":
      tone(220, t, 0.22, "sawtooth", 0.04, 160);
      break;
    case "point":
      tone(1046, t, 0.09, "sine", 0.08);
      tone(1568, t + 0.07, 0.14, "sine", 0.07);
      break;
    case "tick":
      tone(1250, t, 0.035, "square", 0.025);
      break;
    case "slam": // 停！：一记闷响压着哨声
      tone(150, t, 0.34, "sine", 0.3, 46);
      noise(t, 0.16, 0.16, 500);
      tone(1760, t + 0.05, 0.16, "square", 0.045);
      tone(1980, t + 0.22, 0.32, "square", 0.045);
      break;
    case "wipe": // 板擦来回三下
      for (let i = 0; i < 3; i++) noise(t + i * 0.2, 0.17, 0.075, 1500 + (i % 2) * 900);
      break;
    case "sketch": // 马克笔在板上打叉、画圈
      noise(t, 0.13, 0.07, 3600);
      tone(1500, t, 0.1, "sawtooth", 0.012, 2300);
      noise(t + 0.2, 0.15, 0.08, 3300);
      tone(1700, t + 0.2, 0.12, "sawtooth", 0.012, 2600);
      break;
    case "win":
      [523, 659, 784, 1047, 1319].forEach((h, i) => tone(h, t + i * 0.1, 0.3, "triangle", 0.08));
      break;
  }
}
