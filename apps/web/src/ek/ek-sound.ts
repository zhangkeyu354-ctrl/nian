/** 炸弹猫的声音：纸牌、剪线用站内 CC0 采样，引线、爆炸、心跳现场合成。跟随全站音效开关。 */
let ctx: AudioContext | null = null, out: GainNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
export function soundOn() {
  try { return localStorage.getItem("dp-sound") !== "0"; } catch { return true; }
}
export function setSound(on: boolean) {
  try { localStorage.setItem("dp-sound", on ? "1" : "0"); } catch { /* 无痕模式 */ }
  if (!on) fuse(false);
}
function audio() {
  if (typeof document === "undefined" || document.hidden || !soundOn()) return null;
  try {
    if (!ctx || ctx.state === "closed") {
      const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!A) return null;
      ctx = new A(); buffers.clear(); out = ctx.createGain(); out.gain.value = .5;
      out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}
function load(name: string) {
  let p = buffers.get(name);
  if (!p) {
    const c = ctx!;
    p = fetch("/assets/cc0/sfx/" + name + ".mp3").then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => c.decodeAudioData(b)).catch(() => null);
    buffers.set(name, p);
  }
  return p;
}
/** 第一次点屏幕时把声音叫醒，常用采样先取来。 */
export function wake() {
  if (audio()) for (const n of ["casino_cardSlide1", "casino_cardPlace1", "casino_cardShuffle", "metalClick"]) void load(n);
}
function sample(name: string, vol: number, rate = 1) {
  const c = ctx!, asked = c.currentTime;
  void load(name).then(b => {
    if (!b || c.currentTime - asked > .35) return;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = rate * (.96 + Math.random() * .08); g.gain.value = vol; s.connect(g).connect(out!); s.start();
  });
}
function tone(f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(out!); o.start(t); o.stop(t + dur + .03);
}
let white: AudioBuffer | null = null;
function noise() {
  const c = ctx!;
  if (white?.sampleRate !== c.sampleRate) {
    white = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource(); s.buffer = white; s.loop = true; return s;
}
function hiss(at: number, dur: number, vol: number, from: number, to: number, type: BiquadFilterType = "bandpass") {
  const c = ctx!, s = noise(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  f.type = type; f.Q.value = .8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.03, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(out!); s.start(t, Math.random() * .5); s.stop(t + dur + .03);
}
const run = (fs: number[], gap: number, vol: number, dur = .5) => fs.forEach((f, i) => { tone(f, i * gap, dur, vol, "triangle"); tone(f * 2, i * gap, dur * .5, vol * .25); });
let burning: { stop: () => void } | null = null;
/** 引线：拆弹时一直嘶嘶响，心跳越来越快；拆掉、炸掉或离开画面就停。 */
export function fuse(on: boolean) {
  if (!on) { burning?.stop(); burning = null; return; }
  if (burning || !audio()) return;
  const c = ctx!, s = noise(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = "highpass"; f.frequency.value = 3800; g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(.09, c.currentTime + .3);
  s.connect(f).connect(g).connect(out!); s.start();
  let beat = 0, timer = 0;
  const thump = () => {
    if (audio() && beat < 26) { tone(74, 0, .14, .34, "sine", 46); tone(64, .16, .12, .22, "sine", 42); }
    timer = window.setTimeout(thump, Math.max(420, 900 - beat++ * 40));
  };
  thump();
  burning = { stop: () => { clearTimeout(timer); try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(.0001, c.currentTime, .04); s.stop(c.currentTime + .25); } catch { /* 已停 */ } } };
}
export type Cue = "pick" | "drop" | "deny" | "slide" | "slam" | "steal" | "shuffle" | "peek" | "skip" | "attack" | "reverse" | "nope" | "alarm" | "defuse" | "boom" | "tuck" | "turn" | "tick" | "win" | "end";
export function cue(k: Cue) {
  if (!audio()) return;
  switch (k) {
    case "pick": sample("casino_cardSlide1", .32, 1.25); tone(620, 0, .05, .03, "triangle"); break;
    case "drop": sample("casino_cardPlace1", .3, 1.1); break;
    case "deny": tone(190, 0, .13, .12, "triangle", 140); break;
    case "slide": sample("casino_cardSlide1", .55, .95); break;
    case "slam": sample("casino_cardPlace1", .9, .85); tone(120, 0, .16, .3, "sine", 52); break;
    case "steal": hiss(0, .24, .16, 700, 3000); sample("casino_cardSlide1", .5, 1.3); break;
    case "shuffle": sample("casino_cardShuffle", .8); break;
    case "peek": run([523, 622, 784, 932], .07, .035, .7); hiss(0, .6, .04, 600, 2600); break;
    case "skip": tone(392, 0, .12, .1, "triangle", 588); tone(523, .13, .2, .1, "triangle", 880); break;
    case "attack": hiss(0, .3, .28, 500, 4200); sample("drawKnife2", .4); tone(140, .16, .24, .34, "sine", 48); break;
    case "reverse": hiss(0, .3, .16, 400, 2600); hiss(.22, .34, .16, 2600, 400); break;
    case "nope": tone(150, 0, .22, .5, "sine", 48); sample("dropLeather", .9, .9); tone(330, .02, .2, .1, "square", 196); break;
    case "alarm": for (let i = 0; i < 3; i++) { tone(880, i * .26, .12, .09, "square"); tone(660, i * .26 + .13, .12, .09, "square"); } break;
    case "defuse": sample("metalClick", .9); hiss(.05, .5, .12, 5200, 900, "highpass"); setTimeout(() => { if (audio()) run([523, 659, 784, 1047], .07, .09, .9); }, 260); break;
    case "boom": hiss(0, 1.5, .95, 2400, 60, "lowpass"); hiss(0, .18, .5, 6000, 800); tone(110, 0, 1.1, .8, "sine", 26); tone(58, .05, 1.5, .5, "triangle", 24); break;
    case "tuck": sample("casino_cardSlide1", .5, .8); tone(330, .1, .16, .05, "triangle", 247); break;
    case "turn": tone(659, 0, .3, .07, "triangle"); tone(880, .11, .5, .07, "triangle"); break;
    case "tick": tone(1320, 0, .05, .08, "square"); break;
    case "win": run([523, 659, 784, 1047, 1319], .11, .08, 1.2); run([262, 392], .3, .06, 1.8); break;
    case "end": run([392, 494, 587], .14, .06, 1); break;
  }
}
