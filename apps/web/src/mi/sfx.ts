/** 现场合成的音效：骰子落进搪瓷盘、水果穿上竹签、仓鼠吃东西。没有音频文件。 */
export type Cue = "tap" | "pick" | "drop" | "throw" | "dice" | "thread" | "munch" | "heart" | "star" | "token" | "pay" | "circle" | "cross" | "card" | "use" | "yum" | "full" | "cheer" | "sad" | "bad" | "turn";
const KEY = "mi-muted";
let ctx: AudioContext | null = null, out: GainNode | null = null, muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ } if (out && ctx) out.gain.value = v ? 0 : 1; }
/** 小屋子里的一点回声，再压一压，几样东西一起响也不爆。 */
function open() {
  const c = new AudioContext(), master = c.createGain(), press = c.createDynamicsCompressor(), echo = c.createDelay(.3), back = c.createGain(), wet = c.createGain(), soft = c.createBiquadFilter();
  echo.delayTime.value = .085; back.gain.value = .28; wet.gain.value = .2; soft.type = "lowpass"; soft.frequency.value = 2400;
  master.connect(press).connect(c.destination); master.connect(echo); echo.connect(soft).connect(back).connect(echo); soft.connect(wet).connect(press); ctx = c; out = master;
}
function tone(f: number, at: number, len: number, gain: number, type: OscillatorType = "sine", to = f, soft = .008) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + soft); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(out!); o.start(t); o.stop(t + len + .02);
}
function noise(at: number, len: number, gain: number, freq: number, q = 1.1) {
  const c = ctx!, n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(out!); s.start(c.currentTime + at);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14], up = (n: number) => 2 ** (SCALE[Math.min(n, 6)] / 12);
/** ms 是晚多久响；n 是一串里的第几个，越往后音越高。 */
export function cue(k: Cue, ms = 0, n = 0) {
  if (muted) return;
  try {
    if (!ctx) open(); if (ctx!.state === "suspended") void ctx!.resume(); const t = ms / 1000;
    if (k === "tap") noise(t, .03, .1, 1900);
    else if (k === "pick") { noise(t, .025, .1, 2600, 3); tone(620, t, .07, .03, "triangle", 880); }
    else if (k === "drop") { noise(t, .03, .09, 1500, 3); tone(560, t, .07, .024, "triangle", 380); }
    // 骰子撞搪瓷盘：木头似的一声加一点金属尾音
    else if (k === "dice") { noise(t, .045, .2, 900 + Math.random() * 700, 2.2); tone(1900 + Math.random() * 500, t, .13, .012); tone(300 + Math.random() * 60, t, .05, .035, "triangle", 210); }
    else if (k === "throw") for (let i = 0; i < 6; i++) noise(t + i * .035, .04, .07, 1700 + Math.random() * 900, 2);
    else if (k === "thread") { const u = up(n); noise(t, .05, .12, 620, 1.6); tone(392 * u, t, .13, .05, "triangle", 470 * u); }
    else if (k === "munch") { noise(t, .07, .2, 700 + Math.random() * 500, 1.4); noise(t + .045, .04, .1, 2400, 2); }
    else if (k === "heart") { const u = up(n); tone(659 * u, t, .2, .032, "triangle"); tone(1318 * u, t, .11, .01); }
    else if (k === "star") { const u = up(n); tone(1319 * u, t, .1, .026, "triangle"); tone(1976 * u, t + .05, .22, .02); }
    else if (k === "token") { noise(t, .03, .1, 1800, 4); tone(523, t, .1, .035, "triangle"); tone(784, t + .06, .15, .03, "triangle"); }
    else if (k === "pay") { tone(1568, t, .09, .022, "triangle"); tone(1174, t + .07, .16, .022, "triangle"); }
    // 铅笔在纸上划
    else if (k === "circle") { noise(t, .2, .1, 3200, .8); noise(t + .12, .12, .07, 2500, .8); }
    else if (k === "cross") { noise(t, .09, .13, 2700, .9); noise(t + .13, .09, .13, 3100, .9); }
    else if (k === "card") noise(t, .07, .11, 2700);
    else if (k === "use") { noise(t, .1, .14, 1900); [523, 659, 880].forEach((f, i) => tone(f, t + .06 + i * .06, .18, .03, "triangle")); }
    else if (k === "yum") [[523, 0], [659, .09], [784, .18]].forEach(([f, a]) => tone(f, t + a, .2, .036, "triangle", f * 1.03));
    else if (k === "sad") [[440, 0], [370, .16], [294, .32]].forEach(([f, a]) => tone(f, t + a, .24, .036, "triangle", f * .96));
    else if (k === "turn") { tone(784, t, .16, .04, "triangle"); tone(1047, t + .12, .32, .04, "triangle"); }
    else if (k === "full") [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { const a = t + [0, .1, .2, .32, .5, .6][i]; tone(f, a, i > 3 ? .5 : .24, .036, "triangle"); tone(f / 2, a, .2, .016, "square"); });
    else if (k === "cheer") { for (let i = 0; i < 22; i++) noise(t + Math.random() * 1.3, .04, .05 + Math.random() * .05, 1100 + Math.random() * 1500, 1.5); [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .12, .8, .028, "triangle")); }
    else tone(230, t, .18, .045, "triangle", 160);
  } catch { /* 浏览器不让出声就算了 */ }
}
