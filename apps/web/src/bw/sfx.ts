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
/** 拨弦：小提琴拨奏那样短 */
const pizz = (f: number, t: number) => t < 0 ? 0 : (sine(f, t) + .45 * sine(f * 2, t) * Math.exp(-t * 11) + .2 * sine(f * 3, t) * Math.exp(-t * 19)) * Math.exp(-t * 9) * Math.min(1, t * 500);
/** 低音提琴拨一下 */
const bass = (f: number, t: number) => t < 0 ? 0 : (sine(f, t) + .5 * sine(f * 2, t) * Math.exp(-t * 7) + .16 * sine(f * 3, t) * Math.exp(-t * 12)) * Math.exp(-t * 5) * Math.min(1, t * 220);
/** 打一个响指 */
const snap = (seed: number) => { const n = hiss(seed, .8, .3); return (t: number) => t < 0 ? 0 : (n() * 1.6 * Math.exp(-t * 95) + .3 * sine(1900, t) * Math.exp(-t * 120)) * Math.min(1, t * 2500); };
/** 铜管短促一声 */
const brass = (f: number, t: number, len = .25) => t < 0 ? 0 : [1, 2, 3, 4, 5].reduce((a, k) => a + sine(f * k, t) / k ** (1.1 + 1.2 * Math.min(1, t / len)), 0) * Math.min(1, t * 90) * Math.exp(-Math.max(0, t - len) * 22) * Math.exp(-t * 2);
const MAKERS = {
  cash1: rate => { const n = hiss(11, .6, .2); return make(.14, rate, t => n() * 1.3 * Math.exp(-(((t - .03) / .022) ** 2)) + n() * .5 * Math.exp(-t * 40)); },
  cash2: rate => { const n = hiss(29, .5, .16); return make(.16, rate, t => n() * 1.4 * Math.exp(-(((t - .04) / .026) ** 2)) + n() * .4 * Math.exp(-t * 34)); },
  cash3: rate => { const n = hiss(47, .68, .25); return make(.13, rate, t => n() * 1.3 * Math.exp(-(((t - .025) / .02) ** 2)) + n() * .5 * Math.exp(-t * 46)); },
  /** 新目标：走几步低音，一个响指，铜管收住 */
  title: rate => { const a = snap(7), b = snap(13); return make(2.1, rate, t => .8 * bass(82.4, t) + .8 * bass(98, t - .3) + .8 * bass(110, t - .6) + .8 * bass(116.5, t - .9) + .7 * a(t - .3) + .7 * b(t - .9) + .28 * (brass(247, t - 1.2, .18) + brass(294, t - 1.2, .18) + brass(370, t - 1.2, .18)) + .8 * bass(61.7, t - 1.2)); },
  card: rate => { const n = hiss(91, .55, .15); return make(.12, rate, t => n() * 1.5 * Math.exp(-t * 42) * Math.min(1, t * 260)); },
  turn: rate => { const a = snap(5); return make(.5, rate, t => .7 * bass(146.8, t) + .7 * bass(196, t - .12) + .6 * a(t - .12)); },
  word: rate => make(.16, rate, t => .5 * pizz(330, t) + .4 * pizz(415, t - .05)),
  deal: rate => { const a = snap(21); return make(.7, rate, t => .5 * a(t) + .7 * bass(123.5, t) + .5 * pizz(494, t - .1) + .5 * pizz(740, t - .2)); },
  quit: rate => make(.5, rate, t => .7 * bass(147, t) + .7 * bass(110, t - .14)),
  hush: rate => { const a = snap(3); return make(1.3, rate, t => .8 * bass(73.4, t) + .7 * a(t - .33) + .8 * bass(77.8, t - .66) + .7 * a(t - .99)); },
  act: rate => make(.55, rate, t => .24 * (brass(294, t, .1) + brass(370, t, .1) + brass(440, t, .1)) + .7 * bass(73.4, t)),
  clash: rate => { const n = hiss(17, .25, .03); return make(.8, rate, t => (sine(110 - 60 * t, t) * .8 + n() * 1.2) * Math.exp(-t * 16) * Math.min(1, t * 900) + .2 * (brass(233, t - .08, .3) + brass(247, t - .08, .3))); },
  none: rate => { const a = snap(33); return make(.3, rate, t => .6 * a(t)); },
  split: rate => make(1.2, rate, t => .22 * [0, .12, .24].reduce((s, d, i) => s + brass([294, 370, 440][i], t - d, .12), 0) + .24 * (brass(587, t - .42, .3) + brass(440, t - .42, .3)) + .7 * bass(73.4, t) + .7 * bass(147, t - .42)),
  over: rate => { const a = snap(9); return make(2.8, rate, t => [0, .25, .5, .75, 1, 1.25].reduce((s, d, i) => s + .7 * bass([73.4, 87.3, 98, 103.8, 110, 130.8][i], t - d), 0) + .6 * a(t - .25) + .22 * (brass(294, t - 1.5, .5) + brass(370, t - 1.5, .5) + brass(440, t - 1.5, .5) + brass(587, t - 1.5, .5)) + .8 * bass(73.4, t - 1.5)); },
  tap: rate => make(.07, rate, t => pluck(420, t, .07) * .7),
} satisfies Record<string, Make>;
type Clip = keyof typeof MAKERS;
export type Cue = Exclude<Clip, "cash1" | "cash2" | "cash3"> | "cash";
const LEVEL: Record<Cue, number> = { cash: .5, title: .6, card: .5, turn: .5, word: .35, deal: .55, quit: .5, hush: .5, act: .45, clash: .6, none: .35, split: .55, over: .6, tap: .3 };

const KEY = "bw-muted";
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
export function cue(k: Cue, delay = 0, volume = 1) {
  if (muted || typeof document !== "undefined" && document.hidden) return;
  try {
    if (!ctx || !master || ctx.state !== "running") return;
    const clip = k === "cash" ? (`cash${1 + turn++ % 3}` as Clip) : k, buffer = bake(clip); if (!buffer) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; g.gain.value = LEVEL[k] * volume; s.connect(g).connect(master); s.onended = () => { s.disconnect(); g.disconnect(); }; s.start(ctx.currentTime + delay / 1000);
  } catch { /* 声音坏了不能拖住牌桌 */ }
}
const QUIET = "bw-still";
export const canBuzz = () => !read(QUIET);
export const setBuzz = (on: boolean) => remember(QUIET, !on);
export function buzz(pattern: number | number[]) { if (canBuzz()) try { navigator.vibrate?.(pattern); } catch { /* 不支持震动 */ } }
