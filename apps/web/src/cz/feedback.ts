import { useState } from "react";
import { haptic } from "../feel/haptic.ts";

type Cue = "lock" | "deal" | "reveal" | "score" | "error" | "warn" | "tick";
const KEY = "cz:sound";
let ac: AudioContext | undefined;
let bus: GainNode | undefined;
let lastAt = -Infinity;
let mutedMemory = false;

function muted() {
  try { return (localStorage.getItem(KEY) ?? (mutedMemory ? "off" : "on")) === "off"; }
  catch { return mutedMemory; }
}
function siteSoundOn() {
  try { return JSON.parse(localStorage.getItem("dbd-visual-settings") ?? "{}")?.sound !== false; }
  catch { return true; }
}
export function unlockCzSound() {
  if (muted() || !siteSoundOn()) return;
  if (ac?.state === "running") return;
  try {
    const A = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    if (!ac || ac.state === "closed") {
      ac = new A();
      bus = ac.createGain();
      bus.gain.value = 1;
      bus.connect(ac.destination);
    }
    void ac.resume().catch(() => {});
  } catch { /* browser has no usable audio; visual feedback still works */ }
}
export function useCzSound() {
  const [on, setOn] = useState(() => !muted());
  return [on, (value: boolean) => {
    mutedMemory = !value;
    try { localStorage.setItem(KEY, value ? "on" : "off"); } catch {}
    if (ac && bus) bus.gain.setTargetAtTime(value ? 1 : 0, ac.currentTime, .012);
    setOn(value);
    if (value) unlockCzSound();
  }] as const;
}
function tone(c: AudioContext, out: AudioNode, hz: number, end: number, at: number, length: number, vol: number, type: OscillatorType = "sine") {
  const pitch = c.createOscillator();
  const env = c.createGain();
  pitch.type = type;
  pitch.frequency.setValueAtTime(hz, at);
  pitch.frequency.exponentialRampToValueAtTime(end, at + length * .75);
  env.gain.setValueAtTime(.0001, at);
  env.gain.exponentialRampToValueAtTime(vol, at + .007);
  env.gain.exponentialRampToValueAtTime(.0001, at + length);
  pitch.connect(env).connect(out);
  pitch.start(at);
  pitch.stop(at + length + .006);
  pitch.onended = () => { pitch.disconnect(); env.disconnect(); };
}
function paper(c: AudioContext, out: AudioNode, at: number, length: number, volume: number) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate);
  const g = buf.getChannelData(0);
  for (let i = 0; i < g.length; i++) g[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / g.length, 1.8);
  const src = c.createBufferSource();
  const f = c.createBiquadFilter();
  const gain = c.createGain();
  src.buffer = buf;
  f.type = "bandpass"; f.frequency.value = 1550; f.Q.value = .68;
  gain.gain.value = volume;
  src.connect(f).connect(gain).connect(out);
  src.start(at);
  src.onended = () => { src.disconnect(); f.disconnect(); gain.disconnect(); };
}
/** Local cues: do not infer success from a click. Call only after a confirmed response or phase update. */
export function czFeedback(cue: Cue) {
  if (document.hidden) return;
  if (cue === "warn" || cue === "tick") return countdown(cue);
  const now = performance.now();
  if (cue === "lock" && now - lastAt < 110) return; // final submit may also advance the phase
  lastAt = now;
  if (cue === "lock" || cue === "score") haptic("success");
  else if (cue === "error") haptic("error");
  else haptic("turn");
  const c = ac, out = bus;
  if (!c || !out || c.state !== "running" || muted() || !siteSoundOn()) return;
  const t = c.currentTime + .012;
  if (cue === "lock") {
    tone(c, out, 198, 115, t, .085, .072, "triangle");
    paper(c, out, t + .012, .05, .040);
  } else if (cue === "deal" || cue === "reveal" || cue === "score") {
    if (cue === "deal") {
      paper(c, out, t, .09, .085);
      paper(c, out, t + .061, .09, .083);
    } else {
      paper(c, out, t, .145, .12);
      tone(c, out, 162, 118, t + .10, .095, .06, "triangle");
    }
    if (cue === "score") {
      [392, 523.25, 659.25].forEach((hz,i) => tone(c, out, hz, hz, t + .18 + .062 * i, .18, .036));
    }
  } else {
    tone(c, out, 242, 195, t, .11, .045, "triangle");
  }
}

/** Countdown reminders: ten seconds left (sound + one vibration), then a soft tick for the last three seconds. */
function countdown(cue: "warn" | "tick") {
  if (cue === "warn") haptic("turn");
  const c = ac, out = bus;
  if (!c || !out || c.state !== "running" || muted() || !siteSoundOn()) return;
  const t = c.currentTime + .012;
  if (cue === "warn") {
    tone(c, out, 880, 860, t, .11, .05, "triangle");
    tone(c, out, 880, 860, t + .16, .11, .05, "triangle");
  } else tone(c, out, 1046.5, 1000, t, .06, .03, "sine");
}
