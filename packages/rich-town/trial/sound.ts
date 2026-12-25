// 所有声音都是现场合成的，不带音频文件：木琴、拨弦、敲木头，配手绘画风。
// 手机要先点一下屏幕才准出声，所以第一次点的时候才开机；切到后台就停。
export type Snd =
  | "tap" | "turn" | "roll" | "die" | "step" | "stop" | "coin" | "pay" | "gain" | "loss" | "buy" | "hammer" | "built" | "boom" | "fall" | "up" | "land" | "ufo" | "good" | "bad" | "card" | "shield"
  | "news" | "alarm" | "reach" | "broke" | "win" | "lose" | "ready" | "yes" | "no" | "pop" | "tick" | "whoosh" | "horse" | "final";
const KEY = "rich-town-sound", load = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as { fx?: boolean; music?: boolean }; } catch { return {}; } };
const old = load(); export const sound = { fx: old.fx ?? true, music: old.music ?? true };
let ac: AudioContext | null = null, fxBus: GainNode, muBus: GainNode, hall: AudioNode, hiss: AudioBuffer;

/** 音符：一个主音加一个很快收掉的高音，听起来像敲木琴。 */
function bell(bus: AudioNode, f: number, t: number, dur: number, vol: number, over = 4, wave: OscillatorType = "sine") {
  const one = (hz: number, v: number, d: number, w: OscillatorType) => { const o = ac!.createOscillator(), g = ac!.createGain(); o.type = w; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(g).connect(bus); o.start(t); o.stop(t + d + 0.02); };
  one(f, vol, dur, wave); if (over) one(f * over, vol * 0.22, dur * 0.28, "sine");
}
/** 滑音：从 a 滑到 b。 */
function slide(bus: AudioNode, a: number, b: number, t: number, dur: number, vol: number, wave: OscillatorType = "triangle", wob = 0) {
  const o = ac!.createOscillator(), g = ac!.createGain(); o.type = wave; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, dur / 4)); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(g).connect(bus);
  if (wob) { const l = ac!.createOscillator(), k = ac!.createGain(); l.frequency.value = wob; k.gain.value = a * 0.08; l.connect(k).connect(o.frequency); l.start(t); l.stop(t + dur); } o.start(t); o.stop(t + dur + 0.02);
}
/** 沙沙声：掷骰、风声、爆炸都用它。 */
function noise(bus: AudioNode, t: number, dur: number, vol: number, f: number, to = f, q = 1, type: BiquadFilterType = "bandpass") {
  const s = ac!.createBufferSource(), b = ac!.createBiquadFilter(), g = ac!.createGain(); s.buffer = hiss; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); s.connect(b).connect(g).connect(bus); s.start(t, Math.random() * 0.5, dur + 0.02);
}
/** 敲一下木头。 */
const knock = (t: number, f: number, vol: number) => { slide(fxBus, f, f * 0.55, t, 0.06, vol, "sine"); noise(fxBus, t, 0.03, vol * 0.7, f * 5, f * 3, 1.5); };
const C5 = 523.25, up = (n: number) => C5 * 2 ** (n / 12), run = (t: number, l: number[], gap: number, vol: number, dur = 0.35) => l.forEach((n, i) => bell(fxBus, up(n), t + i * gap, dur, vol));
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

