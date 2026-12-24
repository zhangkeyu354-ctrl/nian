/** 神秘导语的声音：scripts/landmarks-art/sound.py 做的，每个文件一样响，谁大谁小在这里调。 */
const LEVEL = { tap: .3, pick: .42, turn: .5, bad: .5, word: .6, wood: .8, rustle: .6, grow: .5, empty: .5, chest: 1, water: .8, trap: .95, curse: .95, amulet: .8, lift: .8, sail: .8, fill: .5, spill: .45, coin: .4, low: .5, win: 1, lose: .9, reveal: .5 } as const;
export type Cue = keyof typeof LEVEL;
/** 海浪和鸟叫，垫在最底下。文件前后多录了半秒，中间 20 秒首尾相接。 */
const SHORE = { level: .17, from: .5, to: 20.5 };
const KEY = "ld-muted", bank = new Map<string, Promise<AudioBuffer | null>>();
let muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })(), ctx: AudioContext | undefined, master: GainNode | undefined, atSea = false, sea: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ } if (master) master.gain.value = v ? 0 : .8; if (!v) primeAudio(); }
const load = (c: AudioContext, f: string) => { let p = bank.get(f); if (!p) { p = fetch(`/assets/ld/sfx/${f}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(Error(String(r.status)))).then(a => c.decodeAudioData(a)).catch(() => { bank.delete(f); return null; }); bank.set(f, p); } return p; };
/** 在手势里解锁手机音频，并把要用的声音先取好。来过电话、切过后台，也靠它接回来。 */
export function primeAudio() {
  if (muted) return;
  try {
    if (!ctx) { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = .8; const l = ctx.createDynamicsCompressor(); l.threshold.value = -10; l.ratio.value = 5; master.connect(l).connect(ctx.destination); for (const f of Object.keys(LEVEL)) void load(ctx, f); }
    if (ctx.state !== "running") void ctx.resume().then(tide).catch(() => {}); else tide();
  } catch { /* 不支持 Web Audio 也能玩 */ }
}
/** 该有海浪声就慢慢放出来，不该有就慢慢收掉。 */
function tide() {
  const c = ctx, out = master; if (!c || !out) return;
  if (!atSea) { if (sea) { const { source, gain } = sea; sea = undefined; gain.gain.setTargetAtTime(0, c.currentTime, .3); source.stop(c.currentTime + 1.6); } return; }
  if (sea || muted || c.state !== "running") return;
  void load(c, "shore").then(b => { if (!b || sea || !atSea) return; const source = c.createBufferSource(), gain = c.createGain(); source.buffer = b; source.loop = true; source.loopStart = SHORE.from; source.loopEnd = SHORE.to; gain.gain.value = 0; gain.gain.setTargetAtTime(SHORE.level, c.currentTime, 1.4); source.connect(gain).connect(out); source.start(0, SHORE.from); sea = { source, gain }; });
}
/** 牌桌开着时有海浪；页面切到后台就停，回来再接上。 */
export function shore() {
  atSea = true; tide(); const look = () => { if (document.hidden) void ctx?.suspend().catch(() => {}); else if (ctx) primeAudio(); };
  document.addEventListener("visibilitychange", look); return () => { document.removeEventListener("visibilitychange", look); atSea = false; tide(); };
}
/** ms 是晚多久放，up 是升几个半音 */
export function cue(k: Cue, ms = 0, up = 0) {
  if (muted || document.hidden) return; primeAudio(); const c = ctx, out = master; if (!c || !out) return; const at = c.currentTime + ms / 1000;
  void load(c, k).then(b => { if (!b || muted || c.state !== "running" || c.currentTime - at > .25) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = 2 ** (up / 12); g.gain.value = LEVEL[k]; s.connect(g).connect(out); s.start(Math.max(at, c.currentTime)); });
}
