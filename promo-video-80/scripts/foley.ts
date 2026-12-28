import {writeFileSync} from 'node:fs'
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
for(const [name,makeSound] of Object.entries({bell,flip:flip(23,1)}))writeFileSync('promo-video-80/.tmp/'+name+'.f32',new Uint8Array(makeSound(48000).buffer))