/** 音效都在一个文件里，scripts/woodland-art/sound.py 合成。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  deal: [0.160, 0.160],
  flip: [0.400, 0.240],
  pick: [0.720, 0.090],
  drop: [0.890, 0.120],
  land: [1.090, 0.550],
  grow: [1.720, 1.000],
  spark: [2.800, 0.500],
  bear: [3.380, 0.750],
  wind: [4.210, 1.200],
  bonus: [5.490, 0.800],
  again: [6.370, 0.700],
  mine: [7.150, 0.800],
  turn: [8.030, 0.100],
  bad: [8.210, 0.240],
  snow: [8.530, 2.000],
  end: [10.610, 2.600],
  count: [13.290, 0.180],
  win: [13.550, 1.900],
  lose: [15.530, 1.600],
} as const;
type Clip = keyof typeof clips;
export type Cue = Clip;
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.6, 60], deal: [.6, 45], flip: [.7, 60], pick: [.7, 60], drop: [.7, 80], land: [.8, 90], grow: [.75, 200], spark: [.6, 100], bear: [.8, 300], wind: [.7, 400], bonus: [.7, 300], again: [.7, 300],
  mine: [.6, 500], turn: [.6, 250], bad: [.6, 200], snow: [.8, 800], end: [.9, 1000], count: [.6, 50], win: [.8, 1000], lose: [.7, 1000],
};

const KEY = "wl-muted";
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
      bank = fetch("/assets/wl/sound.mp3").then(r => {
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
