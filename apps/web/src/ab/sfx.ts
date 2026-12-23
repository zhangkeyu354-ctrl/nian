/** 出包魔法师的声音，全部现场合成，不用音频文件。 */
export type Cue = "tap" | "pick" | "stone" | "chant" | "drum" | "hit" | "miss" | "bad" | "dice" | "dragon" | "ghost" | "dream" | "owl" | "bolt" | "snow" | "fire" | "potion" | "hurt" | "heal" | "out" | "stop" | "turn" | "deal" | "step" | "round" | "win" | "gem" | "clash" | "flip";
const KEY = "ab-muted";
let ctx: AudioContext | null = null, out: GainNode | null = null, muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ } if (out) out.gain.value = v ? 0 : .8; }
function open() {
  const c = new AudioContext(), press = c.createDynamicsCompressor(), echo = c.createDelay(.4), back = c.createGain(), wet = c.createGain(); ctx = c; out = c.createGain(); out.gain.value = .8;
  echo.delayTime.value = .13; back.gain.value = .25; wet.gain.value = .16; out.connect(press).connect(c.destination); out.connect(echo); echo.connect(back).connect(echo); echo.connect(wet).connect(press);
}
function tone(f: number, at: number, len: number, vol: number, type: OscillatorType = "triangle", to = f) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out!); o.start(t); o.stop(t + len + .03);
}
function hiss(at: number, len: number, vol: number, from: number, to = from, q = .9) {
  const c = ctx!, n = Math.max(1, Math.floor(c.sampleRate * len)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * Math.sqrt(i / n));
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = b; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.value = vol; s.connect(f).connect(g).connect(out!); s.start(t);
}
const run = (fs: number[], gap: number, vol: number, len = .5) => fs.forEach((f, i) => { tone(f, i * gap, len, vol); tone(f * 2, i * gap, len * .5, vol * .25, "sine"); });
const knock = (at: number, vol: number, f = 210) => { tone(f, at, .09, vol, "sine", f * .5); hiss(at, .035, vol * .7, 2100, 1200, 2); };
const PLAY: Record<Cue, () => void> = {
  tap: () => knock(0, .1, 420), pick: () => { knock(0, .16, 340); tone(660, .02, .12, .05); }, stone: () => knock(0, .32, 190), flip: () => { hiss(0, .1, .16, 900, 2600); knock(.09, .2, 300); },
  chant: () => { run([392, 494, 587], .07, .08, .3); hiss(0, .3, .06, 700, 3000); }, drum: () => { for (let i = 0; i < 9; i++) tone(92, i * .052, .07, .05 + i * .012, "sine", 70); },
  hit: () => { knock(0, .4, 160); run([659, 988, 1319], .055, .09, .55); }, miss: () => { tone(330, 0, .16, .13, "triangle", 262); tone(262, .15, .16, .13, "triangle", 208); tone(208, .3, .5, .14, "triangle", 98); hiss(.02, .35, .14, 900, 260); },
  bad: () => tone(196, 0, .14, .12, "triangle", 147), dice: () => { for (let i = 0; i < 9; i++) knock(i * .07 + Math.random() * .02, .3 - i * .022, 380 + Math.random() * 180); },
  dragon: () => { tone(120, 0, 1, .28, "sawtooth", 48); hiss(0, 1.1, .34, 300, 1500, .6); tone(74, .1, .9, .3, "sine", 40); }, ghost: () => { tone(440, 0, 1, .09, "sine", 622); tone(450, .1, 1, .07, "sine", 311); hiss(0, 1, .05, 1200, 500, 4); },
  dream: () => run([784, 988, 1175, 1568, 1319, 1568], .12, .06, .8), owl: () => { tone(392, 0, .22, .16, "sine", 349); tone(392, .3, .14, .14, "sine", 370); tone(392, .47, .4, .16, "sine", 330); },
  bolt: () => { hiss(0, .12, .5, 5200, 900, .5); hiss(.09, .6, .36, 700, 110, .5); tone(1800, 0, .1, .1, "square", 180); }, snow: () => { hiss(0, .9, .22, 700, 3200, 2.5); run([1760, 2093, 2637, 2349], .11, .03, .5); },
  fire: () => { hiss(0, .5, .26, 400, 1800, .7); hiss(.42, .4, .42, 900, 130, .5); tone(110, .42, .4, .34, "sine", 42); }, potion: () => { for (let i = 0; i < 7; i++) tone(300 + i * 70 + Math.random() * 60, i * .085, .1, .1, "sine", 620 + i * 80); },
  hurt: () => { tone(180, 0, .2, .26, "triangle", 70); hiss(0, .12, .22, 1400, 400); }, heal: () => run([523, 659, 784], .07, .08, .5), out: () => { tone(294, 0, .7, .14, "triangle", 98); knock(.55, .4, 120); },
  stop: () => { knock(0, .24, 230); knock(.11, .2, 260); }, turn: () => run([587, 880], .11, .09, .5), deal: () => { for (let i = 0; i < 6; i++) knock(i * .075, .2, 230 + i * 18); }, step: () => { knock(0, .24, 300); tone(523, .01, .14, .06); },
  round: () => run([392, 523, 659, 784], .11, .08, .7), win: () => { run([523, 659, 784, 1047, 784, 1047, 1319], .14, .1, .9); run([262, 330, 392], .42, .09, 1.2); }, gem: () => run([1175, 1568, 2093], .06, .07, .6), clash: () => { hiss(0, .2, .4, 3600, 900, .6); tone(1480, 0, .5, .08, "square", 1100); tone(98, 0, .3, .4, "sine", 45); },
};
export function cue(k: Cue) { if (muted || typeof document === "undefined" || document.hidden) return; try { if (!ctx || ctx.state === "closed") open(); if (ctx!.state !== "running") void ctx!.resume().catch(() => {}); PLAY[k](); } catch { /* 手机不让出声就算了 */ } }
