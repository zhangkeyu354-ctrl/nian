/** 音效都在一个文件里，scripts/take-time-art/sound.py 合成，时间表由它写进来。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  pick: [0.140, 0.130],
  deal: [0.330, 0.200],
  deal2: [0.590, 0.200],
  flip: [0.850, 0.260],
  drop: [1.170, 0.240],
  tick: [1.470, 0.120],
  count: [1.650, 0.400],
  ok: [2.110, 0.500],
  no: [2.670, 0.400],
  spin: [3.130, 0.950],
  bird: [4.140, 0.320],
  look: [4.520, 0.500],
  mine: [5.080, 0.800],
  say: [5.940, 0.140],
  bad: [6.140, 0.240],
  wind: [6.440, 1.250],
  lock: [7.750, 0.900],
  rise: [8.710, 2.000],
  note0: [10.770, 1.600],
  note1: [12.430, 1.600],
  note2: [14.090, 1.600],
  note3: [15.750, 1.600],
  note4: [17.410, 1.600],
  note5: [19.070, 1.600],
  open: [20.730, 4.300],
  grind: [25.090, 1.100],
  jam: [26.250, 0.450],
  slam: [26.760, 1.000],
  lose: [27.820, 1.900],
} as const;
type Clip = keyof typeof clips;
export type Cue = Exclude<Clip, "deal2">;
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.45, 60], pick: [.55, 60], deal: [.5, 45, "deal", "deal2"], flip: [.7, 60], drop: [.75, 80], tick: [.45, 60], count: [.55, 90], ok: [.5, 90], no: [.7, 120], spin: [.6, 300], bird: [.5, 150], look: [.6, 300], mine: [.5, 500], say: [.45, 150], bad: [.55, 200],
  wind: [.7, 500], lock: [.9, 300], rise: [.6, 500], note0: [.7, 60], note1: [.7, 60], note2: [.7, 60], note3: [.72, 60], note4: [.75, 60], note5: [.8, 60], open: [1, 1000], grind: [.6, 500], jam: [.8, 300], slam: [.9, 300], lose: [.6, 1000],
};

const KEY = "tt-muted";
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
      bank = fetch("/assets/tt/sound.mp3").then(r => {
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
