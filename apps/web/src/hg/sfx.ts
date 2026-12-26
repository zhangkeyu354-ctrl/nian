import { onVoiceLevels } from "../voice/levels.ts";

/** 音效全部在手机上现算：进页面后趁空一个个算好，按下去就有声，不用下载，也不会卡住第一下。 */
type Make = (rate: number) => Float32Array<ArrayBuffer>;
const TAU = Math.PI * 2;
function make(seconds: number, rate: number, fn: (t: number, i: number) => number) { const a = new Float32Array(Math.round(seconds * rate)), fade = rate * .004; for (let i = 0; i < a.length; i++) a[i] = fn(i / rate, i) * Math.min(1, (a.length - i) / fade); return a; }
const sine = (f: number, t: number) => Math.sin(TAU * f * t);
/** 一个个敲出来的音 */
const pluck = (f: number, t: number, len: number) => t < 0 ? 0 : (sine(f, t) + .28 * sine(f * 2, t) * Math.exp(-t * 14) + .12 * sine(f * 3.01, t) * Math.exp(-t * 24)) * Math.exp(-t * 5 / len) * Math.min(1, t * 400);
/** 滤过的噪声：low 越小越闷 */
function hiss(seed: number, low: number, high: number) { let s = seed, a = 0, b = 0; return () => { s = s * 16807 % 2147483647; const x = s / 1073741823.5 - 1; a += (x - a) * low; b += (a - b) * high; return a - b; }; }
const flip = (seed: number, pitch: number): Make => rate => { const n = hiss(seed, .55 * pitch, .16), k = hiss(seed + 5, .2, .02); return make(.1, rate, t => n() * 1.5 * Math.exp(-t * 46) * Math.min(1, t * 260) + k() * 1.2 * Math.exp(-(((t - .062) / .008) ** 2))); };
const bell: Make = rate => { const n = hiss(7, .9, .3), parts = [[2217, .34, 3], [2229, .2, 2.6], [4640, .17, 5], [6120, .09, 8], [8730, .05, 13], [1108, .06, 5]]; return make(1.7, rate, t => (n() * .5 * Math.exp(-t * 260) + parts.reduce((a, [f, v, d]) => a + v * sine(f, t) * Math.exp(-t * d), 0)) * Math.min(1, t * 2400)); };
const MAKERS = {
  bell, tok: rate => { const n = hiss(3, .3, .05); return make(.06, rate, t => (sine(210, t) * .5 + n() * .7) * Math.exp(-t * 90)); },
  flip1: flip(11, 1), flip2: flip(23, .88), flip3: flip(37, 1.1), flip4: flip(53, .8),
  n1: rate => make(.2, rate, t => pluck(659, t, .2)), n2: rate => make(.2, rate, t => pluck(740, t, .2)), n3: rate => make(.2, rate, t => pluck(831, t, .2)), n4: rate => make(.2, rate, t => pluck(988, t, .2)), n5: rate => make(.45, rate, t => pluck(1319, t, .45)),
  gather: rate => { const n = hiss(71, .35, .06); return make(.5, rate, t => n() * 1.1 * Math.sin(Math.PI * Math.min(1, t / .42)) ** 2 * (.7 + .3 * sine(17, t)) + .3 * pluck(523, t - .3, .3) + .25 * pluck(784, t - .36, .3)); },
  wrong: rate => make(.42, rate, t => { const f = 190 - 190 * t; return (Math.tanh(3 * sine(f, t)) * .32 + sine(f * .5, t) * .3) * Math.exp(-t * 5) * Math.min(1, t * 120); }),
  pay: rate => { const n = hiss(91, .4, .1); return make(.14, rate, t => n() * 1.2 * Math.exp(-t * 26) * Math.min(1, t * 90)); },
  out: rate => make(.8, rate, t => .5 * pluck(392, t, .4) + .5 * pluck(311, t - .17, .4) + .6 * pluck(196, t - .36, .6)),
  last: rate => make(1.3, rate, t => { const q = t % .32; return t < .96 ? (sine(98, q) * .7 + sine(62, q) * .6) * Math.exp(-q * 11) * Math.min(1, q * 200) : .5 * pluck(784, t - .96, .4); }),
  deal: rate => { const n = hiss(101, .5, .13), at: number[] = []; for (let t = .05, gap = .15; t < 1.45; t += gap, gap = Math.max(.045, gap * .89)) at.push(t); let k = 0; return make(1.65, rate, t => { while (k + 1 < at.length && at[k + 1] <= t) k++; const q = t - at[k]; return q < 0 ? 0 : n() * (k === at.length - 1 ? 1.8 : 1.05) * Math.exp(-q * 60); }); },
  over: rate => { const ring = bell(rate); return make(3, rate, (t, i) => { let v = 0; for (const at of [0, .28, .56]) { const j = i - Math.round(at * rate); if (j >= 0 && j < ring.length) v += ring[j] * .62; } return v + [523, 659, 784, 1047, 1319].reduce((a, f, k) => a + .22 * pluck(f, t - 1 - k * .1, .9), 0); }); },
  tap: rate => make(.07, rate, t => pluck(520, t, .07) * .8), say: rate => make(.16, rate, t => .6 * pluck(620, t, .12) + .5 * pluck(830, t - .06, .12)),
} satisfies Record<string, Make>;
type Clip = keyof typeof MAKERS;
export type Cue = Exclude<Clip, "flip1" | "flip2" | "flip3" | "flip4"> | "flip";
const LEVEL: Record<Cue, number> = { bell: .8, tok: .35, flip: .5, n1: .3, n2: .3, n3: .32, n4: .34, n5: .4, gather: .5, wrong: .6, pay: .45, out: .5, last: .6, deal: .5, over: .6, tap: .3, say: .35 };

