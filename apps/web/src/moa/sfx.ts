/** 音效都在一个文件里，scripts/modern-art/sound.py 合成，时间表由它写进来。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.090],
  sheet: [0.150, 0.220],
  pick: [0.430, 0.200],
  hang: [0.690, 0.600],
  bid: [1.350, 0.350],
  out: [1.760, 0.250],
  seal: [2.070, 0.500],
  open: [2.630, 0.340],
  tick: [3.030, 0.080],
  tock: [3.170, 0.800],
  gavel: [4.030, 1.800],
  dot: [5.890, 0.250],
  coins: [6.200, 0.950],
  fly: [7.210, 0.450],
  turn: [7.720, 1.300],
  stop: [9.080, 2.400],
  rank: [11.540, 1.400],
  cash: [13.000, 1.800],
  win: [14.860, 4.300],
} as const;
type Clip = keyof typeof clips;
export type Cue = Clip;
/** 音量、最短间隔（毫秒） */
const mix: Record<Cue, [number, number]> = {
  tap: [.4, 50], sheet: [.4, 100], pick: [.5, 60], hang: [.8, 200], bid: [.75, 60], out: [.5, 80], seal: [.7, 100], open: [.7, 80], tick: [.35, 200], tock: [.7, 300],
  gavel: [1, 500], dot: [.7, 300], coins: [.5, 400], fly: [.5, 200], turn: [.55, 600], stop: [.8, 800], rank: [.7, 200], cash: [.6, 500], win: [.8, 1000],
};

const KEY = "moa-muted";
let muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let bank: Promise<AudioBuffer> | undefined;
const active = new Set<AudioBufferSourceNode>();
const recent = new Map<Cue, number>();
export const isMuted = () => muted;

export function setMuted(v: boolean) {
  muted = v;
  try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 无痕模式 */ }
  if (master) master.gain.value = v ? 0 : 1;
  if (v) {
    for (const sound of active) sound.stop();
    active.clear();
    recent.clear();
  }
}

/** 在手势里解锁手机音频，第一次点桌面时解码一次。 */
export function primeAudio() {
  if (muted) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.knee.value = 6;
      limiter.ratio.value = 6;
      limiter.release.value = .12;
      master.connect(limiter).connect(ctx.destination);
    }
    const audio = ctx;
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    if (!bank) {
      bank = fetch("/assets/moa/sound.mp3").then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      }).then(bytes => audio.decodeAudioData(bytes));
      void bank.catch(() => { bank = undefined; });
    }
  } catch { /* 不支持 Web Audio 的设备仍可继续游戏 */ }
}

/** rate 大于 1 声音更高，加价时一声比一声高 */
export function cue(k: Cue, ms = 0, rate = 1) {
  if (muted || document.hidden) return;
  primeAudio();
  const audio = ctx, bus = master;
  if (!audio || !bus || !bank) return;
  const at = audio.currentTime + ms / 1000, prev = recent.get(k);
  const [level, gap] = mix[k];
  if (prev !== undefined && Math.abs(at - prev) * 1000 < gap) return;
  recent.set(k, at);
  void bank.then(buffer => {
    if (muted || document.hidden || audio.state !== "running" || audio.currentTime - at > .15 || !recent.has(k)) return;
    const [offset, duration] = clips[k];
    const sound = audio.createBufferSource(), volume = audio.createGain();
    sound.buffer = buffer; sound.playbackRate.value = rate;
    volume.gain.value = level;
    sound.connect(volume).connect(bus);
    sound.onended = () => { active.delete(sound); sound.disconnect(); volume.disconnect(); };
    sound.start(Math.max(audio.currentTime, at), offset, duration);
    active.add(sound);
  }).catch(() => { /* 音效缺失时不阻塞桌面 */ });
}
