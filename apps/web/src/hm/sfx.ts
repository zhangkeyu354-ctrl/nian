import { soundOn } from "../drawing/feel.ts";

const files: Record<string, string> = {
  take: "casino_diceThrow1", draft: "casino_cardSlide1", spirit: "bookFlip2", flip: "bookFlip2",
};
let context: AudioContext | undefined;
let loop: HTMLAudioElement | undefined;
export function music(enabled: boolean) {
  if (!enabled) return loop?.pause();
  loop ??= new Audio("/assets/hm/sfx/grove.wav");
  loop.loop = true;
  loop.volume = .085;
  void loop.play().catch(() => {});
}
export function cue(name: string) {
  if (!soundOn()) return;
  // 没有单独音效文件的动作借用现成的（保护区领取用「完成」声）
  if (name === "sanctuary") name = "complete";
  const file = files[name];
  const audio = new Audio(file ? `/assets/cc0/sfx/${file}.mp3` : `/assets/hm/sfx/${name}.wav`);
  audio.volume = name === "tick" ? .05 : .16;
  void audio.play().catch(() => {
    if (!soundOn() || !window.AudioContext) return;
    context ??= new AudioContext();
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.frequency.value = name === "stack" ? 520 : 392;
    gain.gain.setValueAtTime(.025, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .16);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + .17);
  });
}
