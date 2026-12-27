/** 音效都在一个文件里，scripts/collect-art/sound.py 合成，时间表由它写进来。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.090],
  land: [0.150, 0.300],
  flip: [0.510, 0.340],
  slide: [0.910, 0.340],
  bite: [1.310, 0.620],
  swap: [1.990, 0.600],
  good: [2.650, 0.700],
  bad: [3.410, 0.440],
  shuffle: [3.910, 0.900],
  crown: [4.870, 2.100],
  keep: [7.030, 0.750],
  win: [7.840, 3.100],
  turn: [11.000, 0.600],
  say: [11.660, 0.180],
  sheet: [11.900, 0.200],
  call0: [12.160, 0.850],
  call1: [13.070, 0.800],
  call2: [13.930, 0.720],
  call3: [14.710, 1.050],
  call4: [15.820, 1.020],
  call5: [16.900, 0.750],
  call6: [17.710, 0.920],
  call7: [18.690, 0.900],
  call8: [19.650, 1.000],
  call9: [20.710, 0.800],
} as const;
type Clip = keyof typeof clips;
export type Cue = Clip;
/** 音量、最短间隔（毫秒） */
const mix: Record<Cue, [number, number]> = {
  tap: [.45, 50], land: [.7, 60], flip: [.65, 80], slide: [.6, 80], bite: [.8, 200], swap: [.7, 200], good: [.7, 300], bad: [.55, 200], shuffle: [.55, 600], crown: [.8, 800], keep: [.65, 300], win: [.85, 1000], turn: [.6, 600], say: [.45, 150], sheet: [.45, 100],
  call0: [.6, 250], call1: [.45, 250], call2: [.45, 250], call3: [.6, 250], call4: [.5, 250], call5: [.55, 250], call6: [.55, 250], call7: [.5, 250], call8: [.45, 250], call9: [.4, 250],
};

const KEY = "dy-muted";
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
      bank = fetch("/assets/dy/sound.mp3").then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      }).then(bytes => audio.decodeAudioData(bytes));
      void bank.catch(() => { bank = undefined; });
    }
  } catch { /* 不支持 Web Audio 的设备仍可继续游戏 */ }
}

export function cue(k: Cue, ms = 0) {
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
    sound.buffer = buffer;
    volume.gain.value = level;
    sound.connect(volume).connect(bus);
    sound.onended = () => { active.delete(sound); sound.disconnect(); volume.disconnect(); };
    sound.start(Math.max(audio.currentTime, at), offset, duration);
    active.add(sound);
  }).catch(() => { /* 音效缺失时不阻塞桌面 */ });
}
