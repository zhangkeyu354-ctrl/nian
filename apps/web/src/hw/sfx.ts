/** 画物语的声音，全部现场合成：翻纸、剪纸落桌、八音盒。跟全站声音开关走；只有自己的操作才震动。 */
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
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1.1, attack = 0.01) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
/** 八音盒：基音加两道很快消失的泛音 */
const box = (t: number, f: number, g = 0.1, d = 1.3) => { tone(t, f, g, d); tone(t, f * 3.01, g * 0.28, d * 0.3); tone(t, f * 5.4, g * 0.1, 0.09); };
const hz = (n: number) => 523.25 * 2 ** (n / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

export type HwCue = "pick" | "drop" | "back" | "whoosh" | "commit" | "shuffle" | "flip" | "token" | "hush" | "owner" | "fooled" | "story" | "riddle" | "score" | "turn" | "tick" | "podium" | "win";
export function cue(name: HwCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "pick": air(t, 0.13, 0.09, 1800, 4200, 0.9, 0.004); tone(t, 660, 0.03, 0.12, "triangle"); break;
      case "drop": air(t, 0.18, 0.07, 1500, 700, 0.8, 0.002); tone(t, 170, 0.14, 0.11, "sine", 90); break;
      case "back": air(t, 0.1, 0.1, 2600, 1200); break;
      case "whoosh": air(t, 0.14, 0.26, 600, 2600, 1, 0.09); break;
      case "commit": air(t, 0.15, 0.3, 700, 3000, 1, 0.1); box(t + 0.12, hz(7), 0.06, 0.8); box(t + 0.22, hz(12), 0.06, 1); break;
      case "shuffle": for (let i = 0; i < 9; i++) air(t + i * 0.075, 0.11, 0.06, 1500 + (i % 3) * 500, 3400, 1, 0.004); break;
      case "flip": air(t, 0.13, 0.07, 3200, 1500, 1, 0.003); box(t + 0.02, hz(SCALE[step % SCALE.length]), 0.055, 0.7); break;
      case "token": tone(t, 210, 0.12, 0.09, "sine", 130); box(t, hz(12 + SCALE[step % SCALE.length]), 0.045, 0.4); break;
      case "hush": tone(t, 98, 0.2, 1.6, "sine", 82); tone(t, 147, 0.07, 1.4); air(t, 0.05, 1.1, 260, 900, 1.4, 0.4); break;
      case "owner": air(t, 0.1, 0.06, 2400, 1400, 1, 0.003); tone(t, 392, 0.05, 0.16, "triangle"); break;
      case "fooled": box(t, hz(3), 0.08, 0.5); box(t + 0.09, hz(1), 0.08, 0.6); break;
      case "story": air(t, 0.12, 0.9, 500, 5200, 0.9, 0.35); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => box(t + 0.05 + i * 0.075, hz(n), 0.1, 1.9)); tone(t + 0.05, 130.8, 0.16, 1.8); break;
      case "riddle": [12, 10, 7, 3, 1].forEach((n, i) => box(t + i * 0.13, hz(n), 0.09, 1.1)); break;
      case "score": box(t, hz(SCALE[Math.min(step, 9)] + 12), 0.07, 0.5); break;
      case "turn": air(t, 0.15, 0.36, 900, 2800, 0.8, 0.14); box(t + 0.2, hz(0), 0.07, 1.1); box(t + 0.34, hz(7), 0.06, 1.2); break;
      case "tick": tone(t, 1150, 0.035, 0.05, "triangle"); break;
      case "podium": tone(t, 110, 0.22, 0.25, "sine", 70); air(t, 0.12, 0.08, 900, 400, 0.8, 0.002); box(t + 0.03, hz([0, 4, 7][step] ?? 0), 0.09, 1); break;
      case "win": [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => box(t + i * 0.12, hz(n), 0.1, 1.8)); break;
    }
  } catch {}
}
export function buzz(p: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {}
}
