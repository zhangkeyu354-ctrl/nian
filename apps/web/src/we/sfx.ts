/** 音效全部现场合成，音量压低，跟随全站声音开关。 */
import { soundOn } from "../drawing/feel.ts";
type Cue = "night" | "dawn" | "yes" | "no" | "maybe" | "close" | "correct" | "far" | "ask" | "pick" | "vote" | "tick" | "howl" | "flip" | "village" | "wolves" | "knock" | "bite" | "claw" | "miss" | "jester" | "pop" | "dusk" | "tap" | "on" | "off" | "deny" | "stamp";
let ctx: AudioContext | null = null, out: GainNode | null = null;
function ready() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A(); out = ctx.createGain(); out.gain.value = 0.28; out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
}
function tone(f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!); o.start(at); o.stop(at + dur + 0.02);
}
function hiss(at: number, dur: number, vol: number, freq: number, to?: number) {
  const c = ctx!, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = "bandpass"; f.frequency.setValueAtTime(freq, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur); g.gain.value = vol;
  s.connect(f).connect(g).connect(out!); s.start(at);
}
export function cue(name: Cue) {
  if (!soundOn() || !ready()) return;
  const t = ctx!.currentTime + 0.01, wood = (f: number, at = t) => { tone(f, at, 0.09, 0.3, "triangle", f * 0.7); hiss(at, 0.03, 0.25, f * 4); };
  switch (name) {
    case "yes": wood(520); wood(780, t + 0.08); break;
    case "no": wood(300); wood(220, t + 0.09); break;
    case "maybe": wood(420); wood(420, t + 0.11); break;
    case "close": [660, 830, 990].forEach((f, i) => tone(f, t + i * 0.07, 0.2, 0.13, "triangle")); break;
    case "far": tone(330, t, 0.4, 0.16, "triangle", 150); break;
    case "correct": [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.5, 0.15, "triangle")); break;
    case "ask": hiss(t, 0.09, 0.22, 1700, 3000); break;
    case "pick": wood(600); break;
    case "tap": tone(430, t, 0.05, 0.09, "triangle", 300); break;
    case "on": wood(480); tone(720, t + 0.05, 0.1, 0.12, "triangle", 760); break;
    case "off": wood(420); tone(330, t + 0.05, 0.1, 0.1, "triangle", 280); break;
    case "deny": tone(190, t, 0.09, 0.2, "triangle", 160); tone(160, t + 0.1, 0.12, 0.2, "triangle", 130); break;
    case "stamp": tone(110, t, 0.16, 0.5, "triangle", 60); hiss(t, 0.05, 0.5, 900, 300); break;
    case "knock": wood(170); wood(170, t + 0.16); break;
    case "vote": wood(140); hiss(t, 0.09, 0.4, 400); break;
    case "tick": tone(1250, t, 0.04, 0.09, "square"); break;
    case "flip": hiss(t, 0.2, 0.3, 900, 2800); wood(260, t + 0.16); break;
    case "night": tone(196, t, 1.5, 0.13, "sine", 147); tone(294, t + 0.12, 1.3, 0.07, "sine", 220); break;
    case "dawn": [392, 494, 587, 784].forEach((f, i) => tone(f, t + i * 0.13, 0.6, 0.1, "triangle")); break;
    case "howl": tone(233, t, 0.45, 0.14, "sawtooth", 440); tone(440, t + 0.42, 0.9, 0.13, "triangle", 415); tone(415, t + 1.25, 0.6, 0.1, "triangle", 262); break;
    case "dusk": tone(330, t, 0.7, 0.12, "triangle", 247); tone(247, t + 0.35, 1, 0.12, "triangle", 165); break;
    case "bite": tone(95, t, 0.32, 0.6, "triangle", 42); hiss(t, 0.07, 0.7, 2600, 700); wood(190, t + 0.05); break;
    case "claw": [0, 0.07, 0.14].forEach((d) => hiss(t + d, 0.16, 0.5, 4200, 900)); tone(120, t + 0.1, 0.25, 0.3, "triangle", 60); break;
    case "miss": tone(392, t, 0.16, 0.14, "triangle", 330); tone(294, t + 0.17, 0.35, 0.14, "triangle", 196); break;
    case "pop": tone(520, t, 0.07, 0.12, "sine", 860); break;
    case "jester": [659, 523, 659, 784, 622, 932].forEach((f, i) => tone(f, t + i * 0.11, 0.16, 0.13, "square")); break;
    case "village": [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.1, 0.55, 0.13, "triangle")); break;
    case "wolves": [220, 208, 165].forEach((f, i) => tone(f, t + i * 0.24, 0.8, 0.17, "triangle")); break;
  }
}
