/** 花砖的声音全部现场合成（不下载音频）：陶瓷相碰＝短促的高频共振＋一点低沉的落桌声；玻璃更清脆、余音更长。音量整体偏小。 */
import { soundOn } from "../drawing/feel.ts";
type Kind = "tile" | "glass" | "disc" | "hex" | "rhombus";
let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
function audio() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!A) return null;
    try { ctx = new A() as AudioContext; } catch { return null; }
    // 声卡中途出错（插拔耳机、系统回收）：丢掉这一套，下次出声时重建
    ctx.addEventListener("error", () => { ctx = null; music = null; }); out = ctx.createGain(); out.gain.value = .5;
    const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 9000; out.connect(soft).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * .06, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  }
  if (ctx.state === "closed") { ctx = null; return null; }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});   // 苹果手机来电话后是 interrupted，也要叫醒
  return ctx;
}
function tone(at: number, f: number, gain: number, decay: number, type: OscillatorType = "sine", bend = 1) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, at + decay);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + .0015); g.gain.exponentialRampToValueAtTime(.0001, at + decay);
  o.connect(g).connect(out!); o.start(at); o.stop(at + decay + .02);
}
function tap(at: number, gain: number, freq: number) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; b.type = "bandpass"; b.frequency.value = freq; b.Q.value = 1.1; g.gain.value = gain; s.connect(b).connect(g).connect(out!); s.start(at);
}
const BODY: Record<Kind, { f: number; parts: [number, number, number][]; thud: number }> = {
  tile: { f: 1720, parts: [[1, .10, .055], [2.32, .07, .040], [3.87, .045, .026], [5.4, .02, .016]], thud: .20 },
  rhombus: { f: 1960, parts: [[1, .09, .050], [2.41, .06, .036], [4.02, .04, .024]], thud: .16 },
  hex: { f: 1520, parts: [[1, .10, .060], [2.25, .07, .042], [3.7, .04, .026]], thud: .22 },
  disc: { f: 1840, parts: [[1, .10, .060], [2.56, .06, .044], [4.4, .035, .026]], thud: .16 },
  glass: { f: 2480, parts: [[1, .085, .20], [2.71, .05, .14], [4.9, .025, .08]], thud: .09 },
};
let kind: Kind = "tile", last = 0;
export const setMaterial = (k: Kind) => { kind = k; };
/** 砖落下：force 0–1，越大越沉 */
export function clack(force = .7) {
  if (!soundOn() || document.hidden || !audio()) return;
  // 几块砖几乎同时落下时错开一点点，听得出是一块一块
  const at = Math.max(ctx!.currentTime, last + .028), m = BODY[kind], tune = m.f * (.95 + Math.random() * .1); last = at;
  for (const [r, g, d] of m.parts) tone(at, tune * r, g * force, d * (.8 + force * .5));
  tap(at, .30 * force, 3400); tone(at, 190, m.thud * force, .07, "sine", .6);
}
/** 拿起：砖在桌上轻轻一擦 */
export function lift() { if (!soundOn() || !audio()) return; const at = ctx!.currentTime; tap(at, .10, 1900); tone(at, BODY[kind].f * 1.18, .028, .035); }
export function cue(name: "score" | "bad" | "turn" | "tap" | "win" | "big" | "deal" | "done" | "light") {
  if (!soundOn() || document.hidden || !audio()) return;
  const at = ctx!.currentTime, seq = (list: number[], gap: number, g: number, d: number) => list.forEach((f, i) => { tone(at + i * gap, f, g, d, "triangle"); tone(at + i * gap, f * 2, g * .35, d * .6); });
  if (name === "score") seq([659, 880], .07, .055, .22);
  else if (name === "big") seq([523, 659, 784, 1047], .08, .06, .34);
  else if (name === "done") { tone(at, 98, .16, .34, "sine", .7); seq([392, 587, 784, 1175], .075, .05, .62); }   // 一声沉的，再往上亮起来
  else if (name === "light") [1319, 1568, 1976, 2349, 2637].forEach((f, i) => { tone(at + i * .09, f, .030, .9); tone(at + i * .09, f * 2.71, .009, .5); });   // 光穿过玻璃：细碎的泛音
  else if (name === "win") seq([392, 523, 659, 784, 1047], .13, .065, .6);
  else if (name === "bad") seq([294, 247], .1, .06, .2);
  else if (name === "turn") seq([587, 784], .11, .05, .3);
  else if (name === "tap") tap(at, .09, 2300);
  else { tap(at, .16, 900); tone(at, 150, .08, .09); }
}
/* 背景音乐：慢速拨弦的琶音，葡式吉他的味道，音量很小，菜单里单独开关 */
let timer: ReturnType<typeof setTimeout> | undefined, music: GainNode | null = null, bar = 0;
const CHORDS = [[220, 261.6, 329.6, 440, 523.3], [196, 246.9, 293.7, 392, 493.9], [174.6, 220, 261.6, 349.2, 440], [164.8, 207.7, 246.9, 329.6, 415.3]], ORDER = [0, 2, 3, 4, 3, 2, 1, 2];
function pluck(at: number, f: number, g: number) {
  for (const [r, a, d] of [[1, 1, 1.7], [2, .42, 1.0], [3, .2, .6], [4.01, .08, .35]] as const) {
    const o = ctx!.createOscillator(), v = ctx!.createGain(); o.frequency.value = f * r; o.type = "sine";
    v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(g * a, at + .006); v.gain.exponentialRampToValueAtTime(.0001, at + d); o.connect(v).connect(music!); o.start(at); o.stop(at + d + .05);
  }
}
function loop() {
  if (!ctx || !music) return;
  if (!document.hidden) {
    const at = ctx.currentTime + .08, chord = CHORDS[bar++ % 4], rest = bar % 8 === 0;
    ORDER.forEach((k, i) => { if (!(rest && i > 3) && Math.random() > .12) pluck(at + i * .42 + Math.random() * .018, chord[k] * (i === 3 && bar % 3 === 0 ? 1.122 : 1), .030 + (i ? 0 : .016)); });
  }
  timer = setTimeout(loop, 3360);
}
export function setMusic(on: boolean) {
  clearTimeout(timer); timer = undefined;
  if (!on) { if (music && ctx) { music.gain.setTargetAtTime(0, ctx.currentTime, .3); const m = music; setTimeout(() => m.disconnect(), 1500); } music = null; return; }
  if (!audio()) return;
  music = ctx!.createGain(); music.gain.value = .55; music.connect(out!); loop();
}