const KEY = "hg-muted";
const read = (key: string) => { try { return localStorage.getItem(key) === "1"; } catch { return false; } };
export const remember = (key: string, on: boolean) => { try { if (on) localStorage.setItem(key, "1"); else localStorage.removeItem(key); } catch { /* 无痕模式 */ } };
export const recall = read;
let muted = read(KEY), talking = false, ctx: AudioContext | undefined, master: GainNode | undefined, turn = 0;
const RATE = 32000, raw = new Map<Clip, Float32Array<ArrayBuffer>>(), bank = new Map<Clip, AudioBuffer>();
function sound(c: Clip) { let a = raw.get(c); if (!a) raw.set(c, a = MAKERS[c](RATE)); return a; }
/** 趁空把声音算好，一次一个 */
let warming = false;
export function warmAudio() { if (warming) return; warming = true; const rest = Object.keys(MAKERS) as Clip[], next = () => { const c = rest.shift(); if (!c) return; try { sound(c); } catch { /* 少一种声音不影响玩 */ } setTimeout(next, 30); }; setTimeout(next, 60); }
export const isMuted = () => muted;
/** 开着语音聊天时音效放轻，免得盖住说话 */
const level = () => { if (master) master.gain.value = muted ? 0 : talking ? .5 : 1; };
onVoiceLevels(l => { talking = Object.keys(l).length > 0; level(); });
export function setMuted(v: boolean) { muted = v; remember(KEY, v); level(); if (!v) primeAudio(); }

function bake(c: Clip) { if (!ctx || bank.has(c)) return bank.get(c); const data = sound(c), b = ctx.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0); bank.set(c, b); return b; }
/** 在手势里解锁手机音频 */
export function primeAudio() {
  if (muted) return;
  try {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: "interactive" }); master = ctx.createGain(); level();
      const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -8; limit.knee.value = 6; limit.ratio.value = 7; limit.attack.value = .002; limit.release.value = .12; master.connect(limit).connect(ctx.destination);
      warmAudio();
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch { /* 不支持 Web Audio 的设备仍可继续游戏 */ }
}
/** volume：别人按的铃放七成 */
export function cue(k: Cue, delay = 0, volume = 1) {
  if (muted || typeof document !== "undefined" && document.hidden) return;
  try {
    if (!ctx || !master || ctx.state !== "running") return;
    const clip = k === "flip" ? (`flip${1 + (turn++ + (Math.random() * 2 | 0)) % 4}` as Clip) : k, buffer = bake(clip); if (!buffer) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; g.gain.value = LEVEL[k] * volume; s.connect(g).connect(master); s.onended = () => { s.disconnect(); g.disconnect(); }; s.start(ctx.currentTime + delay / 1000);
  } catch { /* 声音坏了不能拖住牌桌 */ }
}
const QUIET = "hg-still";
export const canBuzz = () => !read(QUIET);
export const setBuzz = (on: boolean) => remember(QUIET, !on);
export function buzz(pattern: number | number[]) { if (canBuzz()) try { navigator.vibrate?.(pattern); } catch { /* 不支持震动 */ } }
