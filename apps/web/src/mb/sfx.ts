/** 音效全部现场合成，不用素材。草地、纸牌、野兽和一只黏糊糊的虫 */
let ctx: AudioContext | null = null, out: GainNode | null = null, mute = false; try { mute = localStorage.getItem("mb-mute") === "1"; } catch { /* 无痕模式 */ }
export const isMuted = () => mute;
export const setMuted = (v: boolean) => { mute = v; try { localStorage.setItem("mb-mute", v ? "1" : "0"); } catch { /* 无痕模式 */ } };
export const primeAudio = () => { if (mute) return; try { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .5; const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination); } if (ctx.state === "suspended") void ctx.resume(); } catch { /* 没有声音也能玩 */ } };
const tone = (f: number, to: number, len: number, vol: number, at = 0, type: OscillatorType = "sine") => { if (!ctx || !out) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .02); };
let noise: AudioBuffer | null = null;
const hiss = (f: number, q: number, len: number, vol: number, at = 0, to = f) => { if (!ctx || !out) return; if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.playbackRate.value = .9 + Math.random() * .2; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5, len + .05); };
const wood = (at = 0, v = .3) => { tone(190, 95, .09, v, at); hiss(900, 1.2, .05, v * .7, at); };
/** 野兽的低吼：两条锯齿波往下滑，再加一层气声 */
const growl = (f: number, len: number, vol: number, at = 0) => { tone(f, f * .55, len, vol, at, "sawtooth"); tone(f * 1.02, f * .5, len, vol * .7, at, "square"); hiss(f * 5, .8, len, vol * .8, at, f * 2.5); };
const slurp = (at = 0) => { for (let i = 0; i < 5; i++) tone(240 + i * 90, 520 + i * 130, .07, .16, at + i * .055); hiss(700, 3, .3, .22, at, 2600); };
const SOUND = {
  tap: () => { tone(420, 300, .05, .12); hiss(2600, 1, .03, .08); }, pick: () => { hiss(2400, .8, .08, .22, 0, 4200); tone(520, 620, .06, .06); }, off: () => tone(330, 220, .07, .1),
  play: () => hiss(1400, .7, .2, .34, 0, 4200), land: () => { wood(0, .5); tone(80, 38, .22, .5); hiss(500, .6, .16, .3, 0, 160); }, bug: () => { slurp(); slurp(.42); tone(620, 180, .4, .2, .85, "triangle"); tone(130, 60, .3, .5, 1); },
  fx: () => { tone(520, 780, .16, .14, 0, "triangle"); tone(780, 1040, .2, .1, .09, "triangle"); }, mute: () => { tone(300, 120, .3, .22, 0, "triangle"); hiss(900, 1, .2, .2, 0, 240); },
  attack: () => { growl(110, .34, .2); hiss(900, .7, .26, .26, .06, 3200); }, clash: () => { tone(140, 40, .3, .8); hiss(1200, .5, .16, .7, 0, 260); hiss(4200, 3, .08, .3); growl(82, .26, .16, .06); }, hit: () => { tone(110, 34, .42, .9); hiss(620, .6, .26, .6, 0, 140); tone(72, 40, .16, .5, .3); tone(66, 38, .2, .45, .5); },
  lose: () => { tone(300, 130, .3, .26, 0, "triangle"); tone(72, 40, .16, .5, .16); }, heal: () => [440, 554, 659].forEach((f, i) => tone(f, f * 1.01, .22, .16, i * .08, "triangle")), hurt: () => { wood(0, .4); hiss(2600, 3, .1, .3, .03); }, dead: () => { growl(92, .4, .17); hiss(1800, .6, .45, .28, .1, 300); }, take: () => slurp(),
  drop: () => { hiss(3600, .7, .12, .24, 0, 1500); wood(.09, .16); }, draw: () => hiss(1800, .7, .14, .28, 0, 4600), turn: () => { tone(660, 660, .16, .16, 0, "triangle"); tone(990, 990, .3, .14, .11, "triangle"); },
  bad: () => { tone(220, 170, .14, .2, 0, "triangle"); tone(180, 130, .2, .2, .1, "triangle"); }, tick: () => hiss(3000, 6, .025, .2),
  win: () => { [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, f, .5, .2, i * .11, "triangle"); tone(f / 2, f / 2, .5, .12, i * .11); }); tone(110, 50, .5, .5, .55); growl(100, .7, .14, .6); }, over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, f * .97, .3, .15, i * .15, "triangle")),
};
export type Cue = keyof typeof SOUND;
export const cue = (k: Cue) => { if (mute) return; primeAudio(); if (ctx?.state === "running") SOUND[k](); };
