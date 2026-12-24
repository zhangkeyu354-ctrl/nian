import type { Fxe } from "./engine.ts";

/** 每件事演多久（毫秒）。服务器让电脑等这么久再走下一步，画面也按这个排队。 */
export function beat(e: Fxe): number {
  const n = Array.isArray(e.ids) ? e.ids.length : 0;
  switch (e.t) {
    case "round": return 1500; case "neutral": return 900; case "turn": return 380; case "roll": return e.again ? 950 : 1100;
    case "place": return 620 + n * 60; case "move": case "extra": case "gray": case "ungray": case "back": case "double": case "seat": case "gold": case "kick": return 520 + n * 40;
    case "bar": return n || (e.back as number[]).length ? 700 : 0; case "tile": return 420; case "card": return 1100; case "black": return 1250; case "prize": return e.cash || e.chips ? 760 : 0;
    case "hide": case "split": return 500; case "guess": return 1500; case "bust": return 700; case "sign": return 700; case "five": case "power": return 800; case "pass": return 600; case "second": return 500;
    case "payday": return 1300; case "tied": return 750; case "win": return 850; case "nobody": return e.left ? 500 : 0; case "rainbow": case "added": case "drew": return 700; case "hit": return 900; case "lucky": return 700; case "mark": return 500; case "swapped": return 600; case "opened": return 1700; case "fine": return 800;
    default: return 0;
  }
}
export const beatMs = (list: Fxe[]) => Math.min(24_000, list.reduce((a, e) => a + beat(e), 0));
