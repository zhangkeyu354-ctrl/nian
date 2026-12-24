/** 汽水走私犯的声音，全部现场合成：箱扣、开瓶气泡、瓶盖、印章、哨子。跟全站声音和震动开关走。 */
import { soundOn } from "../drawing/feel.ts";
import { getHapticEnabled } from "../feel/haptic.ts";
let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!soundOn() || document.hidden) return null;
  if (!ctx || ctx.state === "closed") {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A(); out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination);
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
  g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(gain, at + .004); g.gain.exponentialRampToValueAtTime(.0001, at + decay);
  o.connect(g).connect(out!); o.start(at); o.stop(at + decay + .03);
}
function air(at: number, gain: number, dur: number, from: number, to: number, q = 1) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(from, at); b.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(gain, at + .005); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  s.connect(b).connect(g).connect(out!); s.start(at, Math.random() * .4, dur + .05);
}
/** 瓶盖碰一下 */
const clink = (t: number, f = 2300, g = .07) => { tone(t, f, g, .2); tone(t, f * 1.47, g * .6, .12); };
/** 箱扣弹开 */
const latch = (t: number) => { air(t, .3, .03, 3200, 1800, 2); tone(t, 240, .1, .05, "square", 160); };
export type Cue = "tap" | "pick" | "drop" | "back" | "lock" | "scan" | "open" | "pop" | "coin" | "caught" | "wrong" | "clear" | "whistle" | "turn" | "round" | "tick" | "reject" | "win";
/** n：箱里几瓶，或第几个 */
export function cue(name: Cue, n = 0) {
  try {
    if (!audio()) return;
    const t = ctx!.currentTime + .005;
    switch (name) {
      case "tap": tone(t, 520, .07, .06, "triangle", 430); break;
      case "pick": air(t, .1, .08, 1200, 2600); tone(t, 480, .06, .08, "triangle", 620); break;
      case "drop": air(t, .22, .06, 600, 300, .8); tone(t, 150, .14, .1, "sine", 80); clink(t + .03, 1900, .03); break;
      case "back": tone(t, 460, .07, .1, "triangle", 300); break;
      case "lock": latch(t); latch(t + .13); tone(t + .2, 110, .2, .16, "sine", 60); break;
      case "scan": tone(t, 320, .04, .8, "sawtooth", 980); air(t, .05, .8, 900, 3600, 3); break;
      case "open": latch(t); air(t + .05, .16, .2, 500, 1500, .8); break;
      case "pop": for (let i = 0; i < n; i++) { const a = t + i * .11; tone(a, 300, .2, .07, "sine", 900); air(a + .04, .1, .25, 5200, 7600, 1.5); } if (!n) tone(t, 220, .08, .3, "triangle", 130); break;
      case "coin": for (let i = 0; i < Math.min(5, Math.max(1, n)); i++) clink(t + i * .07, 2000 + i * 160); break;
      case "caught": tone(t, 95, .3, .25, "sine", 45); air(t, .4, .08, 700, 260, .8); [0, .24, .48].forEach((d) => { tone(t + .16 + d, 740, .06, .12, "square", 760); tone(t + .28 + d, 560, .06, .12, "square", 550); }); break;
      case "wrong": tone(t, 95, .3, .25, "sine", 45); air(t, .4, .08, 700, 260, .8); tone(t + .18, 392, .1, .22, "sawtooth", 370); tone(t + .42, 330, .1, .5, "sawtooth", 260); break;
      case "clear": tone(t, 95, .25, .2, "sine", 50); [659, 880, 1175].forEach((f, i) => tone(t + .1 + i * .08, f, .08, .3, "triangle")); break;
      case "whistle": [0, .2].forEach((d) => { tone(t + d, 2350, .08, .14, "square", 2500); air(t + d, .06, .14, 2400, 2600, 4); }); break;
      case "turn": tone(t, 587, .1, .2, "triangle"); tone(t + .12, 880, .11, .4, "triangle"); break;
      case "round": [392, 523, 659].forEach((f, i) => tone(t + i * .1, f, .09, .3, "triangle")); air(t, .08, .3, 700, 2400); break;
      case "tick": tone(t, 1320, .05, .04, "square"); break;
      case "reject": tone(t, 230, .1, .09, "triangle", 190); tone(t + .1, 200, .1, .12, "triangle", 160); break;
      case "win": [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(t + i * .11, f, .09, .45, "triangle")); for (let i = 0; i < 6; i++) clink(t + .5 + i * .09, 1900 + i * 130, .05); break;
    }
  } catch { /* 没有声音也能玩 */ }
}
export function buzz(p: number | number[]) { try { if (getHapticEnabled()) navigator.vibrate?.(p); } catch { /* 不支持震动 */ } }
