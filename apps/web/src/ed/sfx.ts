/** 音效全部现场合成，不用素材。一间摆满彩纸的夜里小剧场：纸、木头、音乐盒、河水 */
let ctx: AudioContext | null = null, out: GainNode | null = null, mute = false; try { mute = localStorage.getItem("ed-mute") === "1"; } catch { /* 无痕模式 */ }
export const isMuted = () => mute;
export const setMuted = (v: boolean) => { mute = v; try { localStorage.setItem("ed-mute", v ? "1" : "0"); } catch { /* 无痕模式 */ } };
let room: GainNode | null = null;
export const primeAudio = () => { if (mute) return; try { if (!ctx) {
  ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .5; const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination);
  // 一点点房间回声，音乐盒和铃才不干
  room = ctx.createGain(); room.gain.value = .3; const n = Math.floor(ctx.sampleRate * 1.3), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } const v = ctx.createConvolver(); v.buffer = b; room.connect(v); v.connect(out);
} if (ctx.state === "suspended") void ctx.resume(); } catch { /* 没有声音也能玩 */ } };
const tone = (f: number, to: number, len: number, vol: number, at = 0, type: OscillatorType = "sine", wet = false) => { if (!ctx || !out) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(out); if (wet && room) g.connect(room); o.start(t); o.stop(t + len + .02); };
let noise: AudioBuffer | null = null;
const hiss = (f: number, q: number, len: number, vol: number, at = 0, to = f) => { if (!ctx || !out) return; if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.playbackRate.value = .9 + Math.random() * .2; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5, len + .05); };
/** 音乐盒：主音加两个泛音 */
const box = (f: number, at = 0, v = .2, len = .9) => { tone(f, f, len, v, at, "sine", true); tone(f * 3, f * 3, len * .35, v * .28, at, "sine", true); tone(f * 5.4, f * 5.4, .08, v * .2, at); };
const paper = (at = 0, v = .3) => { hiss(3200, .7, .07, v, at, 5200); hiss(1100, .9, .05, v * .8, at + .02, 500); };
const thud = (at = 0, v = .4) => { tone(150, 62, .13, v, at); hiss(420, .8, .07, v * .7, at, 180); };
const drip = (at = 0, v = .24) => { tone(420, 980, .09, v, at); tone(620, 1300, .06, v * .5, at + .05); };
const N = { c: 523.25, d: 587.33, e: 659.25, g: 783.99, a: 880, c2: 1046.5, d2: 1174.7, e2: 1318.5, g2: 1568 };
const SOUND = {
  tap: () => { tone(520, 380, .045, .1); hiss(2600, 1, .03, .08); }, pick: () => { paper(0, .24); tone(620, 760, .06, .06); }, off: () => { hiss(2200, .8, .06, .14, 0, 1200); tone(360, 250, .07, .08); }, flip: () => { hiss(1800, .7, .12, .26, 0, 4600); paper(.09, .16); },
  play: () => { paper(0, .2); thud(.16, .5); }, cover: () => { paper(0, .2); thud(.16, .6); hiss(2400, 4, .1, .3, .17); tone(240, 90, .2, .3, .18, "triangle"); }, river: () => { paper(0, .16); drip(.17); drip(.27, .16); hiss(900, .6, .3, .14, .15, 500); }, draw: () => hiss(1900, .7, .12, .22, 0, 4300),
  turn: () => { box(N.e, 0, .16); box(N.a, .11, .16); }, wait: () => tone(300, 260, .06, .06), field: () => { hiss(900, .6, .3, .26, 0, 2800); thud(.32, .3); }, clear: () => { for (let i = 0; i < 5; i++) paper(i * .055, .18); }, close: () => { thud(0, .5); thud(.12, .3); },
  wake: () => { tone(82, 164, .7, .32, 0, "triangle", true); hiss(500, .6, .7, .2, 0, 2600); [N.c, N.e, N.g, N.c2].forEach((f, i) => box(f, .5 + i * .09, .2, 1.2)); thud(.5, .6); }, bad: () => { tone(220, 170, .13, .18, 0, "triangle"); tone(180, 130, .18, .18, .1, "triangle"); },
  jewel: () => { [N.g, N.c2, N.e2, N.g2].forEach((f, i) => box(f, i * .055, .13, .6)); }, craft: () => { paper(0, .2); paper(.08, .2); tone(300, 900, .34, .12, .12, "triangle"); hiss(5200, 6, .3, .12, .2, 7800); },
  star: () => { [N.c, N.g, N.c2, N.e2].forEach((f, i) => box(f, i * .1, .22, 1.3)); hiss(6200, 3, .7, .1, .3, 8800); }, key: () => { hiss(4800, 9, .05, .4); hiss(3900, 9, .05, .4, .09); thud(.2, .5); [N.g, N.c2, N.e2].forEach((f, i) => box(f, .3 + i * .11, .22, 1.2)); },
  heart: () => { box(N.e, 0, .18); box(N.c2, .1, .18); }, give: () => { hiss(1500, .7, .2, .26, 0, 3600); tone(420, 640, .14, .08, .05); }, able: () => { hiss(1200, .6, .4, .2, 0, 4200); [N.a, N.d2, N.e2].forEach((f, i) => box(f, .1 + i * .08, .14, .7)); },
  drain: () => { hiss(700, .5, .7, .36, 0, 260); drip(.1, .2); drip(.24, .2); drip(.36, .16); }, puzzle: () => { [N.c, N.d, N.e, N.g, N.a, N.c2].forEach((f, i) => box(f, i * .09, .17, .8)); }, hurt: () => { tone(150, 40, .3, .8); hiss(1200, .5, .16, .6, 0, 260); hiss(3800, 3, .08, .24, .02); }, quake: () => { tone(72, 34, .7, .8); hiss(260, .5, .7, .5, 0, 90); tone(98, 50, .4, .4, .12, "sawtooth"); }, bone: () => { [0, .07, .16].forEach((t, i) => tone(900 - i * 160, 700 - i * 160, .05, .2, t, "triangle")); }, breaks: () => { hiss(2600, 1, .14, .3); tone(260, 90, .24, .3, 0, "triangle"); }, task: () => { box(N.d2, 0, .2); box(N.g2, .12, .2); },
  dragon: () => { tone(60, 120, 1.4, .5, 0, "sawtooth", true); hiss(300, .5, 1.4, .4, 0, 1800); [N.c, N.g, N.c2, N.e2, N.g2].forEach((f, i) => box(f, 1.1 + i * .12, .24, 1.6)); }, shuffle: () => { for (let i = 0; i < 9; i++) paper(i * .07, .15); }, tick: () => hiss(3000, 6, .025, .2), press: () => { thud(0, .3); tone(560, 700, .07, .1, .03); },
  win: () => { [N.c, N.e, N.g, N.c2, N.e2, N.g2].forEach((f, i) => { box(f, i * .13, .24, 1.7); tone(f / 4, f / 4, .6, .12, i * .13, "triangle", true); }); }, lose: () => [N.a, N.g, N.e, N.c].forEach((f, i) => box(f / 2, i * .2, .2, 1.3)),
};
export type Cue = keyof typeof SOUND;
export const cue = (k: Cue) => { if (mute) return; primeAudio(); if (ctx?.state === "running") SOUND[k](); };
