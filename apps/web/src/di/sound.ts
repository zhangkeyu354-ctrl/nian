let audio: AudioContext | undefined;
export function diSound(on: boolean, cue: "tap" | "vote" | "night" | "win" | "tally" | "stamp" | "dawn") {
  if (!on) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const now = audio.currentTime;
    const score = cue === "win" ? [345, 440, 552, 690] : cue === "night" ? [225, 146] : cue === "vote" ? [420, 315] : cue === "tally" ? [740] : cue === "stamp" ? [194, 111] : cue === "dawn" ? [294, 392] : [625];
    score.forEach((h, i) => {
      const a = audio!, o = a.createOscillator(), f = a.createGain(), t = now + i * .07;
      o.type = ["night","vote","tally","stamp"].includes(cue) ? "triangle" : "sine";
      o.frequency.setValueAtTime(h, t);
      o.frequency.exponentialRampToValueAtTime(h * .82, t + .09);
      f.gain.setValueAtTime(.001, t); f.gain.exponentialRampToValueAtTime(cue === "tally" ? .022 : cue === "tap" ? .035 : cue === "stamp" ? .061 : .069, t + .008);
      f.gain.exponentialRampToValueAtTime(.001, t + .15);
      o.connect(f).connect(a.destination); o.start(t); o.stop(t + .16);
    });
  } catch { /* Browser sound is optional. */ }
}
