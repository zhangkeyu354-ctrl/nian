import { onVoiceLevels } from "../voice/levels.ts";
import type { Color } from "../../../../packages/first-contact/src/data.ts";

/** 音效全部在手机上现算：进页面后趁空一个个算好，不用下载。泥巴声、木琴，加三个外星人各自的嗓子。 */
type Make = (rate: number) => Float32Array<ArrayBuffer>;
const TAU = Math.PI * 2;
function make(sec: number, rate: number, fn: (t: number) => number) { const a = new Float32Array(Math.round(sec * rate)), fade = rate * .006; for (let i = 0; i < a.length; i++) a[i] = fn(i / rate) * Math.min(1, (a.length - i) / fade); return a; }
const sine = (f: number, t: number) => Math.sin(TAU * f * t);
/** 木琴 */
const wood = (f: number, t: number, len = .3) => t < 0 ? 0 : (sine(f, t) + .32 * sine(f * 3.93, t) * Math.exp(-t * 34) + .1 * sine(f * 9.2, t) * Math.exp(-t * 70)) * Math.exp(-t * 3.4 / len) * Math.min(1, t * 700);
function hiss(seed: number, low: number, high: number) { let s = seed, a = 0, b = 0; return () => { s = s * 16807 % 2147483647; const x = s / 1073741823.5 - 1; a += (x - a) * low; b += (a - b) * high; return a - b; }; }
/** 湿泥巴“噗叽”一下：音调往上一滑，带一点湿气 */
const squelch = (t: number, f0: number, f1: number, d: number, n: () => number) => t < 0 || t > d ? 0 : (Math.sin(TAU * (f0 * t + (f1 - f0) * t * t / (2 * d))) * .8 + n() * .9) * Math.sin(Math.PI * t / d) ** .7;
const thud = (t: number, f = 90) => t < 0 ? 0 : Math.sin(TAU * (f * t + f * .5 * (1 - Math.exp(-t * 24)) / 24)) * Math.exp(-t * 15) * Math.min(1, t * 900);
const N = { c4: 261.6, d4: 293.7, e4: 329.6, g4: 392, a4: 440, c5: 523.3, d5: 587.3, e5: 659.3, g5: 784, a5: 880, c6: 1046.5 };
/** 嗓子：一串脉冲过两个口形共鸣，口形在字和字之间滑。高低、快慢、口形每个人不同 */
type Voice = { f: number; wob: number; buzz: number; syl: number; form: [number, number][] };
const WHO: Record<Color, Voice> = {
  /** 红：高低起伏很大，像唱戏 */ r: { f: 250, wob: .34, buzz: .55, syl: .15, form: [[760, 1240], [420, 2050], [560, 980], [330, 2400]] },
  /** 蓝：低沉急促，带粗气 */ b: { f: 98, wob: .12, buzz: .95, syl: .095, form: [[520, 900], [640, 1120], [380, 760], [580, 1400]] },
  /** 绿：又细又慢，尾音上扬 */ g: { f: 410, wob: .16, buzz: .22, syl: .21, form: [[340, 1900], [300, 2500], [420, 1500], [310, 2200]] },
};
function speak(c: Color, kind: 1 | 2 | 3 | 4, seed: number): Make {
  return rate => {
    const w = WHO[c], n = kind === 1 ? 2 : kind === 2 ? 4 : 3, syl = w.syl * (kind > 2 ? 1.25 : 1), len = n * syl + .08, a = new Float32Array(Math.round(len * rate)); let ph = 0, s = seed; const r = () => (s = s * 16807 % 2147483647) / 2147483647, tone = Array.from({ length: n + 1 }, () => r() - .5), forms = Array.from({ length: n + 1 }, () => w.form[Math.floor(r() * 4)]), st = [[0, 0], [0, 0]];
    for (let i = 0; i < a.length; i++) {
      const t = i / rate, k = Math.min(n - 1, Math.floor(t / syl)), u = Math.min(1, (t - k * syl) / syl), e = u * u * (3 - 2 * u), bend = kind === 3 ? .5 * t / len : kind === 4 ? -.42 * t / len : c === "g" ? .22 * Math.max(0, t / len - .6) : 0;
      const f = w.f * (1 + w.wob * (tone[k] + (tone[k + 1] - tone[k]) * e) * 2 + bend + .02 * Math.sin(TAU * 6 * t)); ph = (ph + f / rate) % 1; const src = (1 - 2 * ph) * w.buzz + Math.sin(TAU * ph) * (1.1 - w.buzz); let y = 0;
      for (let q = 0; q < 2; q++) { const fr = forms[k][q] + (forms[k + 1][q] - forms[k][q]) * e, g = TAU * fr / rate, d = .11 + q * .03; st[q][0] += g * st[q][1]; st[q][1] += g * (src - st[q][0] - d * 2 * st[q][1]); y += st[q][1] * (q ? .5 : .8); }
      const gap = Math.sin(Math.PI * Math.min(1, (t - k * syl) / (syl * .9))) ** .45; a[i] = Math.tanh(y * .8) * gap * Math.min(1, (a.length - i) / (rate * .03)) * .8 || 0;
    }
    return a;
  };
}
const MAKERS = {
  tap: rate => { const n = hiss(7, .3, .05); return make(.07, rate, t => squelch(t, 300, 520, .06, n) * .8); },
  pick: rate => { const n = hiss(13, .3, .06); return make(.16, rate, t => squelch(t, 210, 560, .11, n) * .9 + .25 * wood(N.e5, t - .03, .1)); },
  turn: rate => make(.55, rate, t => .55 * wood(N.g4, t) + .6 * wood(N.c5, t - .11)),
  ask: rate => make(.6, rate, t => .5 * wood(N.c5, t) + .5 * wood(N.d5, t - .09) + .55 * wood(N.g5, t - .18)),
  /** 星文一笔写下来：一道往上的亮音 */
  write: rate => make(.7, rate, t => (.22 * Math.sin(TAU * (700 * t + 620 * t * t)) * Math.exp(-t * 5) + .12 * sine(1760 + 30 * sine(9, t), t) * Math.exp(-t * 4)) * Math.min(1, t * 30)),
  /** 记下一个词：字幕翻过来 */
  learn: rate => make(.8, rate, t => .5 * wood(N.e5, t, .4) + .5 * wood(N.a5, t - .07, .4) + .5 * wood(N.c6, t - .14, .5) + .1 * sine(2093, t) * Math.exp(-t * 6)),
  drum: rate => { const n = hiss(29, .18, .02); return make(1.35, rate, t => { const k = Math.min(1, t / 1.25), p = .085 - .035 * k, u = t % p; return (thud(u, 120) * .7 + n() * .8 * Math.exp(-u * 60)) * (.25 + .75 * k) * (t > 1.26 ? 0 : 1); }); },
  lid: rate => { const n = hiss(31, .4, .09); return make(.34, rate, t => squelch(t, 170, 760, .17, n) + .3 * wood(N.a4, t - .05, .15)); },
  yes: rate => { const n = hiss(37, .3, .05); return make(.95, rate, t => .55 * wood(N.c5, t) + .55 * wood(N.e5, t - .09) + .55 * wood(N.g5, t - .18) + .6 * wood(N.c6, t - .27, .5) + .6 * squelch(t, 240, 640, .1, n)); },
  no: rate => { const n = hiss(41, .2, .03); return make(.75, rate, t => .55 * wood(N.e4, t) + .6 * wood(N.c4 * .943, t - .16) + .9 * thud(t - .42, 80) + .9 * squelch(t - .42, 320, 130, .16, n)); },
  eek: rate => { const n = hiss(43, .5, .1); return make(1, rate, t => .2 * (sine(622, t) + sine(880, t)) * (t < .5 ? 1 - .6 * ((t * 14) % 1) : 0) + (t > .5 ? 1.1 * thud(t - .5, 62) + n() * 1.5 * Math.exp(-(t - .5) * 11) : 0)); },
  point: rate => make(.5, rate, t => .5 * wood(N.g5, t) + .5 * wood(N.c6, t - .06, .4)),
  hooray: rate => make(1.3, rate, t => [N.c4, N.g4, N.c5, N.e5, N.g5].reduce((s, f, i) => s + .34 * wood(f, t - i * .035, .7), 0) + .3 * wood(N.c6, t - .36, .6) + .8 * thud(t, 70)),
  /** 飞船落下来：一条晃悠悠往下的音，最后稳稳一墩 */
  land: rate => { const n = hiss(47, .15, .02); return make(1.9, rate, t => (t < 1.1 ? .26 * Math.sin(TAU * (760 * t - 250 * t * t) + 5 * Math.sin(TAU * 7 * t)) * Math.min(1, t * 6) + n() * .5 * t : 0) + 1.2 * thud(t - 1.08, 58) + .2 * (t > 1.1 ? Math.sin(TAU * 220 * t + 2 * Math.sin(TAU * 5 * t)) * Math.exp(-(t - 1.1) * 4) : 0)); },
  pop: rate => { const n = hiss(53, .3, .06); return make(.7, rate, t => squelch(t, 200, 640, .14, n) + squelch(t - .21, 160, 520, .14, n) + squelch(t - .42, 260, 820, .14, n)); },
} satisfies Record<string, Make>;
export type Cue = keyof typeof MAKERS;
const LEVEL: Record<Cue, number> = { tap: .3, pick: .4, turn: .5, ask: .4, write: .5, learn: .55, drum: .5, lid: .5, yes: .5, no: .5, eek: .5, point: .4, hooray: .5, land: .5, pop: .45 }, LOUD: Record<Color, number> = { r: .42, b: .5, g: .4 };

