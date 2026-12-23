/** 截码战的声音，全部现场合成：插头、拨片、电传打字机、拉闸。跟全站声音开关走；只有自己的操作才震动。 */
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
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  if (lp) { const q = ctx!.createBiquadFilter(); q.type = "lowpass"; q.frequency.value = lp; o.connect(q).connect(g); } else o.connect(g);
  g.connect(out!); o.start(at); o.stop(at + dur + 0.03);
}
function air(at: number, gain: number, dur: number, from: number, to = from, q = 1.2, attack = 0.003) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
const key = (t: number, k = 1) => { air(t, 0.2 * k, 0.025, 2600, 1500, 2); tone(t, 190, 0.08 * k, 0.03, "square", 120, 900); };
const clunk = (t: number) => { air(t, 0.34, 0.05, 900, 420, 1); tone(t, 150, 0.34, 0.12, "sine", 62); };
const hz = (n: number) => 330 * 2 ** (n / 12);

export type DcCue = "pick" | "plug" | "pull" | "no" | "page" | "send" | "print" | "flap" | "ok" | "miss" | "steal" | "safe" | "hold" | "lock" | "door" | "note" | "tick" | "turn" | "win" | "lose";
export function cue(name: DcCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "pick": key(t, 0.8); tone(t, 520, 0.06, 0.05, "triangle", 660); break;
      case "plug": air(t, 0.16, 0.05, 3200, 1400, 2); clunk(t + 0.035); tone(t + 0.05, hz(step * 4), 0.07, 0.12, "triangle"); break;
      case "pull": air(t, 0.2, 0.06, 1200, 3200, 2); tone(t, 240, 0.12, 0.07, "sine", 420); break;
      case "no": tone(t, 170, 0.13, 0.13, "square", 130, 700); break;
      case "page": air(t, 0.18, 0.18, 1200, 3600, 0.8, 0.06); break;
      case "send": for (let i = 0; i < 7; i++) key(t + i * 0.055, 0.7 + (i % 3) * 0.15); tone(t + 0.42, 1320, 0.1, 0.35, "sine"); break;
      case "print": for (let i = 0; i < 10; i++) air(t + i * 0.045, 0.12, 0.03, 1800 + (i % 2) * 700, 1500, 3); air(t + 0.47, 0.2, 0.1, 2600, 900, 1); break;
      case "flap": for (let i = 0; i < 4; i++) key(t + i * 0.045, 0.55); clunk(t + 0.2); break;
      case "ok": tone(t, hz(5), 0.13, 0.12, "triangle"); tone(t + 0.09, hz(12), 0.13, 0.3, "triangle"); break;
      case "miss": tone(t, 156, 0.2, 0.34, "sawtooth", 110, 900); tone(t, 165, 0.16, 0.34, "square", 104, 700); break;
      case "steal": for (let i = 0; i < 3; i++) { tone(t + i * 0.16, 620, 0.1, 0.08, "square", 620, 1800); tone(t + i * 0.16 + 0.08, 470, 0.1, 0.08, "square", 470, 1800); } break;
      case "safe": tone(t, hz(0), 0.09, 0.14, "triangle", hz(-2)); break;
      case "hold": tone(t, 150 + step * 34, 0.1, 0.07, "sawtooth", 170 + step * 34, 900); break;
      case "lock": clunk(t); air(t + 0.05, 0.25, 0.2, 500, 200, 1); tone(t + 0.1, 98, 0.24, 0.22, "sine", 55); break;
      case "door": air(t, 0.3, 0.34, 260, 700, 0.8, 0.12); clunk(t + 0.36); tone(t + 0.36, 74, 0.4, 0.4, "sine", 44); break;
      case "note": tone(t, hz(7), 0.07, 0.1, "triangle"); break;
      case "tick": key(t, 0.6); break;
      case "turn": tone(t, hz(0), 0.12, 0.12, "triangle"); tone(t + 0.12, hz(7), 0.12, 0.26, "triangle"); break;
      case "win": [0, 4, 7, 12, 7, 12].forEach((n, i) => { const at = t + [0, 0.13, 0.26, 0.39, 0.6, 0.72][i]; tone(at, hz(n), 0.1, i === 5 ? 0.8 : 0.2, "sawtooth", hz(n), 2200); tone(at, hz(n - 12), 0.09, i === 5 ? 0.8 : 0.2, "triangle"); }); break;
      case "lose": [3, 0, -4, -9].forEach((n, i) => tone(t + i * 0.2, hz(n), 0.11, i === 3 ? 0.7 : 0.24, "triangle", hz(n) * (i === 3 ? 0.94 : 1))); break;
    }
  } catch {}
}
export function buzz(p: number | number[]) { try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {} }