/** n 的意思各不相同：走路是第几步，金币是第几枚。 */
const FX: Record<Snd, (t: number, n: number) => void> = {
  tap: (t) => knock(t, 520, 0.16), turn: (t) => run(t, [7, 12], 0.11, 0.2, 0.5),
  roll: (t) => { for (let i = 0; i < 7; i++) knock(t + i * 0.075 + Math.random() * 0.03, 300 + Math.random() * 380, 0.1 + i * 0.012); },
  die: (t, n) => { for (let i = 0; i < n; i++) knock(t + i * 0.06, 240 + i * 60, 0.3); bell(fxBus, up(12), t + 0.05, 0.4, 0.1); },
  step: (t, n) => { bell(fxBus, up(PENTA[Math.abs((n + 9) % 18 - 9)] - 12), t, 0.16, 0.27, 3); noise(fxBus, t, 0.03, 0.06, 1400); },
  stop: (t) => knock(t, 200, 0.3), tick: (t) => knock(t, 900, 0.17), pop: (t) => slide(fxBus, 300, 900, t, 0.07, 0.14, "sine"),
  coin: (t, n) => { const f = up(24 + PENTA[n % 5]); bell(fxBus, f, t, 0.16, 0.16, 1.5); bell(fxBus, f * 1.335, t + 0.05, 0.3, 0.15, 2); },
  pay: (t) => run(t, [4, 0, -5], 0.1, 0.18), gain: (t) => run(t, [7, 11, 14, 19], 0.07, 0.15), loss: (t) => { slide(fxBus, 330, 247, t, 0.2, 0.13); slide(fxBus, 247, 165, t + 0.21, 0.34, 0.13); },
  buy: (t) => { knock(t, 130, 0.5); noise(fxBus, t, 0.09, 0.2, 700, 300); run(t + 0.12, [0, 4, 7, 12], 0.055, 0.17, 0.5); },
  hammer: (t, n) => { knock(t, 420 + n * 60, 0.34); noise(fxBus, t, 0.05, 0.14, 3200, 2000, 2); }, built: (t) => run(t, [7, 12, 16, 19], 0.08, 0.17, 0.55),
  boom: (t) => { noise(fxBus, t, 0.75, 0.5, 900, 60, 0.6, "lowpass"); slide(fxBus, 120, 34, t, 0.5, 0.36, "sine"); for (let i = 0; i < 4; i++) knock(t + 0.24 + i * 0.09 + Math.random() * 0.05, 160 + Math.random() * 200, 0.14); },
  up: (t) => { slide(fxBus, 280, 1100, t, 0.42, 0.13, "sine"); noise(fxBus, t, 0.42, 0.09, 500, 3000); }, fall: (t) => slide(fxBus, 1200, 260, t, 0.4, 0.12, "sine"), whoosh: (t) => noise(fxBus, t, 0.32, 0.5, 2600, 400, 0.8),
  land: (t) => { knock(t, 150, 0.45); noise(fxBus, t, 0.12, 0.13, 500, 200); }, ufo: (t) => slide(fxBus, 520, 700, t, 1, 0.1, "sine", 9),
  good: (t) => run(t, [0, 4, 7, 11, 14, 19], 0.06, 0.13, 0.7), bad: (t) => { [0, 1].forEach((i) => slide(fxBus, 262 - i * 5, 185 - i * 5, t, 0.65, 0.09, "sawtooth", 6)); bell(fxBus, 98, t, 0.8, 0.22, 2); },
  card: (t) => { noise(fxBus, t, 0.14, 0.2, 1500, 5000, 0.9); run(t + 0.1, [12, 16], 0.07, 0.13); }, shield: (t) => { bell(fxBus, up(19), t, 0.8, 0.16, 2.76); bell(fxBus, up(24), t + 0.03, 0.6, 0.08, 2.76); },
  news: (t) => { const l: [number, number][] = [[0, 0], [0, 0.13], [7, 0.26], [4, 0.44], [7, 0.57]]; for (const [n, d] of l) { bell(fxBus, up(n), t + d, 0.24, 0.15, 2, "triangle"); bell(fxBus, up(n - 5), t + d, 0.24, 0.1, 2, "triangle"); } },
  alarm: (t) => [0, 0.16, 0.32].forEach((d) => bell(fxBus, 880, t + d, 0.12, 0.22, 2)), ready: (t) => { [0, 0.25, 0.5].forEach((d) => knock(t + d, 600, 0.26)); },
  reach: (t) => { run(t, [0, 4, 7, 12], 0.09, 0.18, 0.4); [12, 16, 19].forEach((n) => bell(fxBus, up(n), t + 0.42, 0.9, 0.12)); },
  win: (t) => { run(t, [7, 7, 7, 12], 0.12, 0.18, 0.4); [4, 7, 12, 16].forEach((n) => bell(fxBus, up(n), t + 0.5, 1.1, 0.12)); }, lose: (t) => { [330, 311, 294].forEach((f, i) => slide(fxBus, f, f * 0.97, t + i * 0.2, 0.18, 0.11)); slide(fxBus, 277, 233, t + 0.6, 0.6, 0.12, "triangle", 5); },
  broke: (t) => { FX.lose(t, 0); knock(t + 1.25, 90, 0.5); }, yes: (t) => run(t, [12, 19], 0.07, 0.16, 0.3), no: (t) => { slide(fxBus, 233, 196, t, 0.12, 0.13, "square"); slide(fxBus, 196, 156, t + 0.13, 0.2, 0.13, "square"); },
  horse: (t) => [0, 0.09, 0.2].forEach((d, i) => knock(t + d, 230 + i * 40, 0.12)),
  final: (t) => { [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19, 24]].forEach((c, i) => c.forEach((n) => bell(fxBus, up(n), t + i * 0.32, i > 2 ? 1.8 : 0.45, 0.12))); noise(fxBus, t + 0.96, 1, 0.06, 6000, 3000); },
};

