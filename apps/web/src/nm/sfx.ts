/** 牛头王的声音，全部现场合成：纸牌、木头、蹄声、牛叫、铃铛。跟全站声音开关走；只有自己收牛才震动。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";

let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    out = ctx.createGain(); out.gain.value = 0.45; out.connect(ctx.destination);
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
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(out!); o.start(at); o.stop(at + decay + 0.03);
}
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1.1, attack = 0.01) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * 0.4, dur + 0.05);
}
/** 牛叫：锯齿波过两道共鸣，音高先抬后落 */
function moo(at: number, gain: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(118, at); o.frequency.linearRampToValueAtTime(172, at + 0.16); o.frequency.linearRampToValueAtTime(158, at + 0.5); o.frequency.linearRampToValueAtTime(104, at + 0.85);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.09); g.gain.setValueAtTime(gain, at + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
  for (const [f, q] of [[330, 5], [760, 7]] as const) {
    const b = ctx!.createBiquadFilter(); b.type = "bandpass"; b.Q.value = q;
    b.frequency.setValueAtTime(f * 0.7, at); b.frequency.linearRampToValueAtTime(f, at + 0.2);
    o.connect(b).connect(g);
  }
  g.connect(out!); o.start(at); o.stop(at + 0.95);
}
const thud = (t: number, g = 0.3) => { tone(t, 128, g, 0.14, "sine", 62); air(t, g * 0.8, 0.05, 1700, 600, 0.8, 0.002); };

export type NmCue = "pick" | "lift" | "fly" | "flip" | "land" | "gate" | "charge" | "sweep" | "count" | "mark" | "dusk";
export function cue(name: NmCue, step = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + 0.005;
    switch (name) {
      case "pick": air(t, 0.1, 0.05, 2600, 1500, 1, 0.002); tone(t, 520, 0.05, 0.09, "triangle", 640); break;
      case "lift": air(t, 0.08, 0.1, 900, 2400); break;
      case "fly": air(t, 0.13, 0.24, 700, 2500, 1.1, 0.07); break;
      case "flip": air(t, 0.15, 0.07, 3200, 1500, 1, 0.003); tone(t, 392 * 2 ** (Math.min(step, 12) / 12), 0.06, 0.22, "triangle"); break;
      case "land": thud(t); break;
      case "gate": thud(t, 0.42); tone(t + 0.02, 1180, 0.09, 0.8, "triangle"); tone(t + 0.02, 1770, 0.05, 0.6); tone(t + 0.16, 1180, 0.07, 0.7, "triangle"); break;
      case "charge":
        moo(t, 0.5);
        for (let i = 0; i < 9; i++) { tone(t + 0.12 + i * 0.105, i % 2 ? 84 : 70, 0.34, 0.1, "sine", 42); air(t + 0.12 + i * 0.105, 0.14, 0.06, 420, 180, 0.8, 0.002); }
        break;
      case "sweep": air(t, 0.2, 0.14, 1400, 3600, 1, 0.01); break;
      case "count": tone(t, 988, 0.07, 0.35, "triangle"); tone(t + 0.07, 1319, 0.06, 0.4, "triangle"); break;
      case "mark": tone(t, 587, 0.07, 0.2, "triangle", 880); break;
      case "dusk": tone(t, 440, 0.05, 1.1, "triangle"); tone(t + 0.16, 554, 0.045, 1.1, "triangle"); tone(t + 0.32, 659, 0.04, 1.3, "triangle"); break;
    }
  } catch {}
}
export function thump(p: number | number[]) {
  try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch {}
}
