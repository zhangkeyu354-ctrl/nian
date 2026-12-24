import type { Fxe } from "./engine.ts";

/** 每件事演多久（毫秒）。服务器让电脑等这么久再走下一步，画面也按这个排队。 */
export function beat(e: Fxe): number {
  switch (e.t) {
    case "deal": return 900; case "turn": return 420; case "roll": return e.first ? 1250 : 1050; case "arthur": return 1300;
    case "skewer": return 1500; case "hearts": case "stars": case "token": return Number(e.n) < 0 ? 180 : 330;
    case "cross": return 420; case "first": return 900; case "fifty": return 1700; case "yellow": return 420; case "swap": return 200;
    case "use": return 900; case "draw": return 520; case "extra": return 420; case "sweeten": return 560; case "buy": return 780; case "catch": return 420; case "give": return 380; case "nothing": return 600; default: return 0;
  }
}
export const beatMs = (list: Fxe[]) => Math.min(9000, list.reduce((a, e) => a + beat(e), 0));