const last: Record<string, number> = {};
export function snd(k: Snd, n = 0, delay = 0) { if (!ac || ac.state !== "running" || !sound.fx) return; const t = ac.currentTime; if (t + delay - (last[k] ?? -1) < 0.03) return; last[k] = t + delay; FX[k](t + delay, n); }
/** 十二个人各有各的嗓门，说话时咕噜几声，字越多声越长。 */
const VOICE: [number, OscillatorType, number][] = [[330, "triangle", 0.075], [196, "sine", 0.11], [392, "triangle", 0.06], [587, "square", 0.045], [494, "sine", 0.08], [262, "triangle", 0.085], [175, "triangle", 0.1], [440, "sine", 0.095], [220, "square", 0.08], [294, "triangle", 0.06], [523, "sine", 0.07], [156, "square", 0.065]];
export function voice(p: number, words: string, sad = false) {
  if (!ac || ac.state !== "running" || !sound.fx) return; const [f, w, gap] = VOICE[p % VOICE.length], n = Math.min(6, Math.max(2, words.length)), t = ac.currentTime + 0.02;
  for (let i = 0; i < n; i++) { const a = f * (1 + (words.charCodeAt(i % words.length) % 7) * 0.05) * (sad ? 1 - i * 0.05 : 1); slide(fxBus, a, a * (sad ? 0.86 : 1.14), t + i * gap, gap * 0.85, w === "square" ? 0.035 : 0.12, w); }
}

/* ---------- 背景音乐：慢悠悠的木琴小调，小游戏时快一点 ---------- */
const NOTE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, C: 12, D: 14, E: 16, F: 17, G: 19 };
/** 每小节：和弦根音、和弦、八个半拍的旋律（点是歇着）。 */
const PART: Record<"a" | "b", [number, number[], string][]> = {
  a: [[0, [4, 7], "g.e.g.C."], [-3, [0, 4], "b.a.e..."], [5, [9, 12], "a.f.a.C."], [7, [11, 14], "b.g.d..."], [0, [4, 7], "g.e.g.C."], [-3, [0, 4], "D.C.a..."], [2, [5, 9], "f.a.g.f."], [0, [4, 7], "e...c..."]],
  b: [[5, [9, 12], "C.a.C..D"], [7, [11, 14], "D.b.g..."], [4, [7, 11], "E.b.g.b."], [-3, [0, 4], "C.a....."], [5, [9, 12], "a.C.a.f."], [7, [11, 14], "g.b.D.b."], [0, [4, 7], "C.g.e.g."], [0, [4, 7], "C......."]],
};
/** 旋律唱一阵歇一阵，听久了才不烦。 */
const FORM: ["a" | "b", boolean][] = [["a", false], ["a", true], ["b", true], ["a", true], ["b", false], ["a", false]];
let beat = 0, nextAt = 0, quick = false;
/** 从 nextAt 开始，把音符排到 end 为止。 */
function score(end: number) {
  while (nextAt < end) {
    const half = 60 / (quick ? 126 : 92) / 2, k = beat % 8, bar = Math.floor(beat / 8), [part, sing] = FORM[Math.floor(bar / 8) % FORM.length], [root, ch, tune] = PART[part][bar % 8], t = nextAt + (k % 2 ? half * 0.16 : 0);
    if (k === 0 || k === 4) bell(muBus, up((k ? root - 5 : root) - 24), t, 0.55, 0.3, 2, "triangle"); if (k === 2 || k === 6) ch.forEach((n, i) => bell(muBus, up(n - 12), t + i * 0.012, 0.22, 0.075, 3, "triangle"));
    if (quick || k % 2) noise(muBus, t, 0.035, k % 4 === 3 ? 0.035 : 0.02, 6500, 6500, 1.2); const n = NOTE[tune[k]]; if (n !== undefined && (sing || quick)) bell(muBus, up(n), t, 0.6, 0.17); else if (!sing && !quick && k === 3 && bar % 2) bell(muBus, up(ch[1] + 12), t, 0.5, 0.07);
    beat++; nextAt += half;
  }
}
function play() { if (!ac || ac.state !== "running" || !sound.music) return; const now = ac.currentTime; if (nextAt < now) nextAt = now + 0.08; score(now + 0.4); }
/** 小游戏里音乐快一点。 */
export const brisk = (on: boolean) => { quick = on; };

