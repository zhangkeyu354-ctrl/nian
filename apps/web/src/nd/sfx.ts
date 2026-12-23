/** 脑洞量表的声音，全部现场合成：玻璃、水泡、灯泡、纸片。跟全站声音开关走；只有自己的操作才震动。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";

let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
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
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1, attack = 0.005) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
/** 敲玻璃 */
const ting = (t: number, f: number, g = 0.09, d = 0.9) => { tone(t, f, g, d); tone(t, f * 2.76, g * 0.35, d * 0.45); tone(t, f * 5.4, g * 0.12, 0.08); };
/** 冒一个泡 */
const blip = (t: number, f: number, g = 0.12) => tone(t, f, g, 0.09, "sine", f * 1.8);
const hz = (n: number) => 392 * 2 ** (n / 12);
/** 1 到 10 对应的音，越大越高 */
const STEP = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export type NdCue = "pick" | "drop" | "swap" | "select" | "paper" | "submit" | "arrive" | "fill" | "lift" | "right" | "wrong" | "relight" | "hold" | "lock" | "dark" | "turn" | "tick" | "win" | "lose";
export function cue(name: NdCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "pick": air(t, 0.13, 0.08, 1800, 4000); break;
      case "drop": air(t, 0.16, 0.06, 1400, 700); tone(t, 180, 0.13, 0.1, "sine", 95); break;
      case "swap": air(t, 0.09, 0.05, 2600, 1700); break;
      case "select": blip(t, 520); break;
      case "paper": air(t, 0.12, 0.1, 2600, 1200); break;
      case "submit": air(t, 0.16, 0.28, 700, 3000, 1, 0.09); ting(t + 0.14, hz(12), 0.06); break;
      case "arrive": air(t, 0.1, 0.07, 1500, 800); tone(t, 210, 0.08, 0.08, "sine", 120); break;
      case "fill": blip(t, 260 + step * 55, 0.1); ting(t, hz(STEP[step - 1] ?? 0), 0.045, 0.3); break;
      case "lift": air(t, 0.14, 0.34, 500, 2200, 1, 0.12); break;
      case "right": ting(t, hz(STEP[Math.max(0, step - 1)]), 0.13, 1.2); ting(t + 0.09, hz(STEP[Math.max(0, step - 1)] + 7), 0.09, 1.3); break;
      case "wrong": air(t, 0.32, 0.16, 5200, 1500, 0.7, 0.002); for (let i = 0; i < 6; i++) tone(t + 0.04 + i * 0.045, 2300 + (i * 977) % 2100, 0.05, 0.14); tone(t + 0.05, 160, 0.2, 0.7, "triangle", 62); break;
      case "relight": air(t, 0.08, 0.1, 3000, 6000); [0, 7, 12, 16].forEach((n, i) => ting(t + 0.1 + i * 0.08, hz(n), 0.09, 1.2)); break;
      case "hold": blip(t, 300 + step * 70, 0.08); break;
      case "lock": tone(t, 140, 0.22, 0.16, "triangle", 80); air(t, 0.16, 0.05, 2600, 900); ting(t + 0.06, hz(0), 0.07); break;
      case "dark": tone(t, 92, 0.18, 1.3, "sine", 74); air(t, 0.1, 0.05, 2400, 900); break;
      case "turn": blip(t, 420); ting(t + 0.09, hz(7), 0.08, 1); break;
      case "tick": tone(t, 1150, 0.035, 0.05, "square"); break;
      case "win": STEP.forEach((n, i) => ting(t + i * 0.085, hz(n), 0.1, 1.5)); [12, 16, 19, 24].forEach((n) => ting(t + 1, hz(n), 0.08, 2.4)); break;
      case "lose": [7, 3, 0, -5].forEach((n, i) => tone(t + i * 0.2, hz(n) / 2, 0.13, 0.7, "triangle")); break;
    }
  } catch {}
}
export function buzz(p: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {}
}
