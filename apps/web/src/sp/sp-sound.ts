/** 狗运当骰专属音效（Kenney Casino Audio，CC0）。手机上首次点击后才能播放。 */
const BASE = "/assets/spots/sfx/";
const cache = new Map<string, HTMLAudioElement>();
export type SpSfx = "roll" | "roll1" | "shake" | "grab" | "place" | "bury" | "card" | "flip";
const FILES: Record<SpSfx, string[]> = {
  roll: ["dice-throw-1", "dice-throw-2", "dice-throw-3"],
  roll1: ["die-throw-1", "die-throw-2"],
  shake: ["dice-shake-1"],
  grab: ["dice-grab-1"],
  place: ["chip-lay-1", "chip-lay-2"],
  bury: ["chips-collide-1"],
  card: ["card-place-1", "card-slide-1"],
  flip: ["card-shove-1"],
};
export function sfx(kind: SpSfx, on: boolean, volume = 0.7) {
  if (!on || typeof Audio === "undefined") return;
  const list = FILES[kind];
  const name = list[Math.floor(Math.random() * list.length)];
  try {
    let a = cache.get(name);
    if (!a) {
      a = new Audio(BASE + name + ".mp3");
      a.preload = "auto";
      cache.set(name, a);
    }
    const n = a.cloneNode(true) as HTMLAudioElement;
    n.volume = volume;
    void n.play().catch(() => {});
  } catch {}
}
