/** 音效全部现场合成，不用素材。木台面、纸牌、弹出来的松饼 */
let ctx: AudioContext | null = null, out: GainNode | null = null, mute = false; try { mute = localStorage.getItem("mt-mute") === "1"; } catch { /* 无痕模式 */ }
export const isMuted = () => mute;
export const setMuted = (v: boolean) => { mute = v; try { localStorage.setItem("mt-mute", v ? "1" : "0"); } catch { /* 无痕模式 */ } };
export const primeAudio = () => { if (mute) return; try { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .8; const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination); } if (ctx.state === "suspended") void ctx.resume(); } catch { /* 没有声音也能玩 */ } };
const tone = (f: number, to: number, len: number, vol: number, at = 0, type: OscillatorType = "sine") => { if (!ctx || !out) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .02); };
let noise: AudioBuffer | null = null;
const hiss = (f: number, q: number, len: number, vol: number, at = 0, to = f) => { if (!ctx || !out) return; if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.playbackRate.value = .9 + Math.random() * .2; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5, len + .05); };
const wood = (at = 0, v = .3) => { tone(190, 95, .09, v, at); hiss(900, 1.2, .05, v * .7, at); };
const SOUND = {
  tap: () => { tone(420, 300, .05, .12); hiss(2600, 1, .03, .08); }, pick: () => { hiss(2400, .8, .08, .22, 0, 4200); tone(520, 620, .06, .06); }, off: () => tone(330, 220, .07, .1),
  draw: () => hiss(1800, .7, .14, .32, 0, 4600), drop: () => { hiss(3600, .7, .12, .24, 0, 1500); wood(.09, .16); }, grab: () => { hiss(1500, .7, .12, .34, 0, 5200); tone(260, 620, .11, .1, .04, "triangle"); }, play: () => { hiss(1400, .7, .13, .3, 0, 3800); wood(.12, .42); },
  trap: () => { wood(0, .3); hiss(5200, 5, .06, .2, .05); tone(1500, 1400, .05, .06, .05, "square"); }, block: () => { tone(150, 60, .26, .5); hiss(700, .8, .2, .4, 0, 220); tone(700, 520, .22, .14, .02, "triangle"); }, turn: () => { tone(660, 660, .16, .16, 0, "triangle"); tone(990, 990, .3, .14, .11, "triangle"); },
  bad: () => { tone(220, 170, .14, .2, 0, "triangle"); tone(180, 130, .2, .2, .1, "triangle"); }, tick: () => hiss(3000, 6, .025, .2),
  boom: () => { tone(120, 38, .55, .75); hiss(420, .5, .5, .6, 0, 120); [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .34, .17, .1 + i * .08, "triangle")); for (let i = 0; i < 10; i++) hiss(3000 + Math.random() * 3000, 4, .04, .1, .2 + Math.random() * .6); },
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, f, .5, .2, i * .11, "triangle"); tone(f / 2, f / 2, .5, .12, i * .11); }); tone(110, 50, .5, .5, .55); }, lose: () => [440, 392, 330, 262].forEach((f, i) => tone(f, f * .97, .3, .15, i * .15, "triangle")),
};
export type Cue = keyof typeof SOUND;
export const cue = (k: Cue) => { if (mute) return; primeAudio(); if (ctx?.state === "running") SOUND[k](); };
