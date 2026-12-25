import type { Ev } from "./engine.ts";
/** 每件事演多久（毫秒）。服务器让电脑和倒计时等这么久，画面也按这个排队。 */
export function beat(e: Ev): number {
  switch (e.t) {
    case "deal": return 1200; case "go": return 1500; case "turn": return 620; case "try": return 1050; case "point": return 1200; case "cut": return e.kind === "zap" ? 1500 : e.kind === "special" ? 1500 : e.kind === "solo" ? 1250 : e.kind === "red" ? 1300 : 1100;
    case "miss": return 1150; case "saved": return 900; case "hint": return e.why === "setup" ? 750 : 950; case "aside": return 700; case "mute": return 500; case "dial": return 1000; case "valid": return 700; case "open": return 950; case "newGear": return 900; case "again": return 800;
    case "use": case "skill": return 900; case "radar": return 1700; case "tie": return 700; case "swap": return 1500; case "hook": return 1400; case "grab": return 1100; case "coffee": return 1000; case "offer": return 600;
    case "nano": case "walk": case "turnaround": return 750; case "top": return e.v ? 900 : 300; case "who": case "snip": return 800; case "nothave": return 800; case "num": case "math": return 750; case "oxy": return 550; case "cons": return 1100; case "took": return 700; case "freed": return 900; case "rotate": return 900; case "accuse": return 1300; case "weak": return 1300;
    case "chal": return 1300; case "tick": return 600; case "cup": return 700; case "link": return 650; case "heart": return 600; case "side": return 450; case "laid": return 500; case "bet": return 1500; case "card": return 700; case "gift": return 600; case "line": return 700; case "unused": return 400; case "lost": return 800; case "refresh": return 700;
    case "skip": return 900; case "helper": return 700; case "steady": return 500; case "dud": return 900; case "foul": return 700; case "boom": return 4200; case "win": return 4200; default: return 0;
  }
}
export const beatMs = (list: Ev[]) => Math.min(20_000, list.reduce((a, e) => a + beat(e), 0));
