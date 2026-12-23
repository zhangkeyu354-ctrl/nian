/** 双胞胎的声音，全部现场合成：拨毛线、落照片、木琴。跟全站声音开关走；只有自己的操作才震动。 */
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
/** 拨一下线：短、闷、带一点滑音 */
const pluck = (t: number, f: number, g = 0.13) => { tone(t, f, g, 0.22, "triangle", f * 0.97); tone(t, f * 2, g * 0.35, 0.09); };
/** 木琴 */
const wood = (t: number, f: number, g = 0.12, d = 0.42) => { tone(t, f, g, d); tone(t, f * 3.93, g * 0.3, 0.07); air(t, g * 0.35, 0.02, 2600, 1800); };
const hz = (n: number) => 392 * 2 ** (n / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export type TwCue = "pick" | "tie" | "untie" | "deal" | "apple" | "commit" | "done" | "hush" | "solo" | "meet" | "who" | "stamp" | "rotten" | "tick" | "turn" | "podium" | "win" | "page";
export function cue(name: TwCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005, up = SCALE[step % SCALE.length] + 12 * Math.floor(step / SCALE.length);
    switch (name) {
      case "pick": air(t, 0.12, 0.06, 1500, 2800); pluck(t, hz(0), 0.09); break;
      case "tie": air(t, 0.13, 0.16, 700, 2400, 1.4, 0.05); pluck(t + 0.03, hz(up)); pluck(t + 0.12, hz(up + 7), 0.15); break;
      case "untie": pluck(t, hz(4), 0.08); pluck(t + 0.07, hz(-3), 0.07); air(t, 0.09, 0.14, 2200, 800); break;
      case "deal": air(t, 0.17, 0.05, 1700, 800, 0.8, 0.002); tone(t, 190, 0.09, 0.07, "sine", 110); break;
      case "apple": tone(t, 240, 0.18, 0.13, "sine", 130); air(t, 0.1, 0.04, 900, 500); break;
      case "commit": air(t, 0.14, 0.26, 600, 2600, 1, 0.08); [0, 4, 7, 12].forEach((n, i) => pluck(t + 0.08 + i * 0.06, hz(n), 0.11)); break;
      case "done": wood(t, hz(7), 0.06, 0.25); break;
      case "hush": tone(t, 98, 0.18, 1.2, "sine", 78); for (let i = 0; i < 8; i++) air(t + i * 0.07, 0.1, 0.05, 1500 + (i % 3) * 400, 3000); break;
      case "solo": air(t, 0.09, 0.04, 2200, 1300); wood(t, hz([0, 3, -2, 5, 1][step % 5]), 0.045, 0.16); break;
      case "meet": air(t - 0.004, 0.2, 0.07, 1300, 600, 0.8, 0.002); tone(t, 150, 0.2, 0.14, "sine", 80); break;
      case "who": wood(t, hz(up), 0.12, 0.5); break;
      case "stamp": tone(t, 120, 0.26, 0.2, "sine", 55); air(t, 0.18, 0.06, 800, 350, 0.8, 0.002); [0, 4, 7].forEach((n) => wood(t + 0.05, hz(n + 12), 0.06, 0.8)); if (step > 3) [12, 16, 19, 24].forEach((n, i) => wood(t + 0.16 + i * 0.07, hz(n), 0.07, 0.7)); break;
      case "rotten": tone(t, 300, 0.18, 0.32, "sine", 95); tone(t + 0.2, 180, 0.12, 0.2, "sine", 120); air(t, 0.1, 0.1, 700, 300); break;
      case "tick": tone(t, 1050, 0.04, 0.05, "triangle"); break;
      case "turn": air(t, 0.14, 0.32, 700, 2600, 0.8, 0.12); wood(t + 0.16, hz(0), 0.09); wood(t + 0.28, hz(7), 0.09); break;
      case "podium": tone(t, 110, 0.2, 0.22, "sine", 65); wood(t + 0.03, hz([0, 4, 7][step] ?? 0), 0.11, 0.7); break;
      case "win": [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => wood(t + i * 0.11, hz(n), 0.11, 0.7)); break;
      case "page": air(t, 0.1, 0.12, 1200, 3000); break;
    }
  } catch {}
}
export function buzz(p: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {}
}
