/** 音效都在一个文件里，scripts/bomb-busters-art/sound.py 合成。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  tap2: [0.140, 0.055],
  tap3: [0.255, 0.062],
  pick: [0.376, 0.226],
  pick2: [0.663, 0.236],
  pick3: [0.958, 0.220],
  lift: [1.238, 0.300],
  lift2: [1.598, 0.298],
  drop: [1.956, 0.275],
  aim: [2.291, 0.436],
  press: [2.787, 0.281],
  warn: [3.128, 0.569],
  deal: [3.757, 0.842],
  flip: [4.660, 0.353],
  slide: [5.073, 0.492],
  snip: [5.625, 0.488],
  snip2: [6.173, 0.478],
  snip3: [6.711, 0.466],
  snip4: [7.237, 0.477],
  clock: [7.775, 0.986],
  clack: [8.821, 0.558],
  spring: [9.438, 0.812],
  stick: [10.310, 0.272],
  tick: [10.642, 0.682],
  rewind: [11.384, 0.614],
  alarm: [12.058, 0.746],
  fuse: [12.864, 0.794],
  valid: [13.718, 0.934],
  unlock: [14.712, 1.145],
  sonar: [15.917, 1.607],
  hook: [17.584, 0.953],
  servo: [18.597, 0.631],
  sip: [19.289, 0.842],
  hiss: [20.191, 0.544],
  turn: [20.795, 0.387],
  mine: [21.243, 0.879],
  sting: [22.182, 1.492],
  good: [23.734, 0.642],
  great: [24.436, 1.014],
  bad: [25.510, 0.347],
  say: [25.917, 0.160],
  boom: [26.137, 3.451],
  debris: [29.647, 1.818],
  win: [31.525, 2.244],
  lose: [33.829, 2.350],
} as const;
type Clip = keyof typeof clips;
export type Cue = Exclude<Clip, "tap2" | "tap3" | "pick2" | "pick3" | "lift2" | "snip2" | "snip3" | "snip4">;
/** 每次放得略高或略低一点，同一个动作连着做也不像机器。有调的不动 */
const loose = new Set<Cue>(["tap", "pick", "lift", "drop", "press", "slide", "snip", "aim", "clack", "stick", "flip", "debris", "boom"]);
/** 音量、最短间隔（毫秒），还有轮着用的几条 */
const mix: Record<Cue, [number, number, ...Clip[]]> = {
  tap: [.32, 40, "tap", "tap2", "tap3"], pick: [.6, 50, "pick", "pick2", "pick3"], lift: [.7, 60, "lift", "lift2"], clock: [.45, 700], warn: [.55, 300], drop: [.55, 60], press: [.8, 120], deal: [.6, 300], flip: [.7, 80], slide: [.6, 120], snip: [1, 50, "snip", "snip2", "snip3", "snip4"], aim: [.6, 90], clack: [.9, 200], spring: [.6, 300], stick: [.7, 80], tick: [.8, 150], rewind: [.6, 200], alarm: [.55, 600], fuse: [.7, 600],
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
      for (const k of ["y", "r", "c", "g"]) new Image().src = `/assets/bb/u-key-${k}d.webp`; // 按下去的样子先备好，第一下不闪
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
    if (loose.has(k)) sound.playbackRate.value = .955 + Math.random() * .09;
    volume.gain.value = level;
    sound.connect(volume).connect(bus);
    sound.onended = () => { active.delete(sound); sound.disconnect(); volume.disconnect(); };
    sound.start(Math.max(audio.currentTime, at), offset, duration);
    active.add(sound);
  }).catch(() => { /* 音效缺失时不阻塞桌面 */ });
}
