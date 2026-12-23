/** 小声的合成音效：骰子、瓷器、铃铛、钥匙。 */
export type Cue = "tap" | "dice" | "plate" | "coin" | "door" | "bell" | "card" | "fanfare" | "bad" | "turn";
const KEY = "gh-muted";
let ctx: AudioContext | null = null, muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ } }
function tone(f: number, at: number, len: number, gain: number, type: OscillatorType = "sine", to = f) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + 0.02);
}
function noise(at: number, len: number, gain: number, freq: number) {
  const c = ctx!, n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.1; g.gain.value = gain; s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + at);
}
export function cue(k: Cue) {
  if (muted) return;
  try {
    ctx ??= new AudioContext(); if (ctx.state === "suspended") void ctx.resume();
    if (k === "tap") noise(0, 0.035, 0.09, 1900);
    else if (k === "dice") for (let i = 0; i < 7; i++) noise(i * 0.055 + Math.random() * 0.02, 0.05, 0.16 - i * 0.015, 900 + Math.random() * 900);
    else if (k === "plate") { tone(2100, 0, 0.22, 0.03); tone(3150, 0.01, 0.16, 0.018); noise(0, 0.03, 0.06, 3200); }
    else if (k === "coin") { tone(1560, 0, 0.12, 0.028, "triangle"); tone(2080, 0.06, 0.2, 0.026, "triangle"); }
    else if (k === "door") { noise(0, 0.09, 0.2, 260); tone(150, 0.05, 0.14, 0.05, "triangle", 90); }
    else if (k === "bell") { tone(1320, 0, 0.7, 0.04); tone(2640, 0, 0.45, 0.018); tone(3960, 0, 0.25, 0.008); }
    else if (k === "card") noise(0, 0.08, 0.11, 2600);
    else if (k === "turn") { tone(880, 0, 0.35, 0.035); tone(1175, 0.13, 0.5, 0.035); }
    else if (k === "fanfare") [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.42, 0.032, "triangle"));
    else tone(240, 0, 0.18, 0.04, "triangle", 170);
  } catch { /* 浏览器不让出声就算了 */ }
}
