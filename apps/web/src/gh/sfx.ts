/** 现场合成的音效：骰子、瓷器、铃铛、钥匙、圆舞曲。没有音频文件。 */
export type Cue = "tap" | "dice" | "clack" | "plate" | "coin" | "pay" | "point" | "step" | "door" | "lock" | "chair" | "bell" | "card" | "group" | "fanfare" | "royal" | "stamp" | "waltz" | "cheer" | "bad" | "turn";
const KEY = "gh-muted";
let ctx: AudioContext | null = null, out: GainNode | null = null, muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ } if (out && ctx) out.gain.value = v ? 0 : 1; }
/** 门厅里的一点回声，再压一压，几样东西一起响也不爆。 */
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
    else if (k === "dice") for (let i = 0; i < 16; i++) noise(t + i * .042 + Math.random() * .03, .045, (.17 - i * .006) * (.6 + Math.random() * .5), 800 + Math.random() * 1300, 2);
    else if (k === "clack") { noise(t, .04, .16, 1500 + Math.random() * 500, 3); tone(420, t, .05, .02, "triangle", 260); }
    else if (k === "plate") { const u = up(n); tone(1760 * u, t, .24, .026); tone(2640 * u, t + .006, .15, .014); noise(t, .025, .05, 3400); }
    else if (k === "coin") { const u = up(n); tone(1480 * u, t, .11, .024, "triangle"); tone(1976 * u, t + .045, .22, .024, "triangle"); }
    else if (k === "pay") { tone(1568, t, .09, .02, "triangle"); tone(1174, t + .07, .16, .02, "triangle"); }
    else if (k === "point") { const u = up(n); tone(784 * u, t, .2, .026, "triangle"); tone(1568 * u, t, .12, .009); }
    else if (k === "step") { noise(t, .05, .12, 420, 2); tone(294 * up(n), t, .1, .028, "triangle"); }
    else if (k === "door") { noise(t, .07, .2, 300); tone(165, t + .03, .13, .05, "triangle", 95); noise(t + .1, .05, .09, 1300, 4); }
    else if (k === "lock") { noise(t, .03, .13, 2300, 5); noise(t + .08, .04, .15, 1500, 5); tone(190, t + .1, .1, .035, "triangle", 120); }
    else if (k === "chair") { noise(t, .1, .1, 520, 2.5); noise(t + .07, .05, .1, 260); }
    else if (k === "bell") { tone(1318, t, .9, .036); tone(2637, t, .5, .015); tone(3955, t, .25, .007); }
    else if (k === "card") noise(t, .07, .1, 2700);
    else if (k === "stamp") { noise(t, .09, .3, 180); tone(110, t, .16, .09, "sine", 60); }
    else if (k === "turn") { tone(988, t, .5, .032); tone(1318, t + .14, .8, .032); tone(2637, t + .14, .4, .01); }
    else if (k === "group") [659, 784, 988, 1318].forEach((f, i) => tone(f, t + i * .075, .34, .028, "triangle"));
    else if (k === "fanfare") [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { const a = t + [0, .1, .2, .32, .5, .6][i]; tone(f, a, i > 3 ? .5 : .24, .03, "triangle"); tone(f / 2, a, .2, .014, "sawtooth"); });
    else if (k === "royal") [[392, 0, .22], [392, .24, .1], [392, .36, .1], [523, .48, .36], [659, .86, .3], [784, 1.18, .75]].forEach(([f, a, l]) => { tone(f, t + a, l + .12, .026, "sawtooth", f, .02); tone(f * 1.5, t + a, l + .1, .012, "triangle", f * 1.5, .02); tone(f / 2, t + a, l + .12, .03, "triangle"); });
    // 自己写的四小节三拍子：低音一下，和弦两下
    else if (k === "waltz") [[262, [523, 659]], [196, [494, 698]], [262, [523, 784]]].forEach(([low, high], bar) => { const a = t + bar * .48; tone(low as number, a, .3, .05, "triangle"); for (const b of [.16, .32]) for (const f of high as number[]) tone(f, a + b, .13, .013, "triangle"); tone([1047, 988, 1318][bar], a, .42, .02, "sine", [1047, 988, 1318][bar], .03); });
    else if (k === "cheer") { for (let i = 0; i < 26; i++) noise(t + Math.random() * 1.5, .04, .06 + Math.random() * .06, 1100 + Math.random() * 1500, 1.5); [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .12, .8, .024, "triangle")); }
    else tone(230, t, .18, .045, "triangle", 160);
  } catch { /* 浏览器不让出声就算了 */ }
}
