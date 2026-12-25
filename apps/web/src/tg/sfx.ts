/** 音效都在一个文件里，scripts/the-gang-art/sound.py 合成，时间表由它写进来。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  chip: [0.140, 0.180],
  chip2: [0.380, 0.180],
  put: [0.620, 0.220],
  steal: [0.900, 0.300],
  deal: [1.260, 0.200],
  deal2: [1.520, 0.200],
  flip: [1.780, 0.260],
  shuffle: [2.100, 1.150],
  lock: [3.310, 1.000],
  tick: [4.370, 0.120],
  news: [4.550, 0.500],
  turn: [5.110, 0.800],
  say: [5.970, 0.140],
  bad: [6.170, 0.240],
  sheet: [6.470, 0.200],
  right: [6.730, 1.100],
  top: [7.890, 1.600],
  wrong: [9.550, 1.300],
  wheel: [10.910, 1.000],
  open: [11.970, 2.800],
  gold: [14.830, 3.200],
  alarm: [18.090, 3.000],
  slam: [21.150, 1.300],
} as const;
type Clip = keyof typeof clips;
export type Cue = Exclude<Clip, "deal2" | "chip2">;
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.45, 50], chip: [.6, 40, "chip", "chip2"], put: [.55, 60], steal: [.65, 60], deal: [.5, 45, "deal", "deal2"], flip: [.65, 60], shuffle: [.6, 800], lock: [.75, 300], tick: [.4, 200], news: [.5, 300], turn: [.6, 600], say: [.45, 150], bad: [.55, 200], sheet: [.45, 100],
  right: [.7, 200], top: [.8, 300], wrong: [.85, 300], wheel: [.8, 600], open: [.95, 1000], gold: [.8, 1000], alarm: [.6, 1500], slam: [.85, 500],
};

const KEY = "tg-muted";
let muted = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let bank: Promise<AudioBuffer> | undefined;
const active = new Set<AudioBufferSourceNode>();
const recent = new Map<Cue, { at: number; index: number }>();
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
      bank = fetch("/assets/tg/sound.mp3").then(r => {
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
  const [level, gap, ...more] = mix[k], sounds = more.length ? more : [k as Clip];
  if (prev && Math.abs(at - prev.at) * 1000 < gap) return;
  const index = ((prev?.index ?? -1) + 1) % sounds.length;
  recent.set(k, { at, index });
  void bank.then(buffer => {
    if (muted || document.hidden || audio.state !== "running" || audio.currentTime - at > .15 || !recent.has(k)) return;
    const [offset, duration] = clips[sounds[index]];
    const sound = audio.createBufferSource(), volume = audio.createGain();
    sound.buffer = buffer;
    volume.gain.value = level;
    sound.connect(volume).connect(bus);
    sound.onended = () => { active.delete(sound); sound.disconnect(); volume.disconnect(); };
    sound.start(Math.max(audio.currentTime, at), offset, duration);
    active.add(sound);
  }).catch(() => { /* 音效缺失时不阻塞桌面 */ });
}