const KEY = "fc-muted", read = (k: string) => { try { return localStorage.getItem(k) === "1"; } catch { return false; } }, remember = (k: string, on: boolean) => { try { if (on) localStorage.setItem(k, "1"); else localStorage.removeItem(k); } catch { /* 无痕模式 */ } };
let muted = read(KEY), talking = false, ctx: AudioContext | undefined, master: GainNode | undefined, turn = 0;
const RATE = 32000, raw = new Map<string, Float32Array<ArrayBuffer>>(), bank = new Map<string, AudioBuffer>();
const maker = (k: string): Make => k in MAKERS ? MAKERS[k as Cue] : speak(k[1] as Color, +k[2] as 1, 101 + 7919 * +k[3] + k.charCodeAt(1));
function sound(k: string) { let a = raw.get(k); if (!a) raw.set(k, a = maker(k)(RATE)); return a; }
let warming = false;
/** 趁空把声音算好，一次一个 */
export function warmAudio() { if (warming) return; warming = true; const rest: string[] = [...Object.keys(MAKERS), ...["r", "b", "g"].flatMap(c => [1, 2, 3, 4].flatMap(k => [0, 1, 2].map(n => `v${c}${k}${n}`)))], next = () => { const k = rest.shift(); if (!k) return; try { sound(k); } catch { /* 少一种声音不影响玩 */ } setTimeout(next, 30); }; setTimeout(next, 60); }
export const isMuted = () => muted;
const level = () => { if (master) master.gain.value = muted ? 0 : talking ? .5 : 1; };
onVoiceLevels(l => { talking = Object.keys(l).length > 0; level(); });
export function setMuted(v: boolean) { muted = v; remember(KEY, v); level(); if (!v) primeAudio(); }
/** 在手势里解锁手机音频 */
export function primeAudio() {
  if (muted) return;
  try {
    if (!ctx) { ctx = new AudioContext({ latencyHint: "interactive" }); master = ctx.createGain(); level(); const l = ctx.createDynamicsCompressor(); l.threshold.value = -8; l.knee.value = 6; l.ratio.value = 7; l.attack.value = .002; l.release.value = .12; master.connect(l).connect(ctx.destination); warmAudio(); }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch { /* 不支持 Web Audio 的设备仍可继续游戏 */ }
}
/** 录片子时把每一声记下来，配到画面上 */
type Tap = (key: string, delay: number, gain: number, data: Float32Array) => void;
function play(k: string, delay: number, gain: number) {
  const tap = (globalThis as { __fcTap?: Tap }).__fcTap; if (tap) { tap(k, delay, gain, sound(k)); return; }
  if (muted || typeof document !== "undefined" && document.hidden || !ctx || !master || ctx.state !== "running") return;
  try {
    let b = bank.get(k); if (!b) { const d = sound(k); b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); bank.set(k, b); }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g).connect(master); s.onended = () => { s.disconnect(); g.disconnect(); }; s.start(ctx.currentTime + delay / 1000);
  } catch { /* 声音坏了不能拖住牌桌 */ }
}
export const cue = (k: Cue, delay = 0, volume = 1) => play(k, delay, LEVEL[k] * volume);
/** 外星人开口：1 蹦一个字 2 说一句 3 高兴 4 嫌弃 */
export const voice = (c: Color, kind: 1 | 2 | 3 | 4, delay = 0) => play(`v${c}${kind}${turn++ % 3}`, delay, LOUD[c]);
const QUIET = "fc-still";
export const canBuzz = () => !read(QUIET);
export const setBuzz = (on: boolean) => remember(QUIET, !on);
export function buzz(p: number | number[]) { if (canBuzz()) try { navigator.vibrate?.(p); } catch { /* 不支持震动 */ } }
