/** 音效都在一个文件里，scripts/wandering-towers/sound.py 合成，时间表由它写进来。每条是起点和长度，单位秒。 */
const clips = {
  tap: [0.000, 0.080],
  card: [0.140, 0.300],
  hup: [0.500, 0.200],
  hop: [0.760, 0.200],
  boing: [1.020, 0.340],
  lift: [1.420, 1.132],
  step: [2.612, 0.200],
  gasp: [2.872, 0.360],
  slam: [3.292, 1.462],
  set: [4.814, 0.400],
  pop2: [5.274, 0.300],
  pop: [5.634, 1.112],
  drop: [6.806, 1.162],
  fill: [8.028, 1.612],
  glass: [9.700, 1.012],
  cast: [10.772, 2.062],
  zap: [12.894, 1.212],
  gate: [14.166, 1.612],
  leap: [15.838, 0.450],
  home: [16.348, 2.712],
  caw: [19.120, 1.232],
  flap: [20.412, 0.750],
  thud: [21.222, 1.012],
  turn: [22.294, 1.862],
  dice: [24.216, 0.850],
  clack: [25.126, 0.962],
  cackle: [26.148, 1.862],
  hagstep: [28.070, 0.240],
  web: [28.370, 1.062],
  feather: [29.492, 0.600],
  ward: [30.152, 1.912],
  sleep: [32.124, 1.000],
  crack: [33.184, 1.312],
  curse: [34.556, 1.912],
  swap: [36.528, 1.812],
  peek: [38.400, 0.620],
  fizz: [39.080, 0.600],
  lock: [39.740, 1.162],
  unlock: [40.962, 1.312],
  ask: [42.334, 1.312],
  tick: [43.706, 0.100],
  bell: [43.866, 3.312],
  light: [47.238, 0.400],
  beam: [47.698, 2.912],
  boom: [50.670, 2.012],
  win: [52.742, 5.512],
  lose: [58.314, 2.912],
} as const;
type Clip = keyof typeof clips;
export type Cue = Clip;
/** 音量、最短间隔（毫秒） */
const mix: Record<Cue, [number, number]> = {
  tap: [.4, 50], card: [.5, 80], hup: [.45, 60], hop: [.5, 60], boing: [.55, 60], lift: [.75, 150], step: [.5, 70], gasp: [.5, 200], slam: [1, 150], set: [.7, 100], pop2: [.5, 60], pop: [.5, 50],
  drop: [.5, 150], fill: [.75, 120], glass: [.55, 60], cast: [.7, 250], zap: [.65, 150], gate: [.6, 250], leap: [.55, 200], home: [.85, 300], caw: [.5, 250], flap: [.5, 250], thud: [.8, 150], turn: [.5, 500],
  dice: [.7, 300], clack: [.65, 200], cackle: [.6, 400], hagstep: [.5, 80], web: [.5, 120], feather: [.5, 90], ward: [.65, 300], sleep: [.5, 500], crack: [.65, 200], curse: [.55, 300], swap: [.65, 300], peek: [.55, 300], fizz: [.45, 300], lock: [.65, 300], unlock: [.6, 300],
  ask: [.55, 800], tick: [.35, 400], bell: [.6, 1500], light: [.4, 60], beam: [.8, 800], boom: [.4, 120], win: [.85, 3000], lose: [.6, 2000],
};

const KEY = "wft-muted";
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
      bank = fetch("/assets/wft/sound.mp3").then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      }).then(bytes => audio.decodeAudioData(bytes));
      void bank.catch(() => { bank = undefined; });
    }
  } catch { /* 不支持 Web Audio 的设备仍可继续游戏 */ }
}

/** rate 大于 1 声音更高，连着走时一步比一步高 */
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
