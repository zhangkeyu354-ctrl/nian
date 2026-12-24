import type { Ev } from "./engine.ts";
/** 每件事演多久（毫秒）。服务器让电脑和倒计时等这么久，画面也按这个排队。 */
export function beat(e: Ev): number {
  switch (e.t) {
    case "deal": return 2600; case "turn": return 700; case "act": return e.k === "shoot" || e.k === "bite" ? 1300 : e.k === "promo" ? 1100 : 500; case "use": return 1700; case "skill": return 1000;
    case "up": return 620; case "down": return 450; case "mix": return 700; case "swap": return 900; case "swap3": return 1300; case "draw": case "gift": return 500; case "toss": return 400; case "gun": return 550; case "drop": return 450; case "aim": return 480;
    case "shot": return 1000; case "bite": return 950; case "hit": return 650; case "wound": return 700; case "out": return 1300; case "zombie": return 1500; case "revive": return 1200; case "heal": return 700; case "peek": return 1300; case "hand": return 1200; case "flash": return 2600; case "named": return 900;
    case "worn": case "taint": return 600; case "cover": return 500; case "blown": return 900; case "coffee": case "smoke": return 900; case "redirect": return 700; case "fizzle": case "borrow": return 700; case "medal": return 800; case "honor": return 400; case "promoted": return 1700; case "end": return 3600;
    default: return 0;
  }
}
export const beatMs = (list: Ev[]) => Math.min(20_000, list.reduce((a, e) => a + beat(e), 0));
