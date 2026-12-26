/** 音效都在一个文件里，scripts/cubirds-art/sound.py 合成，时间表由它写进来。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.100],
  land: [0.160, 0.420],
  scoop: [0.640, 0.620],
  deal: [1.320, 0.200],
  deal2: [1.580, 0.200],
  flock: [1.840, 1.500],
  keep: [3.400, 0.500],
  empty: [3.960, 1.000],
  shuffle: [5.020, 0.900],
  steal: [5.980, 0.600],
  win: [6.640, 2.900],
  turn: [9.600, 0.750],
  say: [10.410, 0.180],
  sheet: [10.650, 0.200],
  bad: [10.910, 0.280],
  call0: [11.250, 0.850],
  call1: [12.160, 1.150],
  call2: [13.370, 0.950],
  call3: [14.380, 0.900],
  call4: [15.340, 0.900],
  call5: [16.300, 0.950],
  call6: [17.310, 1.050],
  call7: [18.420, 1.100],
} as const;
type Clip = keyof typeof clips;
export type Cue = Exclude<Clip, "deal2">;
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.45, 50], land: [.7, 60], scoop: [.65, 100], deal: [.5, 45, "deal", "deal2"], flock: [.75, 300], keep: [.6, 100], empty: [.6, 500], shuffle: [.6, 800], steal: [.7, 300], win: [.85, 1000], turn: [.6, 600], say: [.45, 150], sheet: [.45, 100], bad: [.55, 200],
  call0: [.5, 300], call1: [.6, 300], call2: [.45, 300], call3: [.5, 300], call4: [.4, 300], call5: [.4, 300], call6: [.4, 300], call7: [.45, 300],
};

const KEY = "fn-muted";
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
      bank = fetch("/assets/fn/sound.mp3").then(r => {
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
