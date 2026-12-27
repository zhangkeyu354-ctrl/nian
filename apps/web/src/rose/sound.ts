import marks from "./marks.js";

/** 0 音乐和音效都开，1 只留音效，2 静音 */
export type Volume = 0 | 1 | 2;
export type Effect = keyof typeof marks.fx;
const saved = "rose-volume";
export const readVolume = (): Volume => {
  try {
    const n = Number(localStorage.getItem(saved));
    return n === 1 || n === 2 ? n : 0;
  } catch {
    return 0;
  }
};

/** 白蔷薇的配乐和音效。浏览器要等第一次点击才肯出声，声音文件也到那时才下载 */
export function openSound() {
  let ctx: AudioContext | null = null,
    fx: AudioBuffer | null = null,
    band: GainNode,
    tone: BiquadFilterNode,
    volume = readVolume(),
    night = false,
    closed = false;
  const fetchSound = async (name: string) =>
    ctx!.decodeAudioData(
      await (await fetch("/assets/rose/" + name + ".mp3")).arrayBuffer(),
    );
  function level(duck = 0) {
    if (!ctx) return;
    const t = ctx.currentTime,
      full = volume ? 0 : night ? 0.2 : 0.3;
    band.gain.cancelScheduledValues(t);
    band.gain.setTargetAtTime(duck ? full * 0.3 : full, t, duck ? 0.05 : 0.5);
    if (duck) band.gain.setTargetAtTime(full, t + duck, 0.9);
    tone.frequency.setTargetAtTime(night ? 700 : 9000, t, 0.6);
  }
  function wake() {
    if (closed || !window.AudioContext) return;
    if (ctx) {
      if (ctx.state === "suspended" && !document.hidden)
        void ctx.resume().catch(() => {});
      return;
    }
    ctx = new AudioContext();
    tone = ctx.createBiquadFilter();
    band = ctx.createGain();
    band.gain.value = 0;
    tone.connect(band).connect(ctx.destination);
    void fetchSound("sound")
      .then((b) => (fx = b))
      .catch(() => {});
    void fetchSound("waltz")
      .then((b) => {
        if (closed || !ctx) return;
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.loopStart = marks.loop[0];
        s.loopEnd = marks.loop[1];
        s.connect(tone);
        s.start(0, marks.loop[0]);
        level();
      })
      .catch(() => {});
  }
  function hidden() {
    if (!ctx || closed) return;
    void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  }
  window.addEventListener("pointerup", wake);
  window.addEventListener("keydown", wake);
  document.addEventListener("visibilitychange", hidden);
  return {
    play(name: Effect, loud = 1) {
      if (!ctx || !fx || volume === 2 || ctx.state !== "running") return;
      const [at, length] = marks.fx[name],
        s = ctx.createBufferSource(),
        g = ctx.createGain();
      s.buffer = fx;
      g.gain.value = 0.75 * loud;
      s.connect(g).connect(ctx.destination);
      s.start(0, at, length);
      if (length > 2) level(length * 0.7);
    },
    volume(v: Volume) {
      volume = v;
      try {
        localStorage.setItem(saved, String(v));
      } catch {}
      level();
    },
    night(on: boolean) {
      if (night === on) return;
      night = on;
      level();
    },
    close() {
      closed = true;
      window.removeEventListener("pointerup", wake);
      window.removeEventListener("keydown", wake);
      document.removeEventListener("visibilitychange", hidden);
      void ctx?.close().catch(() => {});
    },
  };
}
