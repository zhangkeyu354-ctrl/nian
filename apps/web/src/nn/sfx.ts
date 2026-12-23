/** 忍者之夜的声音，全部现场合成：太鼓、拨弦、纸牌、刀光、铃。音量偏小，跟全站声音开关走。只有击杀会震动。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";

let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!A) return null;
    try { ctx = new A() as AudioContext; } catch { return null; }
    out = ctx.createGain(); out.gain.value = 0.42; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}
function tone(at: number, f: number, gain: number, decay: number, type: OscillatorType = "sine", to = f) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(out!); o.start(at); o.stop(at + decay + 0.03);
}
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1.2, attack = 0.02) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
const drum = (at: number, g = 0.5, f = 92) => { tone(at, f, g, 0.5, "sine", f * 0.45); air(at, g * 0.25, 0.07, 700, 240, 0.8, 0.002); };
const pluck = (at: number, f: number, g = 0.12) => { tone(at, f, g, 0.9, "triangle"); tone(at, f * 2.01, g * 0.4, 0.45); tone(at, f * 3.02, g * 0.18, 0.22); };

export type Cue = "tap" | "lift" | "fly" | "land" | "flip" | "stage" | "night" | "beam" | "aim" | "draw" | "slash" | "fall" | "mirror" | "star" | "coin" | "bad" | "win" | "lose" | "turn" | "clash";
export function cue(name: Cue, delay = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + delay;
    switch (name) {
      case "tap": air(t, 0.1, 0.05, 2600, 1500, 1, 0.002); break;
      case "lift": air(t, 0.09, 0.12, 900, 2600); break;
      case "fly": air(t, 0.13, 0.26, 600, 2400, 1.1, 0.08); break;
      case "land": air(t, 0.24, 0.06, 1500, 500, 0.8, 0.002); tone(t, 130, 0.2, 0.12, "sine", 70); break;
      case "flip": air(t, 0.14, 0.09, 3200, 1400, 1, 0.004); pluck(t + 0.05, 587, 0.06); break;
      case "stage": drum(t); drum(t + 0.2, 0.32, 76); pluck(t + 0.12, 294, 0.09); pluck(t + 0.3, 440, 0.07); break;
      case "night": drum(t, 0.5, 70); [440, 415, 330, 294].forEach((f, i) => pluck(t + 0.2 + i * 0.2, f, 0.08)); break;
      case "beam": tone(t, 880, 0.035, 0.7); tone(t + 0.08, 1319, 0.025, 0.6); air(t, 0.04, 0.5, 1200, 3600); break;
      case "aim": tone(t, 62, 0.4, 0.2, "sine", 46); tone(t + 0.2, 58, 0.32, 0.22, "sine", 42); tone(t + 0.62, 62, 0.4, 0.2, "sine", 46); break;
      case "draw": air(t, 0.16, 0.32, 3000, 8200, 5, 0.1); tone(t + 0.06, 3100, 0.03, 0.5, "triangle", 3500); break;
      case "slash": air(t, 0.5, 0.2, 7600, 900, 1.4, 0.004); tone(t, 2300, 0.05, 0.3, "sawtooth", 1500); tone(t + 0.02, 118, 0.5, 0.35, "sine", 44); break;
      case "fall": air(t, 0.2, 0.35, 900, 180, 0.9, 0.03); drum(t + 0.18, 0.4, 60); break;
      case "mirror": [1175, 1760, 2637].forEach((f, i) => tone(t + i * 0.03, f, 0.07, 1.1)); air(t, 0.12, 0.3, 2000, 7000, 3); break;
      case "star": air(t, 0.1, 0.4, 3400, 5200, 8, 0.05); break;
      case "coin": tone(t, 1568, 0.08, 0.5); tone(t + 0.07, 2349, 0.06, 0.7); break;
      case "bad": tone(t, 196, 0.12, 0.25, "triangle", 150); break;
      case "clash": air(t, 0.3, 0.12, 5200, 2600, 3, 0.002); tone(t, 1900, 0.05, 0.45, "triangle"); tone(t, 2870, 0.03, 0.35, "triangle"); drum(t, 0.35, 84); break;
      case "turn": pluck(t, 440, 0.1); pluck(t + 0.13, 587, 0.1); break;
      case "win": drum(t, 0.4); [294, 440, 587, 659, 880].forEach((f, i) => pluck(t + i * 0.12, f, 0.12)); break;
      case "lose": [440, 392, 311, 294].forEach((f, i) => pluck(t + i * 0.2, f, 0.09)); drum(t + 0.7, 0.3, 60); break;
    }
  } catch {}
}
export function thump(pattern: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(pattern); } catch {}
}