function boot() {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!Ctor) return; try { (navigator as unknown as { audioSession?: { type: string } }).audioSession!.type = "ambient"; } catch { /* 老系统没有，不影响 */ }
  ac = new Ctor(); wireUp(ac); if (!sound.fx) fxBus.gain.value = 0; setInterval(play, 120);
}
/** 总线：音效和音乐分开调音量，最后过一道限幅，几个声音叠在一起也不会刺耳。 */
function wireUp(a: BaseAudioContext) {
  const lim = a.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.18; const out = a.createGain(); out.gain.value = 1.6; lim.connect(out).connect(a.destination);
  hiss = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = a.createBuffer(2, a.sampleRate * 0.9, a.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3.2; } const room = a.createConvolver(); room.buffer = ir; const wet = a.createGain(); wet.gain.value = 0.14; hall = room; room.connect(wet).connect(lim);
  fxBus = a.createGain(); fxBus.gain.value = 0.9; muBus = a.createGain(); muBus.gain.value = 0.34; for (const b of [fxBus, muBus]) { b.connect(lim); b.connect(hall); }
}
let resting = false;
/** 候场的时候不出声，开局再响。 */
export function rest(on: boolean) { resting = on; if (!ac) return; if (on) void ac.suspend(); else if (!document.hidden) void ac.resume().catch(() => {}); }
const wake = () => { if (resting) return; if (!ac) boot(); else if (ac.state !== "running" && !document.hidden) void ac.resume().catch(() => {}); };
for (const e of ["pointerup", "touchend", "click", "keydown"]) addEventListener(e, wake, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (!ac) return; if (document.hidden) void ac.suspend(); else if (!resting) void ac.resume().catch(() => {}); });
export function setSound(k: "fx" | "music", on: boolean) { sound[k] = on; try { localStorage.setItem(KEY, JSON.stringify(sound)); } catch { /* 存不了就算了 */ } if (ac) { const g = (k === "music" ? muBus : fxBus).gain; g.cancelScheduledValues(ac.currentTime); g.setTargetAtTime(on ? (k === "music" ? 0.34 : 0.9) : 0, ac.currentTime, 0.04); if (k === "music") nextAt = 0; } onSound(); }
let onSound = () => {}; export const watchSound = (f: () => void) => { onSound = f; f(); };
let kept = { fx: true, music: true };
/** 一下全关；再点一下，回到关之前的样子。 */
export function muteAll() { const loud = sound.fx || sound.music; if (loud) kept = { ...sound }; setSound("fx", !loud && kept.fx); setSound("music", !loud && kept.music); }
/** 检查用：把一种声音或一段音乐离线算出来，看有没有破音、响度齐不齐。 */
export async function sample(k: Snd | "music", sec = 3) {
  const live: [AudioContext | null, GainNode, GainNode, AudioNode, AudioBuffer, number, number] = [ac, fxBus, muBus, hall, hiss, beat, nextAt], a = new OfflineAudioContext(1, 44100 * sec, 44100); ac = a as unknown as AudioContext; wireUp(a);
  if (k === "music") { beat = 64; nextAt = 0.05; score(sec); } else FX[k](0.02, 1); [ac, fxBus, muBus, hall, hiss, beat, nextAt] = live; return (await a.startRendering()).getChannelData(0);
}
