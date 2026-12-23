/** JinxO 的声音，全部现场合成：马克笔、卡通弹簧、飞碟的颤音、小号。跟全站声音开关走；只有自己的操作才震动。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";

let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain(); out.gain.value = 0.42; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}
function tone(at: number, f: number, gain: number, dur: number, type: OscillatorType = "sine", to = f, lp = 0) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  if (lp) { const q = ctx!.createBiquadFilter(); q.type = "lowpass"; q.frequency.value = lp; o.connect(q).connect(g); } else o.connect(g);
  g.connect(out!); o.start(at); o.stop(at + dur + 0.03);
}
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1.1, attack = 0.006) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
/** 小号：两支微失谐的锯齿波 */
const brass = (t: number, f: number, dur: number, g = 0.08) => { for (const k of [0.996, 1.004]) tone(t, f * k, g, dur, "sawtooth", f * k, 2200); };
/** 飞碟：带颤音往上走 */
function saucer(t: number, dur: number) {
  const o = ctx!.createOscillator(), l = ctx!.createOscillator(), d = ctx!.createGain(), g = ctx!.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(420, t + dur * 0.5); o.frequency.exponentialRampToValueAtTime(1150, t + dur);
  l.frequency.value = 11; d.gain.value = 34; l.connect(d).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.15); g.gain.setValueAtTime(0.13, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!); o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
}
const marker = (t: number) => { air(t, 0.2, 0.2, 1500, 3400, 3, 0.03); air(t + 0.16, 0.14, 0.13, 3300, 1700, 3, 0.03); };
const hz = (n: number) => 392 * 2 ** (n / 12);

export type JxCue = "pick" | "drop" | "back" | "no" | "next" | "submit" | "page" | "shout" | "claim" | "alien" | "bye" | "jinx" | "many" | "vote" | "tick" | "turn" | "round" | "line" | "podium" | "win";
export function cue(name: JxCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "pick": tone(t, 420, 0.13, 0.08, "triangle", 640); air(t, 0.08, 0.04, 2400, 1700); break;
      case "drop": tone(t, 210, 0.2, 0.11, "sine", 110); air(t, 0.12, 0.05, 1200, 600); break;
      case "back": tone(t, 520, 0.09, 0.1, "triangle", 330); break;
      case "no": tone(t, 180, 0.12, 0.12, "square", 140, 800); break;
      case "next": tone(t, hz(7), 0.09, 0.09, "triangle"); break;
      case "submit": marker(t); tone(t + 0.22, hz(5), 0.12, 0.14, "triangle"); tone(t + 0.3, hz(12), 0.12, 0.24, "triangle"); break;
      case "page": air(t, 0.2, 0.2, 900, 3600, 0.8, 0.07); break;
      case "shout": tone(t, 300, 0.16, 0.13, "square", 520, 1600); tone(t + 0.11, 520, 0.18, 0.24, "square", 390, 1800); break;
      case "claim": tone(t, hz(4), 0.12, 0.12, "triangle"); tone(t + 0.08, hz(9), 0.12, 0.18, "triangle"); break;
      case "alien": saucer(t, 1.25); break;
      case "bye": tone(t, 1300, 0.12, 0.22, "sine", 300); tone(t + 0.16, 190, 0.14, 0.2, "triangle", 120); break;
      case "jinx":
        air(t, 0.6, 0.12, 900, 260, 0.7, 0.002); tone(t, 130, 0.4, 0.3, "sine", 48);
        [0, 4, 7, 12].forEach((n) => brass(t + 0.05, hz(n), 0.18, 0.045)); [5, 9, 12, 17].forEach((n) => brass(t + 0.24, hz(n), 0.6, 0.045));
        [24, 28, 31, 36].forEach((n, i) => tone(t + 0.3 + i * 0.06, hz(n), 0.05, 0.4)); break;
      case "many": marker(t); [0, 4, 7].forEach((n, i) => tone(t + 0.12 + i * 0.07, hz(n), 0.12, 0.3, "triangle")); break;
      case "vote": tone(t, hz(-5), 0.16, 0.09, "square", hz(-7), 900); air(t, 0.14, 0.05, 700, 400); break;
      case "tick": tone(t, 1150, 0.04, 0.05, "triangle"); break;
      case "turn": brass(t, hz(0), 0.1, 0.05); brass(t + 0.11, hz(7), 0.24, 0.055); break;
      case "round": air(t, 0.2, 0.5, 400, 3200, 0.8, 0.25); [0, 5, 9, 12].forEach((n, i) => brass(t + 0.12 + i * 0.09, hz(n), i === 3 ? 0.42 : 0.11, 0.045)); break;
      case "line": tone(t, hz([0, 4, 7, 9, 12, 16][Math.min(step, 5)]), 0.14, 0.24, "triangle"); marker(t); break;
      case "podium": tone(t, 110, 0.3, 0.24, "sine", 62); brass(t + 0.02, hz([-12, -5, 0][step] ?? 0), 0.3, 0.05); break;
      case "win": [0, 0, 5, 9, 5, 9, 12].forEach((n, i) => brass(t + [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72][i], hz(n), i === 6 ? 0.9 : 0.12, 0.055)); [24, 28, 31, 36, 31, 36].forEach((n, i) => tone(t + 0.8 + i * 0.09, hz(n), 0.05, 0.4)); break;
    }
  } catch {}
}
export function buzz(p: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {}
}
