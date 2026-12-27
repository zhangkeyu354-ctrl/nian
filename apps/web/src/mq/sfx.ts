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
/** 一枚硬币落在一摞上 */
const clink = (seed: number, f: number): Make => rate => { const n = hiss(seed, .9, .35); return make(.16, rate, t => (n() * .5 * Math.exp(-t * 190) + .4 * sine(f, t) * Math.exp(-t * 34) + .26 * sine(f * 1.51, t) * Math.exp(-t * 46) + .14 * sine(f * 2.34, t) * Math.exp(-t * 60)) * Math.min(1, t * 1800)); };
/** 拨弦：小提琴拨奏那样短 */
const pizz = (f: number, t: number) => t < 0 ? 0 : (sine(f, t) + .45 * sine(f * 2, t) * Math.exp(-t * 11) + .2 * sine(f * 3, t) * Math.exp(-t * 19)) * Math.exp(-t * 9) * Math.min(1, t * 500);
const tune = (notes: number[], gap: number, len: number): Make => rate => make(notes.length * gap + len, rate, t => notes.reduce((a, f, i) => a + pizz(f, t - i * gap), 0) * .55);
const cloth = (seed: number, len: number): Make => rate => { const n = hiss(seed, .3, .05); return make(len, rate, t => n() * 1.3 * Math.sin(Math.PI * t / len) ** 1.4 * (.6 + .4 * Math.sin(TAU * 5.2 * t) ** 2)); };
const MAKERS = {
  coin1: clink(11, 3150), coin2: clink(23, 3420), coin3: clink(37, 2960), coin4: clink(53, 3660),
  swap: cloth(71, 1.25), raise: rate => { const n = hiss(5, .35, .06); return make(.32, rate, t => n() * .9 * Math.exp(-(((t - .07) / .05) ** 2)) + .5 * pizz(392, t - .1) + .5 * pizz(587, t - .17)); },
  object: tune([440, 622], .09, .3), pass: rate => make(.12, rate, t => .5 * pizz(262, t)), turn: tune([392, 523, 659], .08, .4),
  hush: rate => { const n = hiss(41, .22, .03); return make(1.1, rate, t => { const q = t % .1; return (sine(118, q) * .6 + n() * .5) * Math.exp(-q * 42) * (.3 + .7 * t / 1.1); }); },
  card: rate => { const n = hiss(91, .55, .15); return make(.12, rate, t => n() * 1.5 * Math.exp(-t * 42) * Math.min(1, t * 260)); },
  truth: tune([523, 659, 784, 1047], .07, .5), lie: rate => make(.55, rate, t => .6 * pizz(311, t) + .6 * pizz(294, t - .13) + .7 * pizz(220, t - .27)),
  gavel: rate => { const n = hiss(17, .25, .03); return make(.6, rate, t => { const q = t < .2 ? t : t - .2; return (sine(150 - 120 * q, q) * .9 + n() * .8) * Math.exp(-q * 24) * Math.min(1, q * 700); }); },
  power: tune([330, 494, 659], .06, .35), magic: rate => make(.9, rate, t => [659, 784, 988, 1175, 1568].reduce((a, f, i) => a + .3 * pluck(f, t - i * .07, .5), 0)),
  look: rate => { const n = hiss(61, .2, .04); return make(.3, rate, t => n() * .9 * Math.exp(-t * 16) * Math.min(1, t * 40) + .25 * pizz(349, t - .08)); },
  seats: rate => { const n = hiss(29, .18, .02); return make(1, rate, t => { const q = t % .17; return (sine(92, q) * .5 + n() * .8) * Math.exp(-q * 36); }); },
  over: rate => make(3, rate, t => [392, 523, 659, 784, 659, 784, 1047].reduce((a, f, i) => a + .42 * pizz(f, t - i * .16), 0) + [523, 659, 784, 1047].reduce((a, f) => a + .16 * pluck(f, t - 1.2, 1.5), 0)),
  tap: rate => make(.07, rate, t => pluck(520, t, .07) * .7),
} satisfies Record<string, Make>;
type Clip = keyof typeof MAKERS;
export type Cue = Exclude<Clip, "coin1" | "coin2" | "coin3" | "coin4"> | "coin";
const LEVEL: Record<Cue, number> = { coin: .42, swap: .55, raise: .5, object: .6, pass: .35, turn: .4, hush: .5, card: .5, truth: .5, lie: .55, gavel: .7, power: .45, magic: .45, look: .4, seats: .45, over: .6, tap: .3 };

const KEY = "mq-muted";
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
    const clip = k === "coin" ? (`coin${1 + (turn++ + (Math.random() * 2 | 0)) % 4}` as Clip) : k, buffer = bake(clip); if (!buffer) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; g.gain.value = LEVEL[k] * volume; s.connect(g).connect(master); s.onended = () => { s.disconnect(); g.disconnect(); }; s.start(ctx.currentTime + delay / 1000);
  } catch { /* 声音坏了不能拖住牌桌 */ }
}
const QUIET = "mq-still";
export const canBuzz = () => !read(QUIET);
export const setBuzz = (on: boolean) => remember(QUIET, !on);
export function buzz(pattern: number | number[]) { if (canBuzz()) try { navigator.vibrate?.(pattern); } catch { /* 不支持震动 */ } }
