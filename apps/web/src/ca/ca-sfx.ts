/** 卡斯卡迪亚音效：Web Audio 现场合成，不用素材文件。木块、水、风、每种动物一小段木琴。音量整体压低。 */
import type { Beast, Land } from "./ca-art.tsx";

let ctx: AudioContext | null = null, out: GainNode | null = null;
/** 本游戏「更多」里的音效开关，加上全站静音 */
export function caSoundOn() {
  try { return !document.hidden && localStorage.getItem("dp-sound") !== "0" && localStorage.getItem("ca:sound") !== "off"; } catch { return !document.hidden; }
}
function audio() {
  if (!caSoundOn()) return null;
  try {
    if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .3; out.connect(ctx.destination); }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}
function tone(c: AudioContext, f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  o.connect(g).connect(out!); o.start(at); o.stop(at + dur + .02);
}
function air(c: AudioContext, at: number, dur: number, vol: number, f0: number, f1: number, q = .9, peak = .3) {
  const n = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; f.type = "bandpass"; f.Q.value = q;
  f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + dur * peak); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  s.connect(f).connect(g).connect(out!); s.start(at);
}
/** 木琴：基音加一个很快消失的泛音 */
const bar = (c: AudioContext, f: number, at: number, vol = .5) => { tone(c, f, at, .5, vol); tone(c, f * 3.93, at, .1, vol * .3); };
const wood = (c: AudioContext, at: number, f = 190, vol = .8) => { tone(c, f, at, .11, vol, "triangle", f * .55); air(c, at, .05, vol * .6, 1500, 700, 1.4, .05); };
const SONG: Record<Beast, number[]> = { bear: [196, 247], elk: [294, 392, 440], salmon: [523, 659, 587], hawk: [784, 698, 880], fox: [440, 523, 440] };

export function sfxPick() { const c = audio(); if (c) { const t = c.currentTime; wood(c, t, 330, .4); air(c, t, .12, .16, 900, 2600); } }
export function sfxSnap() { const c = audio(); if (c) wood(c, c.currentTime, 420, .22); }
export function sfxTurnTile() { const c = audio(); if (c) { const t = c.currentTime; air(c, t, .13, .2, 700, 2100); wood(c, t + .1, 380, .28); } }
export function sfxLand(kinds: readonly Land[]) {
  const c = audio(); if (!c) return; const t = c.currentTime; wood(c, t, 165, .95); wood(c, t + .035, 235, .35);
  if (kinds.includes("river") || kinds.includes("wetland")) { air(c, t + .02, .42, .34, 2300, 520, .8, .12); tone(c, 620, t + .1, .1, .12, "sine", 1150); tone(c, 760, t + .2, .09, .09, "sine", 1400); }
  if (kinds.includes("mountain")) air(c, t + .02, .5, .16, 3600, 5600, 1.2, .3);
  if (kinds.includes("forest") || kinds.includes("prairie")) air(c, t + .02, .42, .17, 1300, 3200, .7, .4);
}
export function sfxAnimal(a: Beast) { const c = audio(); if (c) { const t = c.currentTime; wood(c, t, 260, .5); SONG[a].forEach((f, i) => bar(c, f, t + .06 + i * .085, .42)); if (a === "salmon") air(c, t + .03, .35, .26, 2400, 600, .8, .15); if (a === "hawk") air(c, t, .7, .15, 500, 1500, .8, .5); } }
export function sfxLink(n: number) { const c = audio(); if (c) for (let i = 0; i < Math.min(7, n); i++) bar(c, [392, 440, 494, 587, 659, 784, 880][i], c.currentTime + i * .075, .2); }
export function sfxCone() { const c = audio(); if (c) [880, 1175, 1568].forEach((f, i) => bar(c, f, c.currentTime + i * .07, .24)); }
export function sfxAway() { const c = audio(); if (c) air(c, c.currentTime, .4, .2, 1800, 500); }
export function sfxTurn() { const c = audio(); if (c) [392, 587].forEach((f, i) => bar(c, f, c.currentTime + i * .13, .36)); }
export function sfxOther() { const c = audio(); if (c) wood(c, c.currentTime, 210, .32); }
export function sfxEnd() { const c = audio(); if (c) [392, 494, 587, 784, 988].forEach((f, i) => bar(c, f, c.currentTime + i * .12, .4)); }
