/** 传情画意的声音，全部现场合成：铅笔、纸、印章、纸飞机。跟全站声音开关走；只有自己的操作才震动。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";

let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}
function tone(at: number, f: number, gain: number, decay: number, type: OscillatorType = "sine", to = f) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(out!); o.start(at); o.stop(at + decay + 0.03);
}
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1, attack = 0.005) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
/** 木琴，铅笔敲桌子的音色 */
const wood = (t: number, n: number, g = 0.12, d = 0.4) => { const f = 523 * 2 ** (n / 12); tone(t, f, g, d); tone(t, f * 3.9, g * 0.3, d * 0.2); air(t, g * 0.5, 0.02, 2600, 1600); };
const thud = (t: number, g = 0.3) => { tone(t, 150, g, 0.2, "sine", 58); air(t, g * 0.9, 0.07, 800, 260); };
export type TpCue = "tap" | "pencil" | "eraser" | "undo" | "clear" | "paper" | "card" | "submit" | "back" | "pass" | "arrive" | "open" | "page" | "write" | "good" | "bad" | "mixed" | "trophy" | "dud" | "turn" | "tick" | "win" | "throw" | "splat";
export function cue(name: TpCue, n = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "tap": air(t, 0.14, 0.04, 2400, 1500); break;
      case "pencil": wood(t, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][n] ?? 0, 0.09, 0.22); break;
      case "eraser": tone(t, 210, 0.12, 0.09, "sine", 150); air(t, 0.07, 0.07, 900, 500); break;
      case "undo": air(t, 0.13, 0.12, 2800, 900); break;
      case "clear": air(t, 0.24, 0.3, 700, 3400, 0.8, 0.03); air(t + 0.13, 0.2, 0.18, 3200, 700); break;
      case "paper": air(t, 0.13, 0.1, 1800, 3600); break;
      case "card": air(t, 0.14, 0.08, 1500, 3000); wood(t + 0.03, 7, 0.06, 0.2); break;
      case "submit": thud(t, 0.26); wood(t + 0.08, 7); wood(t + 0.17, 12); break;
      case "back": wood(t, 7, 0.08); wood(t + 0.08, 2, 0.08); break;
      case "pass": air(t, 0.2, 0.5, 400, 2600, 0.8, 0.2); break;
      case "arrive": thud(t, 0.2); air(t, 0.12, 0.1, 1200, 600); break;
      case "open": air(t, 0.22, 0.32, 600, 3000, 0.8, 0.1); break;
      case "page": air(t, 0.24, 0.24, 900, 4000, 0.8, 0.05); break;
      case "write": air(t, 0.05, 0.05, 3600, 2600, 2); break;
      case "good": thud(t, 0.34); [0, 4, 7, 12].forEach((x, i) => wood(t + 0.08 + i * 0.07, x, 0.12, 0.6)); break;
      case "bad": thud(t, 0.34); [7, 6, 5].forEach((x, i) => tone(t + 0.1 + i * 0.13, 262 * 2 ** (x / 12), 0.08, 0.24, "triangle", 230 * 2 ** (x / 12))); break;
      case "mixed": thud(t, 0.3); wood(t + 0.1, 5); wood(t + 0.24, 5); break;
      case "trophy": thud(t, 0.28); [0, 4, 7, 12, 16].forEach((x, i) => wood(t + 0.05 + i * 0.06, x + 7, 0.1, 0.8)); break;
      case "dud": thud(t, 0.3); tone(t + 0.06, 330, 0.12, 0.5, "triangle", 130); break;
      case "turn": wood(t, 0); wood(t + 0.1, 7); break;
      case "tick": tone(t, 1150, 0.035, 0.05, "square"); break;
      case "win": [0, 4, 7, 12, 7, 12, 16, 19].forEach((x, i) => wood(t + i * 0.1, x, 0.13, 0.7)); [12, 16, 19, 24].forEach((x) => wood(t + 0.95, x, 0.09, 1.8)); break;
      case "throw": air(t, 0.1, 0.18, 700, 2400, 1, 0.06); break;
      case "splat": tone(t, 300, 0.12, 0.1, "sine", 120); air(t, 0.14, 0.06, 1400, 500); break;
    }
  } catch {}
}
/** 落笔的一小声；连着画不会每次都响 */
let at = 0;
export function scratch(rub = false) {
  if (Date.now() - at < 90) return; at = Date.now();
  try { if (audio()) air(ctx!.currentTime, rub ? 0.07 : 0.05, 0.12, rub ? 900 : 3400, rub ? 600 : 2500, 1.6, 0.02); } catch {}
}
export function buzz(p: number | number[]) { try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {} }
