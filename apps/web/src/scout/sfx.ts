/**
 * 马戏星探音效：Web Audio 现场合成（纸牌擦过、落桌、小铃），不用外部素材。
 * 总音量压低，跟随本游戏的「音效」开关；浏览器不支持时静默。
 */
export type ScoutSound = "pick" | "unpick" | "deny" | "show" | "scout" | "collect" | "ticket" | "turn" | "round" | "final";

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
      case "show": // 演出：牌拍上台
        paper(c, t, 0.06, 0.5, 1500, 2.4);
        tone(c, 260, t, 0.08, 0.1, "triangle", 190);
        tone(c, 523, t + 0.07, 0.09, 0.035, "sine");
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
