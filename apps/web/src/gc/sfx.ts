/** 音效都在一个文件里，scripts/good-cop-art/sound.py 合成。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  deal: [0.140, 0.200],
  deal2: [0.400, 0.200],
  flip: [0.660, 0.260],
  slide: [0.980, 0.360],
  shuffle: [1.400, 0.620],
  pick: [2.080, 0.130],
  drop: [2.270, 0.200],
  rack: [2.530, 0.500],
  cock: [3.090, 0.340],
  aim: [3.490, 0.200],
  shot: [3.750, 1.300],
  clang: [5.110, 1.200],
  wound: [6.370, 0.400],
  fall: [6.830, 0.900],
  groan: [7.790, 0.850],
  bite: [8.700, 0.400],
  peek: [9.160, 0.320],
  stamp: [9.540, 0.280],
  smoke: [9.880, 1.000],
  turn: [10.940, 0.220],
  mine: [11.220, 0.600],
  sting: [11.880, 1.300],
  good: [13.240, 0.500],
  coin: [13.800, 0.450],
  bad: [14.310, 0.240],
  say: [14.610, 0.140],
  end: [14.810, 2.000],
  win: [16.870, 1.800],
  lose: [18.730, 1.700],
} as const;
type Clip = keyof typeof clips;
export type Cue = Exclude<Clip, "deal2">;
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.5, 60], deal: [.5, 45, "deal", "deal2"], flip: [.75, 60], slide: [.6, 120], shuffle: [.7, 300], pick: [.6, 60], drop: [.6, 80], rack: [.7, 200], cock: [.8, 200], aim: [.6, 90], shot: [1.1, 200], clang: [.7, 200],
  wound: [1, 300], fall: [1, 300], groan: [.6, 400], bite: [.9, 200], peek: [.6, 200], stamp: [.9, 150], smoke: [.5, 500], turn: [.35, 250], mine: [.6, 500], sting: [.75, 500], good: [.55, 300], coin: [.55, 90], bad: [.55, 200], say: [.5, 150], end: [.9, 1000], win: [.8, 1000], lose: [.7, 1000],
};

const KEY = "gc-muted";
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
      bank = fetch("/assets/gc/sound.mp3").then(r => {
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
