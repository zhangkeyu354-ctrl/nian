/** 近场桌面拟音。单文件中的起点和长度，单位秒。 */
export type Cue = "tap" | "pick" | "drop" | "throw" | "dice" | "land" | "chip" | "bill" | "card" | "slot" | "win" | "tie" | "lose" | "stamp" | "bell" | "cheer" | "turn" | "bad";
const clips = {
  rollA: [0.0, 0.712],
  rollB: [0.777, 0.8],
  rattle: [1.642, 0.38],
  settle: [2.087, 0.42],
  soft: [2.572, 0.16],
  touch: [2.797, 0.2],
  snap: [3.062, 0.215],
  click: [3.342, 0.19],
  double: [3.597, 0.392],
  stack: [4.054, 0.27],
  sweep: [4.389, 0.84],
  slide: [5.294, 0.26],
  noteA: [5.619, 0.485],
  noteB: [6.169, 0.57],
  noteC: [6.804, 0.56],
  bell: [7.429, 0.916],
} as const;

type Clip = keyof typeof clips;
type Mix = { sounds: Clip[]; level: number; gap: number };
const mix: Record<Cue, Mix> = {
  tap:   { sounds: ["touch"], level: .11, gap: 65 },
  pick:  { sounds: ["snap", "touch"], level: .19, gap: 65 },
  drop:  { sounds: ["soft"], level: .14, gap: 80 },
  throw: { sounds: ["rattle"], level: .14, gap: 280 },
  dice:  { sounds: ["rollA", "rollB"], level: .39, gap: 300 },
  land:  { sounds: ["soft", "touch"], level: .22, gap: 105 },
  chip:  { sounds: ["double", "stack"], level: .26, gap: 155 },
  bill:  { sounds: ["noteA", "noteB", "noteC"], level: .22, gap: 165 },
  card:  { sounds: ["slide", "noteC"], level: .14, gap: 135 },
  slot:  { sounds: ["settle"], level: .29, gap: 350 },
  win:   { sounds: ["stack", "double"], level: .27, gap: 240 },
  tie:   { sounds: ["slide"], level: .16, gap: 260 },
  lose:  { sounds: ["soft"], level: .18, gap: 260 },
  stamp: { sounds: ["soft"], level: .38, gap: 170 },
  bell:  { sounds: ["bell"], level: .16, gap: 900 },
  cheer: { sounds: ["sweep"], level: .36, gap: 800 },
  turn:  { sounds: ["click"], level: .21, gap: 300 },
  bad:   { sounds: ["soft"], level: .18, gap: 180 },
};

const KEY = "lv-muted";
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

/** 在手势里解锁手机音频，第一把掷骰前只解码一次。 */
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
      bank = fetch("/assets/lv/table-v1.mp3").then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      }).then(bytes => audio.decodeAudioData(bytes));
      void bank.catch(() => { bank = undefined; });
    }
  } catch { /* 不支持 Web Audio 的设备仍可继续游戏 */ }
}

export function cue(k: Cue, ms = 0, n = 0) {
  if (muted || document.hidden) return;
  primeAudio();
  const audio = ctx, bus = master;
  if (!audio || !bus || !bank) return;
  const at = audio.currentTime + ms / 1000, prev = recent.get(k);
  const { sounds, gap, level } = mix[k];
  if (prev && Math.abs(at - prev.at) * 1000 < gap) return;
  const index = ((prev?.index ?? -1) + 1) % sounds.length;
  recent.set(k, { at, index });
  void bank.then(buffer => {
    if (muted || document.hidden || audio.state !== "running" || audio.currentTime - at > .15 || !recent.has(k)) return;
    const [offset, duration] = clips[sounds[index]];
    const sound = audio.createBufferSource(), volume = audio.createGain();
    sound.buffer = buffer;
    volume.gain.value = level / (1 + Math.min(n, 5) * .075);
    sound.connect(volume).connect(bus);
    sound.onended = () => { active.delete(sound); sound.disconnect(); volume.disconnect(); };
    sound.start(Math.max(audio.currentTime, at), offset, duration);
    active.add(sound);
  }).catch(() => { /* 音效缺失时不阻塞桌面 */ });
}
