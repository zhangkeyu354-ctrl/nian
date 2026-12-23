/** 现场合成的音效：木头、谷袋、泥土、牲口棚。没有音频文件。 */
export type Cue = "tap" | "pick" | "place" | "wood" | "grain" | "food" | "animal" | "plow" | "fence" | "build" | "card" | "coin" | "turn" | "round" | "harvest" | "baby" | "bad" | "cheer" | "undo" | "water";
const KEY = "ag-muted";
let ctx: AudioContext | null = null, out: GainNode | null = null, muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ } if (out && ctx) out.gain.value = v ? 0 : 1; }
function open() { const c = new AudioContext(), master = c.createGain(), press = c.createDynamicsCompressor(); master.connect(press).connect(c.destination); ctx = c; out = master; }
function tone(f: number, at: number, len: number, gain: number, type: OscillatorType = "sine", to = f, soft = .008) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + soft); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(out!); o.start(t); o.stop(t + len + .02);
}
function noise(at: number, len: number, gain: number, freq: number, q = 1.1) {
  const c = ctx!, n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(out!); s.start(c.currentTime + at);
}
/** 带喉音的叫声：锯齿波过两个共振峰，音高抖动。 */
function voice(at: number, len: number, notes: number[], shake: number, rate: number, formants: [number, number], gain: number) {
  const c = ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), d = c.createGain(); o.type = "sawtooth";
  notes.forEach((f, i) => i ? o.frequency.linearRampToValueAtTime(f, t + len * i / (notes.length - 1)) : o.frequency.setValueAtTime(f, t)); l.frequency.value = rate; d.gain.value = shake; l.connect(d).connect(o.frequency);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + len * .16); g.gain.setValueAtTime(gain, t + len * .6); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  for (const [n, f] of formants.entries()) { const b = c.createBiquadFilter(), v = c.createGain(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = 5; v.gain.value = n ? .7 : 1.4; o.connect(b).connect(v).connect(g); } g.connect(out!); for (const x of [o, l]) { x.start(t); x.stop(t + len + .03); }
}
const VOICE = [(t: number) => voice(t, .5, [330, 350, 300], 24, 17, [900, 1700], .16), (t: number) => { voice(t, .13, [120, 95], 12, 40, [380, 1100], .3); voice(t + .17, .16, [130, 90], 12, 40, [380, 1100], .3); }, (t: number) => voice(t, .75, [130, 165, 118], 3, 6, [420, 900], .24), (t: number) => voice(t, .7, [760, 900, 520, 380], 60, 13, [1200, 2400], .1)];
/** ms 是晚多久响；n 是一串里的第几个。 */
export function cue(k: Cue, ms = 0, n = 0) {
  if (muted) return;
  try {
    if (!ctx) open(); if (ctx!.state === "suspended") void ctx!.resume(); const t = ms / 1000, up = 2 ** (Math.min(n, 7) / 12);
    if (k === "tap") noise(t, .03, .09, 1700);
    else if (k === "pick") { noise(t, .03, .1, 1300, 2); tone(520, t, .06, .02, "triangle", 620); }
    else if (k === "place") { noise(t, .05, .24, 480, 2); tone(170, t, .11, .07, "triangle", 110); }
    else if (k === "wood") { noise(t, .045, .2, 900 * up, 4); tone(330 * up, t, .07, .035, "triangle", 240); }
    else if (k === "grain") for (let i = 0; i < 4; i++) noise(t + i * .03, .04, .07, 3600 + i * 300, 1.5);
    else if (k === "food") { tone(1320 * up, t, .12, .022, "triangle"); tone(1760 * up, t + .05, .16, .018, "triangle"); }
    else if (k === "animal") VOICE[n % 4](t);
    else if (k === "plow") { noise(t, .22, .24, 320, .8); noise(t + .12, .2, .16, 520, .8); }
    else if (k === "fence") { noise(t, .04, .22, 700, 3); tone(210 * up, t, .09, .06, "triangle", 150); }
    else if (k === "build") for (const a of [0, .14, .28]) { noise(t + a, .05, .24, 620, 3); tone(190, t + a, .08, .06, "triangle", 130); }
    else if (k === "card") noise(t, .08, .11, 2600);
    else if (k === "coin") { tone(1480 * up, t, .1, .022, "triangle"); tone(1976 * up, t + .045, .2, .022, "triangle"); }
    else if (k === "turn") { tone(784, t, .35, .034, "triangle"); tone(1047, t + .13, .6, .034, "triangle"); }
    else if (k === "round") [392, 523, 659].forEach((f, i) => tone(f, t + i * .1, .4, .03, "triangle"));
    else if (k === "harvest") [523, 659, 784, 1047, 880, 1047].forEach((f, i) => tone(f, t + i * .11, .38, .028, "triangle"));
    else if (k === "baby") [784, 988, 1175].forEach((f, i) => tone(f, t + i * .08, .28, .026));
    else if (k === "cheer") { for (let i = 0; i < 24; i++) noise(t + Math.random() * 1.4, .04, .06, 1100 + Math.random() * 1500, 1.5); [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .12, .8, .024, "triangle")); }
    else if (k === "water") { noise(t, .3, .16, 900 * up, .7); for (let i = 0; i < 3; i++) tone(480 + i * 130, t + .05 + i * .07, .09, .03, "sine", 820 + i * 160); }
    else if (k === "undo") tone(620, t, .12, .025, "triangle", 440);
    else tone(230, t, .18, .045, "triangle", 160);
  } catch { /* 浏览器不让出声就算了 */ }
}
