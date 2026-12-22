/**
 * 马戏星探音效：Web Audio 现场合成（纸牌擦过、落桌、小铃），不用外部素材。
 * 总音量压低，跟随本游戏的「音效」开关；浏览器不支持时静默。
 */
export type ScoutSound = "pick" | "unpick" | "deny" | "show" | "scout" | "collect" | "ticket" | "turn" | "round" | "final" | "deal" | "flip" | "place" | "big" | "cheer" | "drum";

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain();
    out.gain.value = 0.26;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
}

function tone(c: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at);
  o.stop(at + dur + 0.02);
}

function paper(c: AudioContext, at: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = "bandpass") {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(out!);
  src.start(at);
}

/** 小号：两支略微失谐的锯齿波过低通 */
function brass(c: AudioContext, freq: number, at: number, dur: number) {
  const f = c.createBiquadFilter(), g = c.createGain();
  f.type = "lowpass";
  f.frequency.setValueAtTime(700, at);
  f.frequency.linearRampToValueAtTime(2600, at + 0.05);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.09, at + 0.02);
  g.gain.setValueAtTime(0.09, at + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  f.connect(g).connect(out!);
  for (const d of [-4, 4]) {
    const o = c.createOscillator();
    o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = d;
    o.connect(f); o.start(at); o.stop(at + dur + 0.02);
  }
}

export function scoutSound(kind: ScoutSound, enabled: boolean) {
  if (!enabled) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + 0.005;
    switch (kind) {
      case "pick": // 抽起一张：轻轻一弹
        paper(c, t, 0.035, 0.25, 2600, 2);
        tone(c, 700, t, 0.045, 0.035, "triangle");
        break;
      case "unpick":
        paper(c, t, 0.03, 0.18, 1900, 2);
        break;
      case "deny": // 不成组：闷闷一下
        tone(c, 180, t, 0.11, 0.09, "triangle", 140);
        break;
      case "deal": // 发牌：一张张滑出
        paper(c, t, 0.05, 0.22, 2400 + Math.random() * 700, 1.4);
        break;
      case "flip": // 掉转：一阵翻动
        paper(c, t, 0.16, 0.24, 1700, 0.9);
        paper(c, t + 0.13, 0.05, 0.3, 2400, 2);
        break;
      case "place": // 挪插位：轻轻一格
        tone(c, 620, t, 0.03, 0.05, "triangle");
        paper(c, t, 0.02, 0.16, 3000, 2);
        break;
      case "show": // 演出：牌重重拍上木台
        paper(c, t, 0.05, 0.6, 1400, 1.8);
        tone(c, 170, t, 0.13, 0.26, "sine", 70);
        break;
      case "big": // 三张：小号两声
        brass(c, 523, t, 0.12);
        brass(c, 784, t + 0.12, 0.3);
        break;
      case "cheer": // 四张以上、夺冠：号角加满场掌声
        brass(c, 523, t, 0.1);
        brass(c, 659, t + 0.1, 0.1);
        brass(c, 1047, t + 0.2, 0.42);
        for (let i = 0; i < 70; i++) {
          const u = Math.random();
          paper(c, t + 0.15 + u * 1.5, 0.025, 0.16 * (1 - u * 0.8), 1100 + Math.random() * 1500, 1.2);
        }
        break;
      case "drum": // 揭晓前的小鼓滚奏，越来越响
        for (let i = 0; i < 34; i++) paper(c, t + i * 0.04, 0.05, 0.08 + i * 0.008, 900 + (i % 2) * 260, 0.8);
        paper(c, t + 1.42, 0.7, 0.4, 5200, 0.5, "highpass");
        tone(c, 110, t + 1.42, 0.3, 0.3, "sine", 55);
        break;
      case "scout": // 挖角：牌从台上滑走
        paper(c, t, 0.12, 0.26, 3000, 0.8, "highpass");
        tone(c, 392, t + 0.05, 0.08, 0.04, "sine", 523);
        break;
      case "collect": // 收牌：两下叠起
        paper(c, t, 0.05, 0.3, 1800, 2);
        paper(c, t + 0.08, 0.05, 0.26, 1500, 2);
        break;
      case "ticket": // 领券：小铃
        tone(c, 988, t, 0.12, 0.04, "sine");
        tone(c, 1319, t + 0.05, 0.12, 0.03, "sine");
        break;
      case "turn": // 轮到你：两声木铃
        tone(c, 587, t, 0.1, 0.05, "triangle");
        tone(c, 784, t + 0.09, 0.12, 0.045, "triangle");
        break;
      case "round": // 一幕落幕
        [523, 659, 784].forEach((f, i) => tone(c, f, t + i * 0.08, 0.16, 0.05, "triangle"));
        break;
      case "final": // 整局谢幕
        [392, 523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.09, i === 4 ? 0.36 : 0.16, 0.05, "triangle"));
        paper(c, t + 0.42, 0.18, 0.12, 4200, 0.7, "highpass");
        break;
    }
  } catch { /* 音效可选 */ }
}
