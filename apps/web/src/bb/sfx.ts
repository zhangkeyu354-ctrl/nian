/** 音效都在一个文件里，scripts/bomb-busters-art/sound.py 合成。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  pick: [0.140, 0.130],
  drop: [0.330, 0.200],
  press: [0.590, 0.200],
  deal: [0.850, 0.700],
  flip: [1.610, 0.260],
  slide: [1.930, 0.360],
  snip: [2.350, 0.340],
  snip2: [2.750, 0.340],
  aim: [3.150, 0.200],
  clack: [3.410, 0.400],
  spring: [3.870, 0.700],
  stick: [4.630, 0.240],
  tick: [4.930, 0.375],
  rewind: [5.365, 0.420],
  alarm: [5.845, 0.620],
  fuse: [6.525, 0.620],
  valid: [7.205, 0.550],
  unlock: [7.815, 0.700],
  sonar: [8.575, 1.700],
  hook: [10.335, 0.800],
  servo: [11.195, 0.500],
  sip: [11.755, 0.600],
  hiss: [12.415, 0.500],
  turn: [12.975, 0.220],
  mine: [13.255, 0.600],
  sting: [13.915, 1.400],
  good: [15.375, 0.500],
  great: [15.935, 1.300],
  bad: [17.295, 0.240],
  say: [17.595, 0.140],
  boom: [17.795, 3.200],
  debris: [21.055, 1.500],
  win: [22.615, 2.200],
  lose: [24.875, 1.700],
} as const;
type Clip = keyof typeof clips;
export type Cue = Exclude<Clip, "snip2">;
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.4, 40], pick: [.6, 50], drop: [.55, 60], press: [.8, 120], deal: [.6, 300], flip: [.7, 80], slide: [.6, 120], snip: [.95, 50, "snip", "snip2"], aim: [.55, 90], clack: [.9, 200], spring: [.6, 300], stick: [.7, 80], tick: [.8, 150], rewind: [.6, 200], alarm: [.55, 600], fuse: [.7, 600],
  valid: [.55, 120], unlock: [.65, 150], sonar: [.6, 500], hook: [.7, 400], servo: [.45, 200], sip: [.55, 300], hiss: [.4, 200], turn: [.35, 250], mine: [.6, 500], sting: [.75, 500], good: [.5, 200], great: [.6, 300], bad: [.5, 200], say: [.5, 150], boom: [1.15, 1500], debris: [.5, 1500], win: [.8, 1000], lose: [.65, 1000],
};

const KEY = "bb-muted";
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
      bank = fetch("/assets/bb/sound.mp3").then(r => {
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
